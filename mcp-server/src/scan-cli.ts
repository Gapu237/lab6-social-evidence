import { checkEnvLeaks } from './audits.js';

const result = checkEnvLeaks();
for (const finding of result.findings) {
  process.stdout.write(`${finding.severity.toUpperCase()} ${finding.file}:${finding.line} ${finding.rule}: ${finding.message} Suggested fix: ${finding.suggestion}\n`);
}
process.stdout.write(`Scanned ${result.scanned} source/configuration files; ${result.findings.length} finding(s). Secret values are never printed.\n`);
if (result.findings.some((finding) => finding.severity === 'error')) process.exitCode = 1;
