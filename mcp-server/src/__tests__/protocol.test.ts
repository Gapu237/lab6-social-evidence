import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const project = path.resolve(import.meta.dirname, '../../..');
let server: ChildProcessWithoutNullStreams;
let nextId = 0;
let readLine: (timeout?: number) => Promise<Record<string, unknown>>;
let send: (message: Record<string, unknown>) => void;

beforeEach(() => {
  server = spawn(process.execPath, [path.join(project, 'mcp-server', 'dist', 'server.js')], { cwd: project, stdio: 'pipe' });
  const lines = createInterface({ input: server.stdout });
  const queue: string[] = [];
  const waiters: Array<(line: string) => void> = [];
  lines.on('line', (line) => { const waiter = waiters.shift(); if (waiter) waiter(line); else queue.push(line); });
  readLine = (timeout = 10_000) => new Promise((resolve, reject) => {
    const line = queue.shift();
    if (line) { resolve(JSON.parse(line) as Record<string, unknown>); return; }
    const timer = setTimeout(() => reject(new Error('MCP server response timed out.')), timeout);
    waiters.push((value) => { clearTimeout(timer); resolve(JSON.parse(value) as Record<string, unknown>); });
  });
  send = (message) => server.stdin.write(`${JSON.stringify(message)}\n`);
});

afterEach(async () => {
  server.kill();
});

describe('MCP JSON-RPC stdio protocol', () => {
  it('initializes and returns valid structured tool results', async () => {
    const initId = ++nextId;
    send({ jsonrpc: '2.0', id: initId, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    expect((await readLine()).id).toBe(initId);
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });

    const listId = ++nextId;
    send({ jsonrpc: '2.0', id: listId, method: 'tools/list', params: {} });
    const listed = await readLine();
    expect(listed.id).toBe(listId);
    const tools = (listed.result as { tools: Array<{ name: string; inputSchema: unknown; outputSchema: unknown }> }).tools;
    expect(tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(['check_env_leaks', 'audit_wcag_buttons', 'inspect_project_file']));
    expect(tools.every((tool) => tool.inputSchema && tool.outputSchema)).toBe(true);

    const callId = ++nextId;
    send({ jsonrpc: '2.0', id: callId, method: 'tools/call', params: { name: 'audit_wcag_buttons', arguments: { root: project } } });
    const called = await readLine();
    expect(called.id).toBe(callId);
    const result = (called.result as { structuredContent?: unknown; isError?: boolean });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ scanned: expect.any(Number), findings: expect.any(Array) });

    const inspectId = ++nextId;
    send({ jsonrpc: '2.0', id: inspectId, method: 'tools/call', params: { name: 'inspect_project_file', arguments: { file: 'README.md' } } });
    const inspected = await readLine();
    expect(inspected.id).toBe(inspectId);
    expect((inspected.result as { structuredContent?: { file: string; content: string } }).structuredContent).toMatchObject({ file: 'README.md', content: expect.stringContaining('Lab 6') });

    const rejectId = ++nextId;
    send({ jsonrpc: '2.0', id: rejectId, method: 'tools/call', params: { name: 'inspect_project_file', arguments: { file: '../.env' } } });
    expect((await readLine()).result).toMatchObject({ isError: true });
  });

  it('returns isError true for a workspace boundary violation and JSON-RPC errors for unknown methods', async () => {
    const initId = ++nextId;
    send({ jsonrpc: '2.0', id: initId, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    await readLine();
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    const callId = ++nextId;
    send({ jsonrpc: '2.0', id: callId, method: 'tools/call', params: { name: 'check_env_leaks', arguments: { root: path.dirname(project) } } });
    const called = await readLine();
    expect((called.result as { isError?: boolean }).isError).toBe(true);
    expect((called.result as { structuredContent?: unknown }).structuredContent).toBeUndefined();
    const badId = ++nextId;
    send({ jsonrpc: '2.0', id: badId, method: 'missing/method', params: {} });
    expect((await readLine()).error).toBeDefined();
  });
});
