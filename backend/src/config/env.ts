import { z } from 'zod';

const optionalText = () => z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional());
const optionalUrl = () => z.preprocess((value) => value === '' ? undefined : value, z.string().url().optional());
const optionalEmail = () => z.preprocess((value) => value === '' ? undefined : value, z.string().email().optional());

export const serverEnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  ENABLE_SYNTHETIC_TEST_ENDORSEMENTS: z.enum(['true', 'false']).default('false'),
  MONGODB_URI: optionalText(),
  FIREBASE_PROJECT_ID: optionalText(),
  FIREBASE_CLIENT_EMAIL: optionalEmail(),
  FIREBASE_PRIVATE_KEY: optionalText(),
  R2_ACCOUNT_ID: optionalText(),
  R2_ACCESS_KEY_ID: optionalText(),
  R2_SECRET_ACCESS_KEY: optionalText(),
  R2_BUCKET_NAME: optionalText(),
  R2_PUBLIC_BASE_URL: optionalUrl(),
  PUSHER_APP_ID: optionalText(),
  PUSHER_KEY: optionalText(),
  PUSHER_SECRET: optionalText(),
  PUSHER_CLUSTER: optionalText(),
  PUSHER_CHANNEL: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).default('social-evidence')),
  PUSHER_PUBLIC_KEY: optionalText(),
  PUSHER_PUBLIC_CLUSTER: optionalText(),
});
