import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { applyApprovedA11yPatch, mintApprovalState, verifyApprovalState } from '../server.js';

const workspace = path.resolve(import.meta.dirname, '../../..');
const targets: string[] = [];
afterEach(() => {
  for (const target of targets.splice(0)) if (existsSync(target)) rmSync(target);
});

function sourceFixture(): string {
  const target = path.join(workspace, 'mcp-server', 'src', '__tests__', `approval-${randomUUID()}.tsx`);
  targets.push(target);
  return target;
}

describe('approved accessibility patch writes', () => {
  it('rejects approval states that mismatch the patch or expire', () => {
    const state = mintApprovalState('expected-hash', Date.now() + 60_000);
    expect(verifyApprovalState(state, 'expected-hash')).toBeGreaterThan(Date.now());
    expect(() => verifyApprovalState(state, 'different-hash')).toThrow(/does not match/i);
    expect(() => verifyApprovalState(mintApprovalState('expected-hash', Date.now() - 1), 'expected-hash')).toThrow(/expired/i);
  });

  it('leaves the authorized source unchanged when approval is missing or denied', () => {
    const target = sourceFixture();
    const original = 'export const Label = () => <button />;\n';
    writeFileSync(target, original, 'utf8');
    expect(() => applyApprovedA11yPatch(workspace, path.relative(workspace, target), original, 'export const Label = () => <button>Save</button>;\n', false)).toThrow(/approval/i);
    expect(readFileSync(target, 'utf8')).toBe(original);
  });

  it('applies only an approved, current patch to an authorized source file and returns a unified diff', () => {
    const target = sourceFixture();
    const original = 'export const Label = () => <button />;\n';
    const proposed = 'export const Label = () => <button>Save</button>;\n';
    writeFileSync(target, original, 'utf8');
    const result = applyApprovedA11yPatch(workspace, path.relative(workspace, target), original, proposed, true);
    expect(readFileSync(target, 'utf8')).toBe(proposed);
    expect(result).toMatchObject({ applied: true, diff: expect.stringContaining('@@ -1,2 +1,2 @@') });
    expect(result.diff).toContain('--- a/mcp-server/src/__tests__/approval-');
  });

  it('rejects stale originals and paths outside the authorized source roots', () => {
    const target = sourceFixture();
    const original = 'current\n';
    writeFileSync(target, original, 'utf8');
    expect(() => applyApprovedA11yPatch(workspace, path.relative(workspace, target), 'stale\n', 'changed\n', true)).toThrow(/no longer matches/i);
    expect(() => applyApprovedA11yPatch(workspace, '../package.json', '{}', '{"changed":true}', true)).toThrow(/authorized source/i);
    expect(readFileSync(target, 'utf8')).toBe(original);
  });
});
