import 'dotenv/config';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppealSignature } from '../models/appeal-signature.js';
import { Reel } from '../models/reel.js';
import { SyntheticTestEndorsement } from '../models/synthetic-test-endorsement.js';
import { app } from '../app.js';
import request from 'supertest';

const uri = process.env.MONGODB_TEST_URI;
const testDatabaseName = (() => {
  if (!uri) return '';
  try { return new URL(uri).pathname.replace(/^\//, '').split('/')[0].split('?')[0]; } catch { return ''; }
})();
const applicationDatabaseName = (() => {
  const appUri = process.env.MONGODB_URI;
  if (!appUri) return '';
  try { return new URL(appUri).pathname.replace(/^\//, '').split('/')[0].split('?')[0]; } catch { return ''; }
})();
if (uri && (!/(^|[-_])(test|testing)([-_]|$)/i.test(testDatabaseName) || /prod|production|live|main|application/i.test(testDatabaseName) || testDatabaseName === applicationDatabaseName)) {
  throw new Error('MONGODB_TEST_URI must target an isolated database with test/testing in its name; refusing to run integration tests.');
}
describe.skipIf(!uri)('MongoDB integration (requires MONGODB_TEST_URI; replica set required)', () => {
  let reelId = '';
  const hash = 'b'.repeat(64);
  beforeAll(async () => { await mongoose.connect(uri!, { serverSelectionTimeoutMS: 7000, connectTimeoutMS: 7000 }); await Promise.all([Reel.init(), AppealSignature.init(), SyntheticTestEndorsement.init()]); const reel = await Reel.create({ title: '[SYNTHETIC TEST FIXTURE] Integration Sample', description: 'Synthetic isolated database test only. Not esports evidence.', videoUrl: 'https://example.invalid/test', playerTag: 'Himass', tournamentStage: 'Synthetic', telemetry: { fps: 60, verticalRecoilDeg: 0, syncOffsetMs: 0 }, source: 'Synthetic fixture; isolated test only' }); reelId = reel.id; }, 9000);
  afterAll(async () => { try { if (mongoose.connection.readyState === 1 && reelId) { await AppealSignature.deleteMany({ reelId }); await SyntheticTestEndorsement.deleteMany({ reelId }); await Reel.findByIdAndDelete(reelId); } } finally { if (mongoose.connection.readyState !== 0) await mongoose.disconnect(); } }, 9000);
  it('connects and creates the compound unique index', async () => { expect(mongoose.connection.readyState).toBe(1); expect((await AppealSignature.collection.indexes()).some((index) => index.unique && index.key.reelId === 1 && index.key.voterHash === 1)).toBe(true); });
  it('increments atomically once and rejects concurrent duplicate identities', async () => {
    const uniqueHash = 'c'.repeat(64);
    const responses = await Promise.all([request(app).patch(`/api/v2/reels/${reelId}/endorse`).send({ voterHash: uniqueHash }), request(app).patch(`/api/v2/reels/${reelId}/endorse`).send({ voterHash: uniqueHash })]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await Reel.findById(reelId)).endorseCount).toBe(1);
    expect(await AppealSignature.countDocuments({ reelId, voterHash: uniqueHash })).toBe(1);
  });
  it('rolls back a signature when the reel update fails', async () => {
    const missingId = new mongoose.Types.ObjectId();
    const missingHash = 'd'.repeat(64);
    const response = await request(app).patch(`/api/v2/reels/${missingId}/endorse`).send({ voterHash: missingHash });
    expect(response.status).toBe(404);
    expect(await AppealSignature.countDocuments({ reelId: missingId, voterHash: missingHash })).toBe(0);
  });
  it('persists isolated synthetic test votes and rejects a duplicate without changing community counts', async () => {
    const oldNodeEnv = process.env.NODE_ENV;
    const oldFeatureFlag = process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS;
    process.env.NODE_ENV = 'development';
    process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS = 'true';
    try {
      const syntheticHash = 'e'.repeat(64);
      const responses = await Promise.all([
        request(app).patch(`/api/v2/reels/${reelId}/test-endorse`).send({ voterHash: syntheticHash }),
        request(app).patch(`/api/v2/reels/${reelId}/test-endorse`).send({ voterHash: syntheticHash }),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      const persisted = await request(app).get(`/api/v2/reels/${reelId}/test-endorsements`);
      expect(persisted.body).toEqual({ testEndorseCount: 1, scope: 'development-test-only' });
      expect((await Reel.findById(reelId))?.endorseCount).toBe(0);
      expect(await AppealSignature.countDocuments({ reelId, voterHash: syntheticHash })).toBe(0);
    } finally {
      if (oldNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldNodeEnv;
      if (oldFeatureFlag === undefined) delete process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS; else process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS = oldFeatureFlag;
    }
  });
});
