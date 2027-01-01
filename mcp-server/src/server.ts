import { acceptedContent, inputRequired, inputResponse, McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod/v4';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { checkEnvLeaks } from './audits.js';
import { chromium } from 'playwright';

const findingSchema = z.object({
  file: z.string(), line: z.number().int().positive(), severity: z.enum(['error', 'warning']),
  rule: z.string(), message: z.string(), suggestion: z.string(),
});
const outputSchema = z.object({ scanned: z.number().int().nonnegative(), findings: z.array(findingSchema) });
const inputSchema = z.object({ root: z.string().optional() }).strict();
const approvalStateSecret = randomBytes(32);

export function mintApprovalState(patchHash: string, expiresAt: number): string {
  const payload = `${patchHash}.${expiresAt}`;
  const signature = createHmac('sha256', approvalStateSecret).update(payload).digest('hex');
  return `${payload}.${signature}`;
}

export function verifyApprovalState(value: unknown, patchHash: string): number {
  if (typeof value !== 'string') throw new Error('Patch approval state is missing or invalid; no file was changed.');
  const [receivedHash, expiresRaw, receivedSignature, extra] = value.split('.');
  const expiresAt = Number(expiresRaw);
  if (extra !== undefined || receivedHash !== patchHash || !Number.isSafeInteger(expiresAt)) throw new Error('Patch approval does not match the current file and diff; no file was changed.');
  const payload = `${receivedHash}.${expiresAt}`;
  const expected = createHmac('sha256', approvalStateSecret).update(payload).digest();
  let actual: Buffer;
  try { actual = Buffer.from(receivedSignature ?? '', 'hex'); } catch { throw new Error('Patch approval state is invalid; no file was changed.'); }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected) || Date.now() > expiresAt) throw new Error('Patch approval is invalid or expired; no file was changed.');
  return expiresAt;
}

export function applyApprovedA11yPatch(workspace: string, file: string, original: string, proposed: string, approved: boolean): { file: string; diff: string; applied: true } {
  if (approved !== true) throw new Error('Explicit human approval is required; no file was changed.');
  const target = path.resolve(workspace, file);
  const relative = path.relative(workspace, target);
  const authorizedRoots = ['frontend/src', 'backend/src', 'mcp-server/src'].map((entry) => path.join(workspace, entry));
  const allowed = authorizedRoots.some((root) => relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative) && (target === root || target.startsWith(`${root}${path.sep}`)));
  if (!allowed || !/\.(?:ts|tsx|js|jsx|css|html)$/i.test(target) || !statSync(target, { throwIfNoEntry: false }) || lstatSync(target).isSymbolicLink() || realpathSync(target) !== target) throw new Error('Patch target must be an existing regular source file in an authorized source directory.');
  if (readFileSync(target, 'utf8') !== original) throw new Error('Patch source no longer matches the reviewed original; refresh the proposal.');
  const oldLines = original.replace(/\r\n/g, '\n').split('\n');
  const newLines = proposed.replace(/\r\n/g, '\n').split('\n');
  const relativeName = relative.replaceAll(path.sep, '/');
  const diff = [`--- a/${relativeName}`, `+++ b/${relativeName}`, `@@ -1,${oldLines.length} +1,${newLines.length} @@`, ...oldLines.map((line) => `-${line}`), ...newLines.map((line) => `+${line}`)].join('\n');
  if (readFileSync(target, 'utf8') !== original) throw new Error('Patch source changed after review; no file was changed.');
  writeFileSync(target, proposed, 'utf8');
  return { file: relativeName, diff, applied: true };
}

