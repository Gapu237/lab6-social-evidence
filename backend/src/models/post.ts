import mongoose, { Schema } from 'mongoose';

const postSchema = new Schema({
  authorUid: { type: String, required: true, immutable: true, maxlength: 160 },
  mediaUrl: { type: String, required: true, immutable: true, maxlength: 2048 },
  objectKey: { type: String, required: true, immutable: true, maxlength: 512 },
  contentType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
  mediaSize: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
  caption: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
}, { timestamps: true, versionKey: false, strict: 'throw' });
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ objectKey: 1 }, { unique: true });
postSchema.index({ authorUid: 1, createdAt: -1 });

export const Post = mongoose.models.Post ?? mongoose.model('Post', postSchema);
export type PostRecord = mongoose.InferSchemaType<typeof postSchema>;
