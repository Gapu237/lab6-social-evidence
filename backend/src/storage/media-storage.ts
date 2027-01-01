import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ApiError } from '../errors/api-error.js';

export type StoredImage = { size: number; contentType: string | undefined; authorUid: string | undefined; expectedSize: string | undefined; etag: string | undefined; bytes: Uint8Array };
export interface MediaStorage {
  signPut(input: { objectKey: string; contentType: string; authorUid: string; size: number; expiresIn: number }): Promise<string>;
  readImage(objectKey: string): Promise<StoredImage | null>;
  deleteObject(objectKey: string): Promise<void>;
  promoteImage(objectKey: string, etag: string): Promise<string>;
}

export class R2MediaStorage implements MediaStorage {
  private readonly bucket = process.env.R2_BUCKET_NAME ?? '';
  private readonly client = new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '', secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '' },
  });

  async signPut({ objectKey, contentType, authorUid, size, expiresIn }: { objectKey: string; contentType: string; authorUid: string; size: number; expiresIn: number }) {
    const command = new PutObjectCommand({ Bucket: this.bucket, Key: objectKey, ContentType: contentType, Metadata: { authoruid: authorUid, expectedsize: String(size) } });
    return getSignedUrl(this.client, command, { expiresIn, signableHeaders: new Set(['content-type']), unhoistableHeaders: new Set(['x-amz-meta-authoruid', 'x-amz-meta-expectedsize']) });
  }

  async readImage(objectKey: string): Promise<StoredImage | null> {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: objectKey }));
      if (!head.ContentLength || head.ContentLength < 1) return null;
      if (!head.ETag) throw new ApiError(502, 'Media storage did not return an object version');
      if (head.ContentLength > 5 * 1024 * 1024) return { size: head.ContentLength, contentType: head.ContentType, authorUid: head.Metadata?.authoruid, expectedSize: head.Metadata?.expectedsize, etag: head.ETag, bytes: new Uint8Array() };
      const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: objectKey, Range: 'bytes=0-31', IfMatch: head.ETag }));
      const bytes = response.Body ? await response.Body.transformToByteArray() : new Uint8Array();
      return { size: head.ContentLength, contentType: head.ContentType, authorUid: head.Metadata?.authoruid, expectedSize: head.Metadata?.expectedsize, etag: head.ETag, bytes };
    } catch (error) {
      const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
      if (name === 'NotFound' || name === 'NoSuchKey' || name === 'NoSuchBucket') return null;
      throw new ApiError(502, 'Media storage verification failed');
    }
  }

  async deleteObject(objectKey: string) {
    try { await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey })); }
    catch { /* Rejecting the post remains the security boundary; cleanup may be retried by bucket lifecycle policy. */ }
  }

  async promoteImage(objectKey: string, etag: string) {
    const permanentKey = objectKey.replace(/^uploads\//, 'media/');
    if (permanentKey === objectKey) throw new ApiError(400, 'Invalid pending media key');
    const copySource = encodeURIComponent(`${this.bucket}/${objectKey}`).replace(/%2F/gi, '/');
    await this.client.send(new CopyObjectCommand({ Bucket: this.bucket, Key: permanentKey, CopySource: copySource, CopySourceIfMatch: etag, MetadataDirective: 'COPY' }));
    await this.deleteObject(objectKey);
    return permanentKey;
  }
}

let testStorage: MediaStorage | null = null;
export const setTestMediaStorage = (storage: MediaStorage | null) => {
  if (process.env.NODE_ENV !== 'test') throw new Error('Test storage is restricted to NODE_ENV=test');
  testStorage = storage;
};
export const getMediaStorage = (): MediaStorage => {
  if (process.env.NODE_ENV === 'test' && testStorage) return testStorage;
  const configured = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'].every((key) => Boolean(process.env[key]));
  if (!configured) throw new ApiError(503, 'Object storage is not configured');
  return r2MediaStorage ??= new R2MediaStorage();
};
let r2MediaStorage: R2MediaStorage | null = null;
