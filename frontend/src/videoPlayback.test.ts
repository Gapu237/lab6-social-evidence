import { describe, expect, it, vi } from 'vitest';
import { classifyPlayFailure, isLocalSyntheticTestModeEnabled, playFailureMessage, prepareVideoElement, releaseVideoElement } from './videoPlayback';

describe('video playback lifecycle', () => {
  it('restores a source after StrictMode cleanup and keeps playback muted and inline', () => {
    let source: string | null = null;
    const fakeVideo = {
      muted: false, defaultMuted: false, playsInline: false,
      getAttribute: (name: string) => name === 'src' ? source : null,
      setAttribute: vi.fn((name: string, value: string) => { if (name === 'src') source = value; }),
      removeAttribute: vi.fn((name: string) => { if (name === 'src') source = null; }),
      load: vi.fn(), pause: vi.fn(),
    } as unknown as HTMLVideoElement;
    const url = 'http://localhost:5173/videos/stage-synthetic-60fps.mp4';

    prepareVideoElement(fakeVideo, url);
    expect(source).toBe(url);
    expect(fakeVideo.muted).toBe(true);
    expect(fakeVideo.defaultMuted).toBe(true);
    expect(fakeVideo.playsInline).toBe(true);
    releaseVideoElement(fakeVideo);
    expect(source).toBeNull();
    prepareVideoElement(fakeVideo, url);
    expect(source).toBe(url);
    expect(fakeVideo.load).toHaveBeenCalledTimes(3);
    expect(fakeVideo.pause).toHaveBeenCalledOnce();
  });

  it('distinguishes autoplay policy, unsupported media and lifecycle abort errors', () => {
    expect(classifyPlayFailure({ name: 'NotAllowedError' })).toBe('blocked');
    expect(classifyPlayFailure({ name: 'NotSupportedError' })).toBe('unsupported');
    expect(classifyPlayFailure({ name: 'AbortError' })).toBe('aborted');
    expect(playFailureMessage('aborted', false)).toBeNull();
    expect(playFailureMessage('blocked', false)).toContain('user gesture');
    expect(playFailureMessage('unsupported', true)).toContain('H.264');
  });
});

describe('local synthetic test mode capability agreement', () => {
  const enabled = { viteDevelopment: true, viteFlag: 'true', viteServerFlag: true, backendFlag: true };
  it('enables only when development and all three capabilities agree', () => {
    expect(isLocalSyntheticTestModeEnabled(enabled)).toBe(true);
    expect(isLocalSyntheticTestModeEnabled({ ...enabled, viteDevelopment: false })).toBe(false);
    expect(isLocalSyntheticTestModeEnabled({ ...enabled, viteFlag: 'false' })).toBe(false);
    expect(isLocalSyntheticTestModeEnabled({ ...enabled, viteServerFlag: false })).toBe(false);
    expect(isLocalSyntheticTestModeEnabled({ ...enabled, backendFlag: false })).toBe(false);
  });
});
