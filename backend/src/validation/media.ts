import { z } from 'zod';

export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
export const ALLOWED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const mediaSignSchema = z.object({
  contentType: z.enum(ALLOWED_MEDIA_TYPES),
  size: z.number().int().positive().max(MAX_MEDIA_BYTES),
}).strict();
export const createPostSchema = z.object({
  objectKey: z.string().min(20).max(512).regex(/^uploads\/[a-f0-9]{64}\/[0-9a-f-]{36}$/i),
  caption: z.string().trim().min(1).max(1000),
}).strict();

export const detectImageType = (bytes: Uint8Array): typeof ALLOWED_MEDIA_TYPES[number] | null => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return null;
};
