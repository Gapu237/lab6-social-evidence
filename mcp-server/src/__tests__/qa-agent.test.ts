import { describe, expect, it, vi } from 'vitest';
import { MockLanguageModelV3 } from 'ai/test';
import { jsonSchema, tool } from 'ai';
import { applySuggestedPatch, configuredTargetsFromEnv, connectStreamableHttp, createBoundedToolLoopAgent, runGeminiQaAgent, runQaAgent, runVercelAiQaAgent, type QAToolTarget } from '../qa-agent.js';

const target: QAToolTarget = { label: 'playwright', command: 'unused', args: [], cwd: process.cwd(), url: 'http://localhost:5173' };
function fakeClient(count: { value: number }) {
  return {
    listTools: async () => ({ tools: [
      { name: 'browser_navigate' },
      { name: 'browser_snapshot' }, { name: 'browser_console_messages' },
      { name: 'browser_network_requests' }, { name: 'browser_performance_metrics' },
    ] }),
    callTool: async ({ name }: { name: string }) => { count.value++; return { content: [{ type: 'text', text: name === 'browser_snapshot' ? 'accessibility snapshot: main region and social evidence heading' : name === 'browser_console_messages' ? 'Error: synthetic issue' : 'inspection passed' }] }; },
    close: async () => undefined,
  };
}

function repeatedToolModel(toolName: string, input: string, steps: number) {
  return new MockLanguageModelV3({ doGenerate: Array.from({ length: steps }, (_, index) => ({
    content: [{ type: 'tool-call' as const, toolCallId: `call-${index}`, toolName, input }],
    finishReason: { unified: 'tool-calls' as const, raw: 'tool_calls' },
    usage: { inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 0, text: 0, reasoning: 0 } },
    warnings: [],
  })) });
}

describe('bounded QA agent', () => {
  it('parses secure Streamable HTTP endpoint settings while preserving stdio defaults', () => {
    expect(configuredTargetsFromEnv({ PLAYWRIGHT_MCP_URL: 'https://mcp.example.test/mcp', PLAYWRIGHT_MCP_TOKEN: 'test-token' })).toMatchObject([{ label: 'playwright', endpoint: new URL('https://mcp.example.test/mcp'), bearerToken: 'test-token' }]);
    expect(configuredTargetsFromEnv({ PLAYWRIGHT_MCP_COMMAND: 'node', PLAYWRIGHT_MCP_ARGS: '["server.js"]' })).toMatchObject([{ label: 'playwright', command: 'node', args: ['server.js'] }]);
    expect(() => configuredTargetsFromEnv({ PLAYWRIGHT_MCP_URL: 'not a URL' })).toThrow(/valid absolute URL/);
  });
  it('rejects insecure remote HTTP and endpoint URL credentials', async () => {
    await expect(connectStreamableHttp({ label: 'playwright', endpoint: new URL('http://mcp.example.test/mcp') })).rejects.toThrow(/HTTPS/);
    await expect(connectStreamableHttp({ label: 'playwright', endpoint: new URL('https://user:pass@mcp.example.test/mcp') })).rejects.toThrow(/credentials/);
  });
  it('requires a Gemini key before enabling model-driven QA', async () => {
    await expect(runGeminiQaAgent([target], '')).rejects.toThrow(/GEMINI_API_KEY/);
  });
  it('does no more than 15 external tool execution steps', async () => {
    const calls = { value: 0 };
    const report = await runQaAgent([target, { ...target, label: 'chrome-devtools' }, target], async () => fakeClient(calls), 200);
    expect(report.steps).toBe(15);
    expect(report.steps).toBeLessThanOrEqual(15);
    expect(calls.value).toBe(15);
    expect(report.findings).toHaveLength(3);
    expect(report.findings[0]?.requiresHumanApproval).toBe(true);
    expect(report.observations.some((item) => item.tool === 'browser_snapshot' && item.output?.includes('accessibility snapshot'))).toBe(true);
    expect(report.applied).toBe(false);
  });

  it('reports the 15-step ceiling', async () => {
    const report = await runQaAgent([], async () => { throw new Error('not called'); });
    expect(report.maxSteps).toBe(15);
  });

  it('stops the Vercel ToolLoopAgent after exactly 15 tool steps', async () => {
    const calls = { value: 0 };
    const inspect = tool({
      description: 'Read only test inspection',
      inputSchema: jsonSchema<{ arguments: Record<string, unknown> }>({ type: 'object', properties: { arguments: { type: 'object', additionalProperties: true } }, required: ['arguments'] }),
      execute: async () => { calls.value++; return 'read-only result'; },
    });
    const agent = createBoundedToolLoopAgent(repeatedToolModel('inspect', '{"arguments":{}}', 20), { inspect });
    const result = await agent.generate({ prompt: 'Inspect' });
    expect(result.steps).toHaveLength(15);
    expect(calls.value).toBe(15);
  });

  it('blocks the MCP mutator when no explicit human approval is supplied', async () => {
    const calls = { value: 0 };
    const client = {
      listTools: async () => ({ tools: [{ name: 'propose_a11y_patch' }] }),
      callTool: async () => { calls.value++; return { content: [{ type: 'text', text: 'should not run' }] }; },
      close: async () => undefined,
    };
    const model = repeatedToolModel('playwright_propose_a11y_patch', '{"arguments":{"file":"frontend/src/card.tsx"}}', 1);
    const report = await runVercelAiQaAgent([target], async () => client, undefined, model);
    expect(calls.value).toBe(0);
    expect(report.observations.some((item) => item.tool === 'approval')).toBe(true);
    expect(report.applied).toBe(false);
  });

  it('obeys a smaller execution limit', async () => {
    const calls = { value: 0 };
    const report = await runQaAgent([target], async () => fakeClient(calls), 2);
    expect(report.steps).toBe(2);
    expect(calls.value).toBe(2);
  });

  it('requires an explicit human approval flag before applying patches', async () => {
    const apply = vi.fn(async () => undefined);
    await expect(applySuggestedPatch(false, 'patch', apply)).rejects.toThrow(/human approval/i);
    expect(apply).not.toHaveBeenCalled();
    await applySuggestedPatch(true, 'patch', apply);
    expect(apply).toHaveBeenCalledOnce();
  });
});
