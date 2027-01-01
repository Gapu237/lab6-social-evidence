import mongoose, { Schema } from 'mongoose';

const appealSignatureSchema = new Schema({
  reelId: { type: Schema.Types.ObjectId, ref: 'Reel', required: true },
  voterHash: { type: String, required: true, trim: true, minlength: 32, maxlength: 128 },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });
appealSignatureSchema.index({ reelId: 1, voterHash: 1 }, { unique: true });

export const AppealSignature = mongoose.models.AppealSignature ?? mongoose.model('AppealSignature', appealSignatureSchema);
