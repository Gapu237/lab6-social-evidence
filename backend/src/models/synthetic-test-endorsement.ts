import mongoose, { Schema } from 'mongoose';

const syntheticTestEndorsementSchema = new Schema({
  reelId: { type: Schema.Types.ObjectId, ref: 'Reel', required: true },
  voterHash: { type: String, required: true, trim: true, match: /^[a-f\d]{64}$/i },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false, collection: 'synthetic_test_endorsements' });

syntheticTestEndorsementSchema.index({ reelId: 1, voterHash: 1 }, { unique: true });

export const SyntheticTestEndorsement = mongoose.models.SyntheticTestEndorsement
  ?? mongoose.model('SyntheticTestEndorsement', syntheticTestEndorsementSchema);
