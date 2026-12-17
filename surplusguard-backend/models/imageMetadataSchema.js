import mongoose from 'mongoose';

/**
 * Shared subdocument schema for persisting uploaded image storage metadata
 * (Cloudinary publicId/dimensions or local fallback details) alongside URLs.
 */
const imageMetadataSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, default: '' },
    publicId: { type: String, trim: true, default: '' },
    storage: { type: String, enum: ['cloudinary', 'local', 'external'], default: 'local' },
    format: { type: String, trim: true, default: '' },
    bytes: { type: Number, min: 0 },
    width: { type: Number, min: 0 },
    height: { type: Number, min: 0 },
    originalName: { type: String, trim: true, default: '' },
    mimeType: { type: String, trim: true, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

export default imageMetadataSchema;
