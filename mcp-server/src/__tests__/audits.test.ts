import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { auditWcagButtons, checkEnvLeaks } from '../audits.js';

const project = path.resolve(import.meta.dirname, '../../..');
const fixtures: string[] = [];
function fixture(): string {
  const directory = mkdtempSync(path.join(project, '.local-verification-'));
  fixtures.push(directory);
  writeFileSync(path.join(directory, 'package.json'), '{"private":true}');
  writeFileSync(path.join(directory, '.gitignore'), '');
  return directory;
}
afterEach(() => {
  for (const directory of fixtures.splice(0)) {
    const resolved = path.resolve(directory);
    if (!resolved.startsWith(`${project}${path.sep}`)) throw new Error('Refusing fixture cleanup outside project workspace.');
    rmSync(resolved, { recursive: true, force: true });
  }
});

describe('workspace audit tools', () => {
  it('finds an intentionally planted synthetic secret and redacts its value', () => {
    const root = fixture();
    const planted = ['ghp_', '123456789012345678901234567890123456'].join('');
    writeFileSync(path.join(root, 'sample.ts'), `const token = "${planted}";\nconst privateKey = "synthetic-private-key-value-12345";\n`);
    const result = checkEnvLeaks(root);
    expect(result.findings.some((item) => item.rule === 'github-token')).toBe(true);
    expect(result.findings.some((item) => item.rule === 'ast-secret-literal')).toBe(true);
    expect(JSON.stringify(result)).not.toContain(planted);
    expect(result.findings[0]).toMatchObject({ file: 'sample.ts', line: 1, severity: 'error' });
  });

  it('scans an untracked authorized dotenv file without returning its value', () => {
    const root = fixture();
    const planted = 'synthetic-secret-value-12345';
    writeFileSync(path.join(root, '.env'), `R2_SECRET_ACCESS_KEY=${planted}\n`);
    const result = checkEnvLeaks(root);
    expect(result.findings).toContainEqual(expect.objectContaining({ file: '.env', rule: 'dotenv-secret-assignment', severity: 'error' }));
    expect(JSON.stringify(result)).not.toContain(planted);
  });

  it('detects an intentionally unlabelled button with a source line and repair suggestion', () => {
    const root = fixture();
    mkdirSync(path.join(root, 'frontend', 'src'), { recursive: true });
    writeFileSync(path.join(root, 'frontend', 'src', 'bad.tsx'), 'export const Bad = () => <button onClick={() => {}}> </button>;\n');
    const result = auditWcagButtons(root);
    expect(result.findings).toContainEqual(expect.objectContaining({ rule: 'unnamed-button', file: 'frontend/src/bad.tsx', line: 1, suggestion: expect.any(String) }));
  });

  it('detects nested interactive elements and empty accessible names', () => {
    const root = fixture();
    mkdirSync(path.join(root, 'frontend', 'src'), { recursive: true });
    writeFileSync(path.join(root, 'frontend', 'src', 'nested.tsx'), '<button aria-label=""></button><button><a href="/">Open</a></button>\n');
    const result = auditWcagButtons(root);
    expect(result.findings.map((item) => item.rule)).toEqual(expect.arrayContaining(['unnamed-button', 'nested-interactive']));
  });

  it('rejects scan roots outside the project workspace', () => {
    expect(() => checkEnvLeaks(path.dirname(project))).toThrow(/restricted to this project workspace/i);
  });

  it('detects a tracked private .env file without reading or returning its contents', () => {
    const root = fixture();
    execFileSync('git', ['init', root], { stdio: 'ignore' });
    writeFileSync(path.join(root, '.env'), 'DEMO_PRIVATE_VALUE=never-return-this\n');
    execFileSync('git', ['-C', root, 'add', '.env'], { stdio: 'ignore' });
    const result = checkEnvLeaks(root);
    expect(result.findings).toContainEqual(expect.objectContaining({ rule: 'tracked-private-env', file: '.env' }));
    expect(JSON.stringify(result)).not.toContain('never-return-this');
  });

  it('does not report planted fixtures as actual workspace defects', () => {
    const content = readFileSync(path.join(project, 'frontend', 'src', 'main.tsx'), 'utf8');
    expect(content).not.toMatch(/__planted_mcp_fixture__/);
  });
});
