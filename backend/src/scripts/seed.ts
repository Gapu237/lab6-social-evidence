import 'dotenv/config';
import mongoose from 'mongoose';
import { Reel } from '../models/reel.js';
import { z } from 'zod';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { classifyMongoError } from './mongo-error-classification.js';

const env = z.object({ NODE_ENV: z.literal('development'), MONGODB_URI: z.string().min(1) }).safeParse(process.env);
if (!env.success) throw new Error('Synthetic fixtures require NODE_ENV=development and MONGODB_URI.');

const fixtures = [
    { title: '[SYNTHETIC TEST FIXTURE] Sample A', description: 'Synthetic development fixture. Not real esports evidence.', videoUrl: '/videos/himass-synthetic-60fps.mp4', playerTag: 'Himass', tournamentStage: 'Synthetic test stage', telemetry: { fps: 60, verticalRecoilDeg: 0, syncOffsetMs: 0 }, source: 'Synthetic fixture; no source evidence', verification: { status: 'unverified', notes: 'Synthetic fixture only.' } },
    { title: '[SYNTHETIC TEST FIXTURE] Sample B', description: 'Synthetic development fixture. Not real esports evidence.', videoUrl: '/videos/tanvuu-synthetic-60fps.mp4', playerTag: 'TanVuu', tournamentStage: 'Synthetic test stage', telemetry: { fps: 60, verticalRecoilDeg: 0, syncOffsetMs: 0 }, source: 'Synthetic fixture; no source evidence', verification: { status: 'unverified', notes: 'Synthetic fixture only.' } },
    { title: '[SYNTHETIC TEST FIXTURE] Sample C', description: 'Synthetic development fixture. Not real esports evidence.', videoUrl: '/videos/stage-synthetic-60fps.mp4', playerTag: 'Himass', tournamentStage: 'Synthetic test stage two', telemetry: { fps: 60, verticalRecoilDeg: 0, syncOffsetMs: 0 }, source: 'Synthetic fixture; no source evidence', verification: { status: 'unverified', notes: 'Synthetic fixture only.' } },
  ];
const publicDir = fileURLToPath(new URL('../../../frontend/public', import.meta.url));
for (const fixture of fixtures) {
  const videoPath = resolve(publicDir, fixture.videoUrl.slice(1));
  if (!existsSync(videoPath) || statSync(videoPath).size === 0) {
    throw new Error(`Synthetic video is missing or empty: ${fixture.videoUrl}; no database writes were attempted.`);
  }
}

try {
  console.log('Connecting to the configured development database...');
  await mongoose.connect(env.data.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  for (const fixture of fixtures) {
    const { videoUrl, ...insertOnlyFields } = fixture;
    await Reel.updateOne(
      { title: fixture.title, source: fixture.source },
      { $set: { videoUrl }, $setOnInsert: insertOnlyFields },
      { upsert: true, runValidators: true },
    );
  }
  console.log('Synthetic fixture video URLs are current; only records matching exact synthetic title/source were updated. IDs and endorsement counts are preserved.');
} catch (error) {
  const { category, code } = classifyMongoError(error);
  console.error(`Seed failed category=${category} code=${code}; raw database errors and credentials are suppressed.`);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
