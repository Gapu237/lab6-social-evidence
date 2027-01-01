import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { GoogleGenAI } from '@google/genai';
import { openai } from '@ai-sdk/openai';
import { ToolLoopAgent, jsonSchema, stepCountIs, tool, type LanguageModel, type Tool } from 'ai';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type QAToolTarget = { label: 'playwright' | 'chrome-devtools' | 'custom-audit'; command: string; args: string[]; cwd: string; url?: string; env?: Record<string, string> };
export type HttpQAToolTarget = { label: 'playwright' | 'chrome-devtools'; endpoint: URL; bearerToken?: string };
export type AgentFinding = { source: string; summary: string; suggestedPatch: string; requiresHumanApproval: true };
export const MAX_QA_STEPS = 15;
// AI SDK 6 calls the exact isStepCount stop condition stepCountIs. Keep the
// instructor's contract name locally while using the compatible SDK export.
const isStepCount = stepCountIs;
type QaToolInput = { arguments: Record<string, unknown> };
type QaTool = Tool<QaToolInput, string>;
export type AgentRun = { steps: number; maxSteps: 15; findings: AgentFinding[]; observations: Array<{ source: string; tool: string; output?: string; error?: string }>; applied: false };
export type HumanApprovalHandler = (toolName: string, exactArguments: string) => Promise<boolean>;
type AvailableTool = { name: string; description?: string | undefined; inputSchema?: unknown };
type ToolClient = { listTools(): Promise<{ tools: AvailableTool[] }>; callTool(params: { name: string; arguments: Record<string, unknown> }): Promise<{ content?: Array<{ type: string; text?: string }> | undefined; isError?: boolean | undefined }>; close(): Promise<void> };
type Connector = (target: QAToolTarget) => Promise<ToolClient>;

export const QA_INSPECTION_TOOL_HINTS = [
  /snapshot|accessibility|take_snapshot/i,
  /console/i,
  /network.*request|request.*network/i,
  /performance|metric|trace/i,
];

export async function connectStdio(target: QAToolTarget): Promise<ToolClient> {
  const client = new Client({ name: 'lab6-web-developer-qa-agent', version: '1.0.0' });
  const workspaceCache = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.npm-cache');
  const env = { ...getDefaultEnvironment(), npm_config_cache: workspaceCache, ...target.env };
  const transport = new StdioClientTransport({ command: target.command, args: target.args, cwd: target.cwd, env, stderr: 'pipe' });
  transport.stderr?.on('data', (chunk: Buffer) => process.stderr.write(`[${target.label}] ${chunk.toString()}`));
  await client.connect(transport);
  return client;
}

