import mongoose, { Schema } from 'mongoose';

const telemetrySchema = new Schema({
  fps: { type: Number, min: 0, max: 1000, required: true },
  verticalRecoilDeg: { type: Number, min: -360, max: 360, required: true },
  syncOffsetMs: { type: Number, min: -60000, max: 60000, required: true },
}, { _id: false });

const reelSchema = new Schema({
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  videoUrl: { type: String, required: true, trim: true, maxlength: 2048 },
  playerTag: { type: String, required: true, enum: ['Himass', 'TanVuu'] },
  tournamentStage: { type: String, required: true, trim: true, maxlength: 120 },
  telemetry: { type: telemetrySchema, required: true },
  endorseCount: { type: Number, min: 0, default: 0 },
  source: { type: String, trim: true, maxlength: 2048, default: '' },
  verification: {
    status: { type: String, enum: ['unverified', 'in_review', 'verified', 'disputed'], default: 'unverified' },
    notes: { type: String, trim: true, maxlength: 3000, default: '' },
    verifiedAt: { type: Date, default: null },
  },
}, { timestamps: true, versionKey: false });

export const Reel = mongoose.models.Reel ?? mongoose.model('Reel', reelSchema);
export type ReelDocument = mongoose.InferSchemaType<typeof reelSchema>;
