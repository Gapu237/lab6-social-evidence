import { connectStreamableHttp, runGeminiQaAgent, runQaAgent, configuredTargetsFromEnv } from './qa-agent.js';
import { fileURLToPath } from 'node:url';

const targets = configuredTargetsFromEnv();
const projectRoot = process.cwd();
targets.push({ label: 'custom-audit', command: process.execPath, args: [fileURLToPath(new URL('./server.js', import.meta.url))], cwd: projectRoot });
if (targets.length === 0) {
  process.stderr.write('No external MCP servers configured. Set PLAYWRIGHT_MCP_COMMAND/ARGS and CHROME_DEVTOOLS_MCP_COMMAND/ARGS.\n');
  process.exitCode = 2;
} else {
  const connect = async (target: typeof targets[number]) => 'endpoint' in target ? connectStreamableHttp(target) : (await import('./qa-agent.js')).connectStdio(target);
  const report = process.env.GEMINI_API_KEY
    ? await runGeminiQaAgent(targets as Parameters<typeof runGeminiQaAgent>[0], process.env.GEMINI_API_KEY, connect, 20)
    : await runQaAgent(targets as Parameters<typeof runQaAgent>[0], connect, 20);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (report.observations.some((item) => item.error)) process.exitCode = 1;
}
