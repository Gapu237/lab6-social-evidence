import 'dotenv/config';
import mongoose from 'mongoose';
import { z } from 'zod';
import { classifyMongoError } from './mongo-error-classification.js';

const result = z.string().min(1).safeParse(process.env.MONGODB_URI);
if (!result.success) {
  console.error('category=configuration code=MONGODB_URI_MISSING');
  process.exitCode = 1;
} else {
  let uri: URL;
  try {
    uri = new URL(result.data);
    if (!['mongodb:', 'mongodb+srv:'].includes(uri.protocol) || !uri.hostname || !uri.username || !uri.password || !uri.pathname.slice(1)) throw new Error('shape');
    decodeURIComponent(uri.username);
    decodeURIComponent(uri.password);
    if (/<[^>]+>/.test(result.data)) throw new Error('placeholder');
    const authSource = uri.searchParams.get('authSource') ?? 'admin (driver default)';
    console.log(`category=uri-structure code=valid authSource=${authSource === 'admin' || authSource === 'admin (driver default)' ? authSource.replaceAll(' ', '_').replace(/[()]/g, '') : 'custom'}`);
  } catch {
    console.error('category=configuration code=URI_STRUCTURE_OR_ENCODING');
    process.exitCode = 1;
    process.exit();
  }

  try {
    await mongoose.connect(result.data, { serverSelectionTimeoutMS: 8000 });
    await mongoose.connection.db?.command({ ping: 1 });
    console.log('category=connected code=0');
  } catch (error) {
    const { category, code } = classifyMongoError(error);
    console.error(`category=${category} code=${code}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
