import { Router } from 'express';
import { Types } from 'mongoose';
import { Reel } from '../models/reel.js';
import { AppealSignature } from '../models/appeal-signature.js';
import { SyntheticTestEndorsement } from '../models/synthetic-test-endorsement.js';
import { endorsementBodySchema, reelIdParamsSchema, reelListQuerySchema } from '../validation/reels.js';
import { syntheticTestEndorsementsEnabled } from '../config/features.js';

export const reelsRouter = Router();
let syntheticIndexReady: Promise<unknown> | undefined;
const ensureSyntheticTestIndex = () => {
  syntheticIndexReady ??= SyntheticTestEndorsement.init();
  return syntheticIndexReady;
};
const isSyntheticRecord = (record: { title?: string; source?: string }) =>
  record.title?.startsWith('[SYNTHETIC TEST FIXTURE]') === true
  || record.source?.startsWith('Synthetic fixture;') === true;

reelsRouter.get('/', async (req, res, next) => {
  const parsed = reelListQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid query parameters' });
  try {
    const { limit, page } = parsed.data;
    const [items, total] = await Promise.all([
      Reel.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Reel.countDocuments(),
    ]);
    return res.json({ items, page, limit, total });
  } catch (error) { return next(error); }
});

reelsRouter.get('/:id', async (req, res, next) => {
  const parsed = reelIdParamsSchema.safeParse(req.params);
  if (!parsed.success || !Types.ObjectId.isValid(parsed.data.id)) return res.status(400).json({ error: 'Invalid reel ID' });
  try {
    const reel = await Reel.findById(parsed.data.id).lean();
    if (!reel) return res.status(404).json({ error: 'Reel not found' });
    return res.json({ item: reel });
  } catch (error) { return next(error); }
});

reelsRouter.patch('/:id/endorse', async (req, res, next) => {
  const params = reelIdParamsSchema.safeParse(req.params);
  const body = endorsementBodySchema.safeParse(req.body);
  if (!params.success || !body.success) return res.status(400).json({ error: 'Invalid endorsement request' });
  const session = await Reel.startSession();
  try {
    let result: { endorseCount: number } | undefined;
    await session.withTransaction(async () => {
      await AppealSignature.create([{ reelId: params.data.id, voterHash: body.data.voterHash }], { session });
      const reel = await Reel.findByIdAndUpdate(params.data.id, { $inc: { endorseCount: 1 } }, { returnDocument: 'after', session }).select('endorseCount');
      if (!reel) throw Object.assign(new Error('Reel not found'), { code: 'REEL_NOT_FOUND' });
      result = { endorseCount: reel.endorseCount };
    });
    return res.json(result);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) return res.status(409).json({ error: 'Already endorsed' });
    if (error && typeof error === 'object' && 'code' in error && error.code === 'REEL_NOT_FOUND') return res.status(404).json({ error: 'Reel not found' });
    return next(error);
  } finally { await session.endSession(); }
});

// These opt-in development routes write only to the separate
// synthetic_test_endorsements collection. They never touch community
// AppealSignature rows or Reel.endorseCount.
reelsRouter.get('/:id/test-endorsements', async (req, res, next) => {
  if (!syntheticTestEndorsementsEnabled()) return res.status(404).json({ error: 'Not found' });
  const params = reelIdParamsSchema.safeParse(req.params);
  if (!params.success || !Types.ObjectId.isValid(params.data.id)) return res.status(400).json({ error: 'Invalid reel ID' });
  try {
    await ensureSyntheticTestIndex();
    const reel = await Reel.findById(params.data.id).select('title source').lean() as unknown as { _id: Types.ObjectId; title?: string; source?: string } | null;
    if (!reel || !isSyntheticRecord(reel)) return res.status(404).json({ error: 'Synthetic fixture not found' });
    const testEndorseCount = await SyntheticTestEndorsement.countDocuments({ reelId: reel._id });
    return res.json({ testEndorseCount, scope: 'development-test-only' });
  } catch (error) { return next(error); }
});

reelsRouter.patch('/:id/test-endorse', async (req, res, next) => {
  if (!syntheticTestEndorsementsEnabled()) return res.status(404).json({ error: 'Not found' });
  const params = reelIdParamsSchema.safeParse(req.params);
  const body = endorsementBodySchema.safeParse(req.body);
  if (!params.success || !Types.ObjectId.isValid(params.data.id) || !body.success) {
    return res.status(400).json({ error: 'Invalid test endorsement request' });
  }
  try {
    await ensureSyntheticTestIndex();
    const reel = await Reel.findById(params.data.id).select('title source').lean() as unknown as { _id: Types.ObjectId; title?: string; source?: string } | null;
    if (!reel || !isSyntheticRecord(reel)) return res.status(404).json({ error: 'Synthetic fixture not found' });
    await SyntheticTestEndorsement.create({ reelId: reel._id, voterHash: body.data.voterHash });
    const testEndorseCount = await SyntheticTestEndorsement.countDocuments({ reelId: reel._id });
    return res.status(201).json({ testEndorseCount, scope: 'development-test-only' });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return res.status(409).json({ error: 'This browser already recorded a test endorsement for this reel' });
    }
    return next(error);
  }
});
