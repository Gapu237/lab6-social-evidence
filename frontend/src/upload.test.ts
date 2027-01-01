import { describe, expect, it, vi } from 'vitest';
import { uploadBinary } from './upload';

class FakeXhr {
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  status = 200;
  onload: (() => unknown) | null = null;
  onerror: (() => unknown) | null = null;
  onabort: (() => unknown) | null = null;
  open = vi.fn(); setRequestHeader = vi.fn(); send = vi.fn();
  complete() { this.onload?.(); }
  fail() { this.onerror?.(); }
  cancel() { this.onabort?.(); }
}

describe('direct image upload transport', () => {
  it('reports upload progress and completes successful PUT requests', async () => {
    const xhr = new FakeXhr(); const progress = vi.fn();
    const promise = uploadBinary('https://r2.example.test/put', { 'Content-Type': 'image/png' }, new File(['png'], 'sample.png', { type: 'image/png' }), progress, () => xhr as unknown as XMLHttpRequest);
    expect(xhr.open).toHaveBeenCalledWith('PUT', 'https://r2.example.test/put');
    expect(xhr.setRequestHeader).toHaveBeenCalledWith('Content-Type', 'image/png');
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 } as ProgressEvent);
    expect(progress).toHaveBeenCalledWith(50);
    xhr.complete(); await expect(promise).resolves.toBeUndefined();
  });

  it('surfaces storage failures instead of reporting a saved post', async () => {
    const xhr = new FakeXhr(); xhr.status = 403;
    const promise = uploadBinary('https://r2.example.test/expired', {}, new File(['png'], 'sample.png'), () => undefined, () => xhr as unknown as XMLHttpRequest);
    xhr.complete(); await expect(promise).rejects.toThrow('Storage upload failed (403).');
  });

  it('surfaces cancellation while a PUT is in progress', async () => {
    const xhr = new FakeXhr();
    const promise = uploadBinary('https://r2.example.test/put', {}, new File(['png'], 'sample.png'), () => undefined, () => xhr as unknown as XMLHttpRequest);
    xhr.cancel(); await expect(promise).rejects.toThrow('Upload cancelled.');
  });
});
