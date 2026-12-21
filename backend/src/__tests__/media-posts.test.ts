import request from 'supertest';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { Post } from '../models/post.js';
import { R2MediaStorage, setTestMediaStorage, type MediaStorage, type StoredImage } from '../storage/media-storage.js';

const validToken = 'Bearer isolated-test-token';
const testOwnerHash = createHash('sha256').update('isolated-test-user').digest('hex');
const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const makeStorage = (overrides: Partial<MediaStorage> = {}) => ({
  signPut: vi.fn(async () => 'https://r2.example.test/signed-put'),
  readImage: vi.fn(async (): Promise<StoredImage | null> => ({ size: pngHeader.length, contentType: 'image/png', authorUid: testOwnerHash, expectedSize: String(pngHeader.length), etag: '"test-etag"', bytes: pngHeader })),
  deleteObject: vi.fn(async () => undefined),
  promoteImage: vi.fn(async (key: string) => key.replace(/^uploads\//, 'media/')),
  ...overrides,
});
const testFinalKey = `media/${testOwnerHash}/01234567-89ab-cdef-0123-456789abcdef`;
const validPostDocument = { _id: 'post-test-id', mediaUrl: `https://cdn.example.test/${testFinalKey}`, caption: 'Synthetic browser fixture', contentType: 'image/png', mediaSize: 8, createdAt: new Date('2026-12-18T00:00:00.000Z') };

describe('direct media and social post API', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  afterEach(() => {
    delete process.env.AUTH_TEST_MODE;
    delete process.env.R2_PUBLIC_BASE_URL;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = originalNodeEnv;
    setTestMediaStorage(null);
    vi.restoreAllMocks();
  });
  const enableIsolatedAuth = () => { process.env.NODE_ENV = 'test'; process.env.AUTH_TEST_MODE = 'true'; };
  const validObjectKey = 'uploads/' + 'a'.repeat(64) + '/01234567-89ab-cdef-0123-456789abcdef';

  it('returns 401 for absent and invalid bearer tokens', async () => {
    enableIsolatedAuth();
    expect((await request(app).post('/api/v2/media/sign').send({ contentType: 'image/png', size: 8 })).status).toBe(401);
    expect((await request(app).post('/api/v2/media/sign').set('Authorization', 'Bearer invalid-token').send({ contentType: 'image/png', size: 8 })).status).toBe(401);
  });

  it('never accepts the isolated mock token outside NODE_ENV=test', async () => {
    process.env.NODE_ENV = 'development'; process.env.AUTH_TEST_MODE = 'true';
    const response = await request(app).post('/api/v2/media/sign').set('Authorization', validToken).send({ contentType: 'image/png', size: 8 });
    expect(response.status).toBe(401);
  });

  it('rejects files over 5 MB and unsupported MIME types before signing', async () => {
    enableIsolatedAuth(); const storage = makeStorage(); setTestMediaStorage(storage);
    const oversized = await request(app).post('/api/v2/media/sign').set('Authorization', validToken).send({ contentType: 'image/png', size: 5 * 1024 * 1024 + 1 });
    const unsupported = await request(app).post('/api/v2/media/sign').set('Authorization', validToken).send({ contentType: 'image/gif', size: 8 });
    const forged = await request(app).post('/api/v2/media/sign').set('Authorization', validToken).send({ contentType: 'image/png', size: 8, authorUid: 'attacker' });
    expect(oversized.status).toBe(400);
    expect(unsupported.status).toBe(400);
    expect(forged.status).toBe(400);
    expect(storage.signPut).not.toHaveBeenCalled();
  });

  it('creates a 300-second content-type-bound signed PUT URL', async () => {
    enableIsolatedAuth(); const storage = makeStorage(); setTestMediaStorage(storage);
    const response = await request(app).post('/api/v2/media/sign').set('Authorization', validToken).send({ contentType: 'image/png', size: 8 });
    expect(response.status).toBe(200);
    expect(response.body.expiresIn).toBeLessThanOrEqual(300);
    expect(response.body.requiredHeaders).toMatchObject({ 'Content-Type': 'image/png', 'x-amz-meta-authoruid': testOwnerHash, 'x-amz-meta-expectedsize': '8' });
    expect(response.body.objectKey).toMatch(/^uploads\/[a-f0-9]{64}\/[0-9a-f-]{36}$/i);
    expect(storage.signPut).toHaveBeenCalledWith(expect.objectContaining({ contentType: 'image/png', expiresIn: 300, size: 8, authorUid: testOwnerHash }));
  });

  it('rejects unknown keys, foreign objects and invalid binary signatures', async () => {
    enableIsolatedAuth(); process.env.R2_PUBLIC_BASE_URL = 'https://cdn.example.test';
    const storage = makeStorage(); setTestMediaStorage(storage);
    const createSpy = vi.spyOn(Post, 'create');
    const foreign = await request(app).post('/api/v2/posts').set('Authorization', validToken).send({ objectKey: validObjectKey, caption: 'No access' });
    expect(foreign.status).toBe(400);
    expect(storage.readImage).not.toHaveBeenCalled();

    const objectKey = `uploads/${testOwnerHash}/01234567-89ab-cdef-0123-456789abcdef`;
    vi.mocked(storage.readImage).mockResolvedValueOnce({ size: 4, contentType: 'image/png', authorUid: testOwnerHash, expectedSize: '4', etag: '"bad-etag"', bytes: new Uint8Array([1, 2, 3, 4]) });
    const invalid = await request(app).post('/api/v2/posts').set('Authorization', validToken).send({ objectKey, caption: 'Not actually an image' });
    expect(invalid.status).toBe(400);
    expect(storage.deleteObject).toHaveBeenCalledWith(objectKey);

    vi.mocked(storage.readImage).mockResolvedValueOnce({ size: 8, contentType: 'image/png', authorUid: 'another-account', expectedSize: '8', etag: '"bad-etag"', bytes: pngHeader });
    const wrongOwner = await request(app).post('/api/v2/posts').set('Authorization', validToken).send({ objectKey, caption: 'Foreign uploaded object' });
    expect(wrongOwner.status).toBe(400);
    expect(storage.deleteObject).toHaveBeenCalledTimes(2);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('rejects oversized stored objects and client-controlled author or media URLs', async () => {
    enableIsolatedAuth(); process.env.R2_PUBLIC_BASE_URL = 'https://cdn.example.test';
    const storage = makeStorage(); setTestMediaStorage(storage);
    const objectKey = `uploads/${testOwnerHash}/01234567-89ab-cdef-0123-456789abcdef`;
    vi.mocked(storage.readImage).mockResolvedValueOnce({ size: 5 * 1024 * 1024 + 1, contentType: 'image/png', authorUid: testOwnerHash, expectedSize: String(5 * 1024 * 1024 + 1), etag: '"big-etag"', bytes: pngHeader });
    const oversized = await request(app).post('/api/v2/posts').set('Authorization', validToken).send({ objectKey, caption: 'Too large' });
    const forged = await request(app).post('/api/v2/posts').set('Authorization', validToken).send({ objectKey, caption: 'forged', authorUid: 'attacker', mediaUrl: 'https://attacker.test/image.png' });
    expect(oversized.status).toBe(400);
    expect(forged.status).toBe(400);
    expect(storage.deleteObject).toHaveBeenCalledWith(objectKey);
  });

  it('persists an owned, signed, correctly typed image post and exposes the public feed', async () => {
    enableIsolatedAuth(); process.env.R2_PUBLIC_BASE_URL = 'https://cdn.example.test';
    const storage = makeStorage(); setTestMediaStorage(storage);
    vi.spyOn(Post, 'create').mockResolvedValue(validPostDocument as never);
    const signed = await request(app).post('/api/v2/media/sign').set('Authorization', validToken).send({ contentType: 'image/png', size: pngHeader.length });
    expect(signed.status).toBe(200);
    expect(signed.body.uploadUrl).toBe('https://r2.example.test/signed-put');
    const objectKey = signed.body.objectKey as string;
    const finalKey = objectKey.replace(/^uploads\//, 'media/');
    const created = await request(app).post('/api/v2/posts').set('Authorization', validToken).send({ objectKey, caption: 'Synthetic browser fixture' });
    expect(created.status).toBe(201);
    expect(created.body.post).toMatchObject({ mediaUrl: validPostDocument.mediaUrl, caption: 'Synthetic browser fixture', contentType: 'image/png', mediaSize: 8 });
    expect(Post.create).toHaveBeenCalledWith(expect.objectContaining({ authorUid: 'isolated-test-user', objectKey: finalKey, mediaUrl: `https://cdn.example.test/${finalKey}` }));
    expect(created.body.realtimePublished).toBe(false);

    vi.spyOn(Post, 'find').mockReturnValue({ sort: () => ({ limit: () => ({ lean: async () => [validPostDocument] }) }) } as never);
    const list = await request(app).get('/api/v2/posts');
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
  });
});

describe('AWS SDK R2 presigner', () => {
  it('includes content type and ownership metadata in the signed headers', async () => {
    const prior = { account: process.env.R2_ACCOUNT_ID, access: process.env.R2_ACCESS_KEY_ID, secret: process.env.R2_SECRET_ACCESS_KEY, bucket: process.env.R2_BUCKET_NAME };
    process.env.R2_ACCOUNT_ID = 'test-account'; process.env.R2_ACCESS_KEY_ID = 'test-access-key'; process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key'; process.env.R2_BUCKET_NAME = 'test-bucket';
    try {
      const storage = new R2MediaStorage();
      const url = new URL(await storage.signPut({ objectKey: `uploads/${testOwnerHash}/test`, contentType: 'image/png', authorUid: testOwnerHash, size: 8, expiresIn: 300 }));
      expect(Number(url.searchParams.get('X-Amz-Expires'))).toBeLessThanOrEqual(300);
      const headers = url.searchParams.get('X-Amz-SignedHeaders')?.split(';') ?? [];
      expect(headers).toEqual(expect.arrayContaining(['content-type', 'x-amz-meta-authoruid', 'x-amz-meta-expectedsize']));
      expect(url.searchParams.get('X-Amz-Credential')).toContain('test-access-key');
    } finally {
      if (prior.account === undefined) delete process.env.R2_ACCOUNT_ID; else process.env.R2_ACCOUNT_ID = prior.account;
      if (prior.access === undefined) delete process.env.R2_ACCESS_KEY_ID; else process.env.R2_ACCESS_KEY_ID = prior.access;
      if (prior.secret === undefined) delete process.env.R2_SECRET_ACCESS_KEY; else process.env.R2_SECRET_ACCESS_KEY = prior.secret;
      if (prior.bucket === undefined) delete process.env.R2_BUCKET_NAME; else process.env.R2_BUCKET_NAME = prior.bucket;
    }
  });
});
