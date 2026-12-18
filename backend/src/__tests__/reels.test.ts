import { app } from '../app.js';
import { Reel } from '../models/reel.js';
import { AppealSignature } from '../models/appeal-signature.js';
import { SyntheticTestEndorsement } from '../models/synthetic-test-endorsement.js';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('reel read API', () => {
  afterEach(() => vi.restoreAllMocks());
  it('reports sanitized database and local feature readiness', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', service: 'himass-telemetry-api' });
    expect(typeof response.body.database.connected).toBe('boolean');
    expect(typeof response.body.features.syntheticTestEndorsements).toBe('boolean');
    expect(JSON.stringify(response.body)).not.toContain('mongodb');
  });
  it('returns paginated list results', async () => {
    vi.spyOn(Reel, 'find').mockReturnValue({ sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [{ title: 'Fixture' }] }) }) }) } as never);
    vi.spyOn(Reel, 'countDocuments').mockResolvedValue(1 as never);
    const response = await request(app).get('/api/v2/reels?limit=5');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ total: 1, limit: 5, items: [{ title: 'Fixture' }] });
  });
  it('rejects invalid IDs and returns 404 for missing records', async () => {
    expect((await request(app).get('/api/v2/reels/nope')).status).toBe(400);
    vi.spyOn(Reel, 'findById').mockReturnValue({ lean: async () => null } as never);
    expect((await request(app).get('/api/v2/reels/0123456789abcdef01234567')).status).toBe(404);
  });
});

describe('endorsement API (mocked transaction/session)', () => {
  const id = '0123456789abcdef01234567';
  const hash = 'a'.repeat(64);
  const prepareSession = (callbackResult?: unknown) => {
    const session = { withTransaction: vi.fn(async (callback: () => Promise<void>) => { await callback(); return callbackResult; }), endSession: vi.fn(async () => undefined) };
    vi.spyOn(Reel, 'startSession').mockResolvedValue(session as never);
    return session;
  };
  afterEach(() => vi.restoreAllMocks());
  it('rejects invalid reel IDs and voter identity', async () => {
    expect((await request(app).patch('/api/v2/reels/bad/endorse').send({ voterHash: hash })).status).toBe(400);
    expect((await request(app).patch(`/api/v2/reels/${id}/endorse`).send({ voterHash: 'bad' })).status).toBe(400);
  });
  it('inserts a signature and returns atomically incremented count', async () => {
    const session = prepareSession();
    vi.spyOn(AppealSignature, 'create').mockResolvedValue([] as never);
    vi.spyOn(Reel, 'findByIdAndUpdate').mockReturnValue({ select: async () => ({ endorseCount: 3 }) } as never);
    const response = await request(app).patch(`/api/v2/reels/${id}/endorse`).send({ voterHash: hash });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ endorseCount: 3 });
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(Reel.findByIdAndUpdate).toHaveBeenCalledWith(id, { $inc: { endorseCount: 1 } }, expect.objectContaining({ returnDocument: 'after', session }));
  });
  it('maps duplicate-key errors to 409', async () => {
    prepareSession();
    vi.spyOn(AppealSignature, 'create').mockRejectedValue(Object.assign(new Error('duplicate'), { code: 11000 }));
    const response = await request(app).patch(`/api/v2/reels/${id}/endorse`).send({ voterHash: hash });
    expect(response.status).toBe(409);
  });
  it('returns transaction errors without incrementing after signature failure', async () => {
    const session = prepareSession();
    vi.spyOn(AppealSignature, 'create').mockRejectedValue(new Error('write failed'));
    const response = await request(app).patch(`/api/v2/reels/${id}/endorse`).send({ voterHash: hash });
    expect(response.status).toBe(500);
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
  });
});

describe('development synthetic test endorsements (mocked database)', () => {
  const id = '0123456789abcdef01234567';
  const hash = 'b'.repeat(64);
  afterEach(() => { delete process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS; delete process.env.NODE_ENV; vi.restoreAllMocks(); });
  const enable = () => {
    process.env.NODE_ENV = 'development'; process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS = 'true';
    vi.spyOn(SyntheticTestEndorsement, 'init').mockResolvedValue(SyntheticTestEndorsement as never);
  };
  const syntheticReel = () => vi.spyOn(Reel, 'findById').mockReturnValue({ select: () => ({ lean: async () => ({ _id: id, title: '[SYNTHETIC TEST FIXTURE] Sample', source: 'Synthetic fixture; no source evidence' }) }) } as never);

  it('keeps test endorsement routes unavailable unless explicitly enabled', async () => {
    delete process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS;
    const response = await request(app).patch(`/api/v2/reels/${id}/test-endorse`).send({ voterHash: hash });
    expect(response.status).toBe(404);
  });
  it('records a test vote separately and never calls community count updates', async () => {
    enable(); syntheticReel();
    const communityCreate = vi.spyOn(AppealSignature, 'create');
    const communityUpdate = vi.spyOn(Reel, 'findByIdAndUpdate');
    vi.spyOn(SyntheticTestEndorsement, 'create').mockResolvedValue({} as never);
    vi.spyOn(SyntheticTestEndorsement, 'countDocuments').mockResolvedValue(2 as never);
    const response = await request(app).patch(`/api/v2/reels/${id}/test-endorse`).send({ voterHash: hash });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ testEndorseCount: 2, scope: 'development-test-only' });
    expect(SyntheticTestEndorsement.create).toHaveBeenCalledWith({ reelId: id, voterHash: hash });
    expect(communityCreate).not.toHaveBeenCalled();
    expect(communityUpdate).not.toHaveBeenCalled();
  });
  it('reports the separately stored test count', async () => {
    enable(); syntheticReel();
    vi.spyOn(SyntheticTestEndorsement, 'countDocuments').mockResolvedValue(4 as never);
    const response = await request(app).get(`/api/v2/reels/${id}/test-endorsements`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ testEndorseCount: 4, scope: 'development-test-only' });
  });
  it('maps a duplicate test identity to HTTP 409', async () => {
    enable(); syntheticReel();
    const communityUpdate = vi.spyOn(Reel, 'findByIdAndUpdate');
    vi.spyOn(SyntheticTestEndorsement, 'create').mockRejectedValue(Object.assign(new Error('duplicate'), { code: 11000 }));
    const response = await request(app).patch(`/api/v2/reels/${id}/test-endorse`).send({ voterHash: hash });
    expect(response.status).toBe(409);
    expect(communityUpdate).not.toHaveBeenCalled();
  });
});