export function createMcpServer(): McpServer {
  const server = new McpServer({ name: 'lab6-social-evidence-audits', version: '1.0.0' });
  server.registerTool('scan_env_secrets', {
    title: 'Check environment and secret leaks',
    description: 'Scans workspace source files, tracked environment files and frontend code for likely secret exposure. Results never contain secret values.',
    inputSchema,
    outputSchema,
    annotations: { readOnlyHint: true },
  }, async ({ root }) => {
    try {
      const result = checkEnvLeaks(root);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Secret scan failed.';
      return { content: [{ type: 'text', text: message }], isError: true };
    }
  });
  server.registerTool('audit_wcag_route', {
    title: 'Audit frontend accessible controls',
    description: 'Launches headless Chromium against an authorized URL, captures a real ARIA snapshot, and checks names, labels and heading order.',
    inputSchema: z.object({ url: z.string().url() }).strict(),
    outputSchema: z.object({ violationCount: z.number().int().nonnegative(), violations: z.array(findingSchema), snapshot: z.string() }),
    annotations: { readOnlyHint: true },
  }, async ({ url }) => {
    let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
    try {
      const target = new URL(url);
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname);
      const configured = (process.env.QA_ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
      const configuredOrigins = new Set(configured.map((value) => new URL(value).origin));
      if (!loopback && !configuredOrigins.has(target.origin)) throw new Error('URL origin is not in the authorized QA allowlist.');
      if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Only HTTP(S) routes can be audited.');
      browser = await chromium.launch({
        headless: true,
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
          : {}),
      });
      const page = await browser.newPage();
      await page.goto(target.toString(), { waitUntil: 'domcontentloaded', timeout: 20_000 });
      const snapshot = await page.locator('body').ariaSnapshot({ timeout: 10_000 });
      const violations: Array<z.infer<typeof findingSchema>> = [];
      const lines = snapshot.split(/\r?\n/);
      let priorHeading = 0;
      lines.forEach((line, index) => {
        if (/\bbutton\s*:\s*(?:$|""$)/i.test(line)) violations.push({ file: target.pathname, line: index + 1, severity: 'error', rule: 'button-name', message: 'Button has no accessible name in the ARIA snapshot.', suggestion: 'Add visible text or an accessible name.' });
        const heading = line.match(/\bheading\s+"?.*?"?\s+\[level=(\d+)\]/i);
        if (heading?.[1]) {
          const level = Number(heading[1]);
          if (priorHeading && level > priorHeading + 1) violations.push({ file: target.pathname, line: index + 1, severity: 'warning', rule: 'heading-order', message: `Heading level jumps from ${priorHeading} to ${level}.`, suggestion: 'Use a logical heading hierarchy.' });
          priorHeading = level;
        }
      });
      const unlabeled = await page.locator('input:not([type="hidden"]), select, textarea').evaluateAll((elements) => elements.filter((element) => {
        const input = element as HTMLInputElement;
        return !input.labels?.length && !input.getAttribute('aria-label') && !input.getAttribute('aria-labelledby');
      }).map((element) => ({ tag: element.tagName.toLowerCase(), name: element.getAttribute('name') ?? '' })));
      unlabeled.forEach((element, index) => violations.push({ file: target.pathname, line: index + 1, severity: 'error', rule: 'form-label', message: `Unlabeled ${element.tag} control${element.name ? ` (${element.name})` : ''}.`, suggestion: 'Associate a label or provide aria-label/aria-labelledby.' }));
      const result = { violationCount: violations.length, violations, snapshot };
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Accessibility audit failed.';
      return { content: [{ type: 'text', text: message }], isError: true };
    } finally { await browser?.close(); }
  });
  server.registerTool('propose_a11y_patch', {
    title: 'Propose an accessibility patch',
    description: 'Shows the exact unified diff and asks the MCP user to approve it. Approved patches can modify existing source files under frontend/src, backend/src or mcp-server/src.',
    inputSchema: z.object({
      file: z.string().min(1).max(300),
      original: z.string().max(64_000),
      proposed: z.string().max(64_000),
    }).strict(),
    outputSchema: z.object({ file: z.string(), diff: z.string(), applied: z.boolean() }),
    annotations: { readOnlyHint: false, destructiveHint: true },
    _meta: { toolApproval: 'user-approval' },
  }, async ({ file, original, proposed }, ctx) => {
    try {
      const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
      const target = path.resolve(workspace, file);
      const relative = path.relative(workspace, target);
      const authorizedRoots = ['frontend/src', 'backend/src', 'mcp-server/src'].map((entry) => path.join(workspace, entry));
      const allowed = authorizedRoots.some((root) => relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative) && (target === root || target.startsWith(`${root}${path.sep}`)));
      if (!allowed || !/\.(?:ts|tsx|js|jsx|css|html)$/i.test(target) || !statSync(target, { throwIfNoEntry: false }) || lstatSync(target).isSymbolicLink() || realpathSync(target) !== target) throw new Error('Patch target must be an existing regular source file in an authorized source directory.');
      if (readFileSync(target, 'utf8') !== original) throw new Error('Patch source no longer matches the reviewed original; refresh the proposal.');
      const relativeName = relative.replaceAll(path.sep, '/');
      const oldLines = original.replace(/\r\n/g, '\n').split('\n');
      const newLines = proposed.replace(/\r\n/g, '\n').split('\n');
      const diff = [`--- a/${relativeName}`, `+++ b/${relativeName}`, `@@ -1,${oldLines.length} +1,${newLines.length} @@`, ...oldLines.map((line) => `-${line}`), ...newLines.map((line) => `+${line}`)].join('\n');
      const patchHash = createHash('sha256').update(`${relative}\0${original}\0${proposed}`).digest('hex');
      const approvalSchema = z.object({ approve: z.literal(true), file: z.literal(relativeName), patchHash: z.literal(patchHash) }).strict();
      const response = inputResponse(ctx.mcpReq.inputResponses, 'patch-approval');
      if (response.kind === 'elicit' && response.action === 'decline') throw new Error('Patch approval was denied; no file was changed.');
      const existingState = ctx.mcpReq.requestState();
      const expiresAt = existingState === undefined ? Date.now() + 5 * 60_000 : verifyApprovalState(existingState, patchHash);
      const approvalState = existingState === undefined ? mintApprovalState(patchHash, expiresAt) : String(existingState);
      const approval = acceptedContent(ctx.mcpReq.inputResponses, 'patch-approval', approvalSchema);
      if (!approval) return inputRequired({ requestState: approvalState, inputRequests: { 'patch-approval': inputRequired.elicit({ message: `Review this exact diff for ${relativeName} (SHA-256 ${patchHash}). Approval expires at ${new Date(expiresAt).toISOString()}. Approve only if the path and complete diff are correct:\n${diff}`, requestedSchema: approvalSchema }) } });
      const result = applyApprovedA11yPatch(workspace, file, original, proposed, true);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      return { content: [{ type: 'text', text: error instanceof Error ? error.message : 'Patch proposal failed.' }], isError: true };
    }
  });
  server.registerTool('inspect_project_file', {
    title: 'Inspect project source file',
    description: 'Read-only inspection of one source or configuration file inside this workspace. Secret files and files larger than 64 KB are refused.',
    inputSchema: z.object({ file: z.string().min(1).max(300) }).strict(),
    outputSchema: z.object({ file: z.string(), content: z.string() }),
  }, async ({ file }) => {
    try {
      const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
      const target = path.resolve(workspace, file);
      const relative = path.relative(workspace, target);
      if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || /(^|[\\/])\.env(?:\.|$)|credentials|secrets?/i.test(relative)) throw new Error('File path is outside the inspectable source boundary.');
      if (!/\.(?:ts|tsx|js|jsx|json|md|css|html|ya?ml)$/i.test(target)) throw new Error('Only source and documentation files can be inspected.');
      if (statSync(target).size > 64 * 1024) throw new Error('File exceeds the 64 KB inspection limit.');
      const result = { file: relative.split(path.sep).join('/'), content: readFileSync(target, 'utf8') };
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      return { content: [{ type: 'text', text: error instanceof Error ? error.message : 'Source inspection failed.' }], isError: true };
    }
  });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  transport.onerror = (error) => process.stderr.write(`[mcp] transport error: ${error.message}\n`);
  server.connect(transport).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[mcp] startup failed: ${message}\n`);
    process.exitCode = 1;
  });
}
