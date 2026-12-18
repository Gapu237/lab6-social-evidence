import { describe, expect, it } from 'vitest';
import { AppealSignature } from '../models/appeal-signature.js';
import { Reel } from '../models/reel.js';
import { reelIdParamsSchema, reelListQuerySchema } from '../validation/reels.js';

describe('model and input validation', () => {
  it('requires reel fields and restricts player tags', () => {
    expect(new Reel({ playerTag: 'Other' }).validateSync()).toBeTruthy();
    const valid = new Reel({ title: 'Fixture', description: 'Fixture description', videoUrl: 'https://example.test/video', playerTag: 'Himass', tournamentStage: 'Synthetic fixture', telemetry: { fps: 60, verticalRecoilDeg: 0, syncOffsetMs: 0 } });
    expect(valid.validateSync()).toBeUndefined();
  });
  it('enforces unique signature compound index', () => {
    const compound = AppealSignature.schema.indexes().find(([keys]) => Object.keys(keys).sort().join(',') === 'reelId,voterHash');
    expect(compound?.[0]).toEqual({ reelId: 1, voterHash: 1 });
    expect(compound?.[1].unique).toBe(true);
  });
  it('validates pagination and IDs', () => {
    expect(reelListQuerySchema.safeParse({ limit: '200' }).success).toBe(false);
    expect(reelIdParamsSchema.safeParse({ id: 'bad' }).success).toBe(false);
  });
});
