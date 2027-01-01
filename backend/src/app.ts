import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { reelsRouter } from './routes/reels.js';
import { syntheticTestEndorsementsEnabled } from './config/features.js';
import { mediaRouter, postsRouter } from './routes/media.js';
import { ApiError } from './errors/api-error.js';
import { serverEnvSchema } from './config/env.js';

export const app = express();
const env = serverEnvSchema.pick({ FRONTEND_ORIGIN: true, PUSHER_CHANNEL: true, PUSHER_PUBLIC_KEY: true, PUSHER_PUBLIC_CLUSTER: true, PUSHER_KEY: true, PUSHER_CLUSTER: true, PUSHER_APP_ID: true, PUSHER_SECRET: true }).parse(process.env);
const storageConfigured = () => ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_PUBLIC_BASE_URL'].every((key) => Boolean(process.env[key]));
const pusherConfigured = Boolean(env.PUSHER_APP_ID && env.PUSHER_KEY && env.PUSHER_SECRET && env.PUSHER_CLUSTER);
app.use(cors({ origin: env.FRONTEND_ORIGIN, allowedHeaders: ['Content-Type', 'Authorization'] }));
app.use(express.json({ limit: '32kb', strict: true }));
app.get('/api/health', (_req, res) => res.json({
  status: 'ok',
  service: 'himass-telemetry-api',
  runtime: { demoProtocol: 1 },
  database: {
    connected: mongoose.connection.readyState === 1,
    state: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] ?? 'unknown',
  },
  features: { syntheticTestEndorsements: syntheticTestEndorsementsEnabled(), socialPosts: mongoose.connection.readyState === 1, directMediaUploads: storageConfigured(), realtimePosts: pusherConfigured },
  realtime: { key: env.PUSHER_PUBLIC_KEY ?? env.PUSHER_KEY ?? null, cluster: env.PUSHER_PUBLIC_CLUSTER ?? env.PUSHER_CLUSTER ?? null, channel: env.PUSHER_CHANNEL },
}));
app.use('/api/v2/reels', reelsRouter);
app.use('/api/v2/media', mediaRouter);
app.use('/api/v2/posts', postsRouter);
app.use((_req, _res, next) => next(new ApiError(404, 'Route not found')));
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
  if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large') return res.status(400).json({ error: 'Request body is too large' });
  const detail = error as { name?: string; code?: string | number };
  console.error('Request failed:', JSON.stringify({ name: detail?.name ?? 'UnknownError', code: detail?.code ?? 'none' }));
  return res.status(500).json({ error: 'Internal server error' });
});
