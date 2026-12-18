import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod/v4';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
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
