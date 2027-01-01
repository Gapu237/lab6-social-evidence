import { createHash, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { ApiError } from '../errors/api-error.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/require-auth.js';
import { Post } from '../models/post.js';
import { publishPostDelta } from '../realtime/pusher.js';
import { getMediaStorage } from '../storage/media-storage.js';
import { ALLOWED_MEDIA_TYPES, createPostSchema, detectImageType, MAX_MEDIA_BYTES, mediaSignSchema } from '../validation/media.js';

const PRESIGNED_URL_SECONDS = 3600;
const uidNamespace = (uid: string) => createHash('sha256').update(uid).digest('hex');
const configuredPublicBase = () => {
  const value = process.env.R2_PUBLIC_BASE_URL;
  if (!value) throw new ApiError(503, 'Public media URL is not configured');
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' && !(process.env.NODE_ENV === 'test' && parsed.hostname === 'localhost')) throw new ApiError(503, 'Public media URL configuration is invalid');
  return value.replace(/\/+$/, '');
};
const mediaUrlFor = (key: string, base: string) => `${base}/${key.split('/').map(encodeURIComponent).join('/')}`;
const asPostResponse = (doc: { _id: unknown; mediaUrl: string; caption: string; contentType: string; mediaSize: number; createdAt: Date }) => ({ _id: String(doc._id), mediaUrl: doc.mediaUrl, caption: doc.caption, contentType: doc.contentType, mediaSize: doc.mediaSize, createdAt: doc.createdAt.toISOString() });

export const mediaRouter = Router();
mediaRouter.post('/sign', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = mediaSignSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Unsupported image type or invalid image size');
  if (!ALLOWED_MEDIA_TYPES.includes(parsed.data.contentType) || parsed.data.size > MAX_MEDIA_BYTES) throw new ApiError(400, 'Unsupported image type or invalid image size');
  const uid = req.authUser!.uid;
  const objectKey = `uploads/${uidNamespace(uid)}/${randomUUID()}`;
  const uploadUrl = await getMediaStorage().signPut({ objectKey, contentType: parsed.data.contentType, authorUid: uidNamespace(uid), size: parsed.data.size, expiresIn: PRESIGNED_URL_SECONDS });
  return res.status(200).json({ uploadUrl, objectKey, expiresIn: PRESIGNED_URL_SECONDS, requiredHeaders: { 'Content-Type': parsed.data.contentType, 'x-amz-meta-authoruid': uidNamespace(uid), 'x-amz-meta-expectedsize': String(parsed.data.size) } });
});

export const postsRouter = Router();
postsRouter.get('/', async (_req, res) => {
  const posts = await Post.find().sort({ createdAt: -1, _id: -1 }).limit(50).lean();
  return res.json({ items: posts.map((post) => ({ _id: String(post._id), mediaUrl: post.mediaUrl, caption: post.caption, contentType: post.contentType, mediaSize: post.mediaSize, createdAt: new Date(post.createdAt).toISOString() })) });
});

postsRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Invalid post metadata');
  const uid = req.authUser!.uid;
  const expectedPrefix = `uploads/${uidNamespace(uid)}/`;
  if (!parsed.data.objectKey.startsWith(expectedPrefix)) throw new ApiError(400, 'Media object is not owned by this account');

  const storage = getMediaStorage();
  const object = await storage.readImage(parsed.data.objectKey);
  if (!object) throw new ApiError(400, 'Uploaded media was not found');
  const actualType = detectImageType(object.bytes);
  const valid = object.size > 0 && object.size <= MAX_MEDIA_BYTES
    && object.etag !== undefined
    && object.contentType !== undefined && ALLOWED_MEDIA_TYPES.includes(object.contentType as typeof ALLOWED_MEDIA_TYPES[number])
    && object.authorUid === uidNamespace(uid) && object.expectedSize === String(object.size) && actualType === object.contentType;
  if (!valid) {
    await storage.deleteObject(parsed.data.objectKey);
    throw new ApiError(400, 'Uploaded media failed ownership, size, type, or signature validation');
  }

  const publicBase = configuredPublicBase();
  const permanentKey = await storage.promoteImage(parsed.data.objectKey, object.etag!);
  let post;
  try {
    post = await Post.create({ authorUid: uid, mediaUrl: mediaUrlFor(permanentKey, publicBase), objectKey: permanentKey, contentType: object.contentType, mediaSize: object.size, caption: parsed.data.caption });
  } catch (error) {
    try {
      const alreadyReferenced = await Post.exists({ objectKey: permanentKey });
      if (!alreadyReferenced) await storage.deleteObject(permanentKey);
    } catch { /* Keep the object if database state is uncertain; orphan cleanup is safer than deleting a live post's image. */ }
    throw error;
  }
  const responsePost = asPostResponse(post);
  let realtimePublished = false;
  try { realtimePublished = await publishPostDelta(responsePost); }
  catch { /* Persistence succeeds independently; publisher health is reported separately. */ }
  return res.status(201).json({ post: responsePost, realtimePublished });
});
