export type PlayFailureKind = 'blocked' | 'unsupported' | 'failed' | 'aborted';

export function classifyPlayFailure(error: unknown): PlayFailureKind {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
  if (name === 'AbortError') return 'aborted';
  if (name === 'NotAllowedError') return 'blocked';
  if (name === 'NotSupportedError') return 'unsupported';
  return 'failed';
}

export function playFailureMessage(kind: PlayFailureKind, manual: boolean): string | null {
  if (kind === 'aborted') return null;
  if (kind === 'blocked') return manual
    ? 'The browser blocked playback. Check browser media permissions and press Play again.'
    : 'Autoplay needs a user gesture. Press Play to start this demo video.';
  if (kind === 'unsupported') return 'This browser cannot decode the video. The demo requires MP4 with H.264 video.';
  return 'Video playback failed. Check that the local video URL is reachable.';
}

export function prepareVideoElement(video: HTMLVideoElement, source: string): void {
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  if (video.getAttribute('src') !== source) {
    video.setAttribute('src', source);
    video.load();
  }
}

export function releaseVideoElement(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

export function isLocalSyntheticTestModeEnabled(capabilities: {
  viteDevelopment: boolean;
  viteFlag: string | undefined;
  viteServerFlag: boolean;
  backendFlag: boolean;
}): boolean {
  return capabilities.viteDevelopment
    && capabilities.viteFlag === 'true'
    && capabilities.viteServerFlag
    && capabilities.backendFlag;
}