export async function connectStreamableHttp(target: HttpQAToolTarget): Promise<ToolClient> {
  if (target.endpoint.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(target.endpoint.hostname)) {
    throw new Error('Remote MCP endpoints must use HTTPS.');
  }
  if (target.endpoint.username || target.endpoint.password) throw new Error('MCP endpoint URLs must not contain credentials.');
  const client = new Client({ name: 'lab6-web-developer-qa-agent', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(target.endpoint, target.bearerToken ? { requestInit: { headers: { authorization: `Bearer ${target.bearerToken}` } } } : undefined);
  await client.connect(transport);
  return client;
}

function asText(result: { content?: Array<{ type: string; text?: string }> | undefined }): string {
  return (result.content ?? []).filter((item) => item.type === 'text').map((item) => item.text ?? '').join('\n').slice(0, 12000);
}

export async function runQaAgent(targets: QAToolTarget[], connect: Connector = connectStdio, maxSteps = MAX_QA_STEPS): Promise<AgentRun> {
  const boundedSteps = Math.min(MAX_QA_STEPS, Math.max(0, Math.floor(maxSteps)));
  const report: AgentRun = { steps: 0, maxSteps: MAX_QA_STEPS, findings: [], observations: [], applied: false };
  const clients: ToolClient[] = [];
  try {
    for (const target of targets) {
      if (report.steps >= boundedSteps) break;
      let client: ToolClient;
      try { client = await connect(target); clients.push(client); }
      catch (error) {
        report.steps++;
        report.observations.push({ source: target.label, tool: 'connect', error: error instanceof Error ? error.message : 'Connection failed' });
        continue;
      }
      let tools: AvailableTool[];
      try { tools = (await client.listTools()).tools; }
      catch (error) {
        report.steps++;
        report.observations.push({ source: target.label, tool: 'tools/list', error: error instanceof Error ? error.message : 'Tool listing failed' });
        continue;
      }
      const navigation = target.url && tools.find((candidate) => /^(browser_navigate|navigate_page)$/i.test(candidate.name));
      if (navigation && report.steps < boundedSteps) {
        report.steps++;
        try {
          const result = await client.callTool({ name: navigation.name, arguments: { url: target.url } });
          report.observations.push({ source: target.label, tool: navigation.name, output: asText(result), ...(result.isError ? { error: 'Navigation tool reported an error.' } : {}) });
        } catch (error) {
          report.observations.push({ source: target.label, tool: navigation.name, error: error instanceof Error ? error.message : 'Navigation failed' });
        }
      }
      for (const hint of QA_INSPECTION_TOOL_HINTS) {
        if (report.steps >= boundedSteps) break;
        const tool = tools.find((candidate) => hint.test(candidate.name) || hint.test(candidate.description ?? ''));
        if (!tool) continue;
        report.steps++;
        try {
          const result = await client.callTool({ name: tool.name, arguments: {} });
          const text = asText(result);
          report.observations.push({ source: target.label, tool: tool.name, ...(text ? { output: text } : {}), ...(result.isError ? { error: text || 'Tool reported an error.' } : {}) });
          if (result.isError || /\b(?:error|failed|violation|missing accessible|not accessible)\b/i.test(text)) {
            const summary = text || `Inspection tool ${tool.name} reported a problem.`;
            report.findings.push({ source: target.label, summary, suggestedPatch: suggestionFor(summary), requiresHumanApproval: true });
          }
        } catch (error) {
          report.observations.push({ source: target.label, tool: tool.name, error: error instanceof Error ? error.message : 'Inspection call failed' });
        }
      }
    }
    return report;
  } finally {
    await Promise.all(clients.map((client) => client.close().catch(() => undefined)));
  }
}

/** Model-driven Gemini tool loop. It only exposes read-only MCP tools and never applies generated patches. */
export async function runGeminiQaAgent(targets: QAToolTarget[], apiKey: string, connect: Connector = connectStdio, maxSteps = MAX_QA_STEPS): Promise<AgentRun> {
  if (!apiKey.trim()) throw new Error('GEMINI_API_KEY is required for model-driven QA.');
  const limit = Math.min(MAX_QA_STEPS, Math.max(1, Math.floor(maxSteps)));
  const report: AgentRun = { steps: 0, maxSteps: MAX_QA_STEPS, findings: [], observations: [], applied: false };
  const clients: ToolClient[] = [];
  const callable = new Map<string, { client: ToolClient; name: string; schema?: unknown }>();
  try {
    for (const target of targets) {
      const client = await connect(target); clients.push(client);
      for (const tool of (await client.listTools()).tools) {
        if (tool.name === 'propose_a11y_patch') continue;
        const modelName = `m${callable.size}_${tool.name}`.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 64);
        callable.set(modelName, { client, name: tool.name, schema: tool.inputSchema });
      }
    }
    const ai = new GoogleGenAI({ apiKey });
    const chat = ai.chats.create({ model: process.env.GEMINI_MODEL || 'gemini-2.5-flash', config: { automaticFunctionCalling: { disable: true }, tools: [{ functionDeclarations: [...callable.entries()].map(([name, entry]) => ({ name, description: `Read-only MCP tool ${entry.name}`, parametersJsonSchema: entry.schema ?? { type: 'object', properties: {}, additionalProperties: true } })) }] } });
    let response = await chat.sendMessage({ message: 'Inspect the current website and project using available read-only tools. Prioritize accessibility, browser console, network and performance. Report only findings supported by tool output. Suggest targeted repairs; do not change files.' });
    while (report.steps < limit) {
      const calls = response.functionCalls ?? [];
      if (!calls.length) {
        const text = (response.text ?? '').slice(0, 12000);
        if (text) report.findings.push({ source: 'gemini', summary: 'Model QA assessment', suggestedPatch: text, requiresHumanApproval: true });
        break;
      }
      const results = [];
      for (const call of calls) {
        if (report.steps >= limit) break;
        report.steps++;
        const target = callable.get(call.name ?? '');
        if (!target) { results.push({ functionResponse: { name: call.name ?? 'unknown', response: { error: 'Unknown tool' } } }); continue; }
        try {
          const result = await target.client.callTool({ name: target.name, arguments: call.args ?? {} });
          const output = asText(result);
          report.observations.push({ source: targets.find((item) => item.label)?.label ?? 'mcp', tool: target.name, output });
          results.push({ functionResponse: { name: call.name ?? 'unknown', response: { output: output.slice(0, 12000), isError: Boolean(result.isError) } } });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Tool call failed';
          report.observations.push({ source: 'mcp', tool: target.name, error: message });
          results.push({ functionResponse: { name: call.name ?? 'unknown', response: { error: message } } });
        }
      }
      if (report.steps >= limit) break;
      response = await chat.sendMessage({ message: results });
    }
    return report;
  } finally { await Promise.all(clients.map((client) => client.close().catch(() => undefined))); }
}

export function createBoundedToolLoopAgent(model: LanguageModel, tools: Record<string, QaTool>) {
  return new ToolLoopAgent({
    model,
    instructions: 'Use read-only browser and audit tools to inspect the configured site. Report findings supported by tool output. Never attempt source mutations without explicit human approval.',
    tools,
    stopWhen: isStepCount(MAX_QA_STEPS),
  });
}

/** Vercel AI SDK ToolLoopAgent with an explicit 15-step stop condition. */
export async function runVercelAiQaAgent(targets: QAToolTarget[], connect: Connector = connectStdio, requestApproval?: HumanApprovalHandler, model?: LanguageModel): Promise<AgentRun> {
  if (!model && !process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is required for model-driven QA.');
  const report: AgentRun = { steps: 0, maxSteps: MAX_QA_STEPS, findings: [], observations: [], applied: false };
  const clients: ToolClient[] = [];
  try {
    const definitions: Record<string, QaTool> = {};
    let waitingForHumanApproval = false;
    for (const target of targets) {
      const client = await connect(target);
      clients.push(client);
      for (const mcpTool of (await client.listTools()).tools) {
        const toolName = `${target.label}_${mcpTool.name}`.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 64);
        definitions[toolName] = tool({
          description: `${target.label}: ${mcpTool.description ?? mcpTool.name}`,
          inputSchema: jsonSchema<QaToolInput>({ type: 'object', properties: { arguments: { type: 'object', additionalProperties: true } }, required: ['arguments'], additionalProperties: false }),
          ...(mcpTool.name === 'propose_a11y_patch' ? { needsApproval: async ({ arguments: toolArgs }) => {
            const approved = requestApproval ? await requestApproval(mcpTool.name, JSON.stringify(toolArgs)) : false;
            waitingForHumanApproval = !approved;
            return !approved;
          } } : {}),
          execute: async ({ arguments: toolArgs }) => {
            const result = await client.callTool({ name: mcpTool.name, arguments: toolArgs });
            const output = asText(result);
            report.observations.push({ source: target.label, tool: mcpTool.name, ...(output ? { output } : {}), ...(result.isError ? { error: output || 'Tool reported an error.' } : {}) });
            return output.slice(0, 12_000);
          },
        });
      }
    }
    const agent = createBoundedToolLoopAgent(model ?? openai(process.env.OPENAI_MODEL || 'gpt-4o-mini'), definitions);
    const result = await agent.generate({ prompt: 'Inspect accessibility, browser console, network and performance. Stop after the available evidence is sufficient.' });
    report.steps = Math.min(MAX_QA_STEPS, result.steps.length);
    if (waitingForHumanApproval) report.observations.push({ source: 'vercel-ai-agent', tool: 'approval', error: 'A patch is waiting for explicit human approval; no mutation ran.' });
    const finalText = result.text.slice(0, 12_000);
    if (finalText) report.findings.push({ source: 'openai-agent', summary: 'Model QA assessment', suggestedPatch: finalText, requiresHumanApproval: true });
    return report;
  } finally { await Promise.all(clients.map((client) => client.close().catch(() => undefined))); }
}

function suggestionFor(text: string): string {
  if (/unnamed|accessible name|button/i.test(text)) return '<button aria-label="Describe this action">…</button>  // review the label with a human before applying';
  if (/console|exception|error/i.test(text)) return '// Inspect the reported stack trace and add a focused fix with a regression test.';
  if (/network|request/i.test(text)) return '// Check the failed request URL, status and auth boundary; do not weaken server authorization.';
  if (/performance|metric|trace/i.test(text)) return '// Profile the reported hot path and propose a measured optimization.';
  return '// Review the reported browser evidence and create a targeted patch plus regression test.';
}

export async function applySuggestedPatch<T>(approved: boolean, patch: T, apply: (value: T) => Promise<void>): Promise<void> {
  if (approved !== true) throw new Error('Human approval is required before a suggested patch can be applied.');
  await apply(patch);
}

export function targetsFromEnv(env: NodeJS.ProcessEnv = process.env): QAToolTarget[] {
  const read = (prefix: 'PLAYWRIGHT_MCP' | 'CHROME_DEVTOOLS_MCP', label: QAToolTarget['label']): QAToolTarget | undefined => {
    const command = env[`${prefix}_COMMAND`];
    const rawArgs = env[`${prefix}_ARGS`];
    if (!command || !rawArgs) return undefined;
    const args: unknown = JSON.parse(rawArgs);
    if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) throw new Error(`${prefix}_ARGS must be a JSON string array.`);
    const cwd = env[`${prefix}_CWD`] ?? process.cwd();
    const url = env.QA_URL;
    const rawEnv = env[`${prefix}_ENV`];
    const parsedEnv: unknown = rawEnv ? JSON.parse(rawEnv) : undefined;
    if (parsedEnv !== undefined && (parsedEnv === null || typeof parsedEnv !== 'object' || Array.isArray(parsedEnv) || Object.values(parsedEnv).some((value) => typeof value !== 'string'))) throw new Error(`${prefix}_ENV must be a JSON object of string values.`);
    return { label, command, args: args as string[], cwd, ...(url ? { url } : {}), ...(parsedEnv ? { env: parsedEnv as Record<string, string> } : {}) };
  };
  return [read('PLAYWRIGHT_MCP', 'playwright'), read('CHROME_DEVTOOLS_MCP', 'chrome-devtools')].filter((target): target is QAToolTarget => target !== undefined);
}

