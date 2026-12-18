import { describe, expect, it } from 'vitest';
import { resolveMediaUrl } from './mediaUrl';

describe('resolveMediaUrl', () => {
  it('resolves seeded root-relative videos against the frontend origin', () => {
    expect(resolveMediaUrl('/videos/stage-synthetic-60fps.mp4', 'http://localhost:5173'))
      .toBe('http://localhost:5173/videos/stage-synthetic-60fps.mp4');
  });
  it('preserves absolute video URLs', () => {
    expect(resolveMediaUrl('https://media.example.test/demo.mp4', 'http://localhost:5173'))
      .toBe('https://media.example.test/demo.mp4');
  });
  it('rejects malformed URLs safely', () => {
    expect(resolveMediaUrl('http://[invalid', 'http://localhost:5173')).toBe('');
  });
});
