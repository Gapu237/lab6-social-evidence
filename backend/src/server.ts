import 'dotenv/config';
import mongoose from 'mongoose';
import { app } from './app.js';
import { serverEnvSchema } from './config/env.js';

const env = serverEnvSchema.parse(process.env);
process.env.FRONTEND_ORIGIN = env.FRONTEND_ORIGIN;
process.env.NODE_ENV = env.NODE_ENV;
process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS = env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS;

const server = app.listen(env.PORT, () => console.log(`API listening on http://localhost:${env.PORT}`));
if (env.MONGODB_URI) {
  mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 }).then(() => {
    void mongoose.connection.db?.command({ ping: 1 }).then(() => console.log('MongoDB connected'));
  }).catch((error: unknown) => {
    const detail = error instanceof Error ? error.name : 'UnknownError';
    console.error(`MongoDB connection failed (${detail}); credentials and URI are not logged.`);
  });
} else {
  console.warn('MONGODB_URI is not set; database-backed routes require configuration.');
}

const shutdown = async () => {
  server.close();
  await mongoose.disconnect();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