export type ConfiguredQATarget = QAToolTarget | HttpQAToolTarget;
export function configuredTargetsFromEnv(env: NodeJS.ProcessEnv = process.env): ConfiguredQATarget[] {
  const targets: ConfiguredQATarget[] = [];
  for (const [prefix, label] of [['PLAYWRIGHT_MCP', 'playwright'], ['CHROME_DEVTOOLS_MCP', 'chrome-devtools']] as const) {
    const endpointValue = env[`${prefix}_URL`];
    if (endpointValue) {
      let endpoint: URL;
      try { endpoint = new URL(endpointValue); } catch { throw new Error(`${prefix}_URL must be a valid absolute URL.`); }
      const token = env[`${prefix}_TOKEN`];
      targets.push({ label, endpoint, ...(token ? { bearerToken: token } : {}) });
    } else {
      targets.push(...targetsFromEnv({ ...env, PLAYWRIGHT_MCP_COMMAND: prefix === 'PLAYWRIGHT_MCP' ? env.PLAYWRIGHT_MCP_COMMAND : undefined, PLAYWRIGHT_MCP_ARGS: prefix === 'PLAYWRIGHT_MCP' ? env.PLAYWRIGHT_MCP_ARGS : undefined, CHROME_DEVTOOLS_MCP_COMMAND: prefix === 'CHROME_DEVTOOLS_MCP' ? env.CHROME_DEVTOOLS_MCP_COMMAND : undefined, CHROME_DEVTOOLS_MCP_ARGS: prefix === 'CHROME_DEVTOOLS_MCP' ? env.CHROME_DEVTOOLS_MCP_ARGS : undefined }).filter((target) => target.label === label));
    }
  }
  return targets;
}
