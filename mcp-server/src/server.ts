import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod/v4';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync, statSync } from 'node:fs';
import { auditWcagButtons, checkEnvLeaks } from './audits.js';

const findingSchema = z.object({
  file: z.string(), line: z.number().int().positive(), severity: z.enum(['error', 'warning']),
  rule: z.string(), message: z.string(), suggestion: z.string(),
});
const outputSchema = z.object({ scanned: z.number().int().nonnegative(), findings: z.array(findingSchema) });
const inputSchema = z.object({ root: z.string().optional() }).strict();

export function createMcpServer(): McpServer {
  const server = new McpServer({ name: 'lab6-social-evidence-audits', version: '1.0.0' });
  server.registerTool('check_env_leaks', {
    title: 'Check environment and secret leaks',
    description: 'Scans workspace source files, tracked environment files and frontend code for likely secret exposure. Results never contain secret values.',
    inputSchema,
    outputSchema,
  }, async ({ root }) => {
    try {
      const result = checkEnvLeaks(root);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Secret scan failed.';
      return { content: [{ type: 'text', text: message }], isError: true };
    }
  });
  server.registerTool('audit_wcag_buttons', {
    title: 'Audit frontend accessible controls',
    description: 'Scans React TypeScript frontend source for clickable divs, unnamed buttons, unlabelled controls and invalid aria-pressed use.',
    inputSchema,
    outputSchema,
  }, async ({ root }) => {
    try {
      const result = auditWcagButtons(root);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Accessibility audit failed.';
      return { content: [{ type: 'text', text: message }], isError: true };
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
