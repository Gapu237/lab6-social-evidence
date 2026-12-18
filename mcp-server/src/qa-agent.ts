import { Client } from '@modelcontextprotocol/client';
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type QAToolTarget = { label: 'playwright' | 'chrome-devtools'; command: string; args: string[]; cwd: string; url?: string; env?: Record<string, string> };
export type AgentFinding = { source: string; summary: string; suggestedPatch: string; requiresHumanApproval: true };
export type AgentRun = { steps: number; maxSteps: 20; findings: AgentFinding[]; observations: Array<{ source: string; tool: string; output?: string; error?: string }>; applied: false };
type AvailableTool = { name: string; description?: string | undefined };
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

function asText(result: { content?: Array<{ type: string; text?: string }> | undefined }): string {
  return (result.content ?? []).filter((item) => item.type === 'text').map((item) => item.text ?? '').join('\n').slice(0, 12000);
}

export async function runQaAgent(targets: QAToolTarget[], connect: Connector = connectStdio, maxSteps = 20): Promise<AgentRun> {
  const boundedSteps = Math.min(20, Math.max(0, Math.floor(maxSteps)));
  const report: AgentRun = { steps: 0, maxSteps: 20, findings: [], observations: [], applied: false };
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
