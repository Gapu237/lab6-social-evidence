import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { createInterface } from 'node:readline';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chromium } from 'playwright';

const project = path.resolve(import.meta.dirname, '../../..');
const hasChromium = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ? existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)
  : existsSync(chromium.executablePath());
let server: ChildProcessWithoutNullStreams;
let webServer: Server | undefined;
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
  if (webServer?.listening) await new Promise<void>((resolve) => webServer?.close(() => resolve()));
  webServer = undefined;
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
    const tools = (listed.result as { tools: Array<{ name: string; inputSchema: unknown; outputSchema: unknown; annotations?: { readOnlyHint?: boolean } }> }).tools;
    expect(tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(['scan_env_secrets', 'audit_wcag_route', 'propose_a11y_patch', 'inspect_project_file']));
    expect(tools.every((tool) => tool.inputSchema && tool.outputSchema)).toBe(true);
    expect(tools.find((tool) => tool.name === 'scan_env_secrets')?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === 'audit_wcag_route')?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === 'propose_a11y_patch')?.annotations?.readOnlyHint).toBe(false);

    const callId = ++nextId;
    send({ jsonrpc: '2.0', id: callId, method: 'tools/call', params: { name: 'audit_wcag_route', arguments: { url: 'https://not-allowlisted.example/' } } });
    const called = await readLine();
    expect(called.id).toBe(callId);
    const result = (called.result as { structuredContent?: unknown; isError?: boolean });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toBeUndefined();

    const inspectId = ++nextId;
    send({ jsonrpc: '2.0', id: inspectId, method: 'tools/call', params: { name: 'inspect_project_file', arguments: { file: 'README.md' } } });
    const inspected = await readLine();
    expect(inspected.id).toBe(inspectId);
    expect((inspected.result as { structuredContent?: { file: string; content: string } }).structuredContent).toMatchObject({ file: 'README.md', content: expect.stringContaining('Lab 6') });

    const rejectId = ++nextId;
    send({ jsonrpc: '2.0', id: rejectId, method: 'tools/call', params: { name: 'inspect_project_file', arguments: { file: '../.env' } } });
    expect((await readLine()).result).toMatchObject({ isError: true });
    const patchId = ++nextId;
    send({ jsonrpc: '2.0', id: patchId, method: 'tools/call', params: { name: 'propose_a11y_patch', arguments: { file: '../README.md', original: 'const x = 1;', proposed: 'const x = 2;' } } });
    const patchResponse = await readLine();
    expect(patchResponse.id).toBe(patchId);
    expect((patchResponse.result as { isError?: boolean }).isError).toBe(true);
  }, 15_000);

  it('returns isError true for a workspace boundary violation and JSON-RPC errors for unknown methods', async () => {
    const initId = ++nextId;
    send({ jsonrpc: '2.0', id: initId, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    await readLine();
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    const callId = ++nextId;
    send({ jsonrpc: '2.0', id: callId, method: 'tools/call', params: { name: 'scan_env_secrets', arguments: { root: path.dirname(project) } } });
    const called = await readLine();
    expect((called.result as { isError?: boolean }).isError).toBe(true);
    expect((called.result as { structuredContent?: unknown }).structuredContent).toBeUndefined();
    const badId = ++nextId;
    send({ jsonrpc: '2.0', id: badId, method: 'missing/method', params: {} });
    expect((await readLine()).error).toBeDefined();
  });

  it.skipIf(!hasChromium)('audits a real route ARIA snapshot in headless Chromium', async () => {
    webServer = createServer((_request, response) => {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end('<main><h1>Audit fixture</h1><h3>Skipped heading</h3><button></button><label><input name="contact"></label><textarea name="comment"></textarea></main>');
    });
    await new Promise<void>((resolve) => webServer?.listen(0, '127.0.0.1', resolve));
    const address = webServer.address();
    if (!address || typeof address === 'string') throw new Error('Local route fixture did not start.');
    const initId = ++nextId;
    send({ jsonrpc: '2.0', id: initId, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    await readLine();
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    const callId = ++nextId;
    send({ jsonrpc: '2.0', id: callId, method: 'tools/call', params: { name: 'audit_wcag_route', arguments: { url: `http://127.0.0.1:${address.port}/` } } });
    const called = await readLine(25_000);
    const content = (called.result as { structuredContent?: { violationCount: number; violations: Array<{ rule: string }>; snapshot: string } }).structuredContent;
    expect(content?.violationCount).toBeGreaterThan(0);
    expect(content?.snapshot).toContain('Audit fixture');
    expect(content?.violations.map((finding) => finding.rule)).toEqual(expect.arrayContaining(['form-label', 'heading-order']));
  }, 30_000);
});
