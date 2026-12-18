import { runQaAgent, targetsFromEnv } from './qa-agent.js';

const targets = targetsFromEnv();
if (targets.length === 0) {
  process.stderr.write('No external MCP servers configured. Set PLAYWRIGHT_MCP_COMMAND/ARGS and CHROME_DEVTOOLS_MCP_COMMAND/ARGS.\n');
  process.exitCode = 2;
} else {
  const report = await runQaAgent(targets, undefined, 20);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (report.observations.some((item) => item.error)) process.exitCode = 1;
}
