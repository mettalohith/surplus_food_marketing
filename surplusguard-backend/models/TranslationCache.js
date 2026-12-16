import mongoose from 'mongoose';

const translationCacheSchema = new mongoose.Schema(
  {
    sourceHash: {
      type: String,
      required: true,
    },
    sourceText: {
      type: String,
      required: true,
    },
    targetLanguage: {
      type: String,
      enum: ['en', 'te', 'hi'],
      required: true,
    },
    translatedText: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

translationCacheSchema.index({ sourceHash: 1, targetLanguage: 1 }, { unique: true });

const TranslationCache = mongoose.model('TranslationCache', translationCacheSchema);
export default TranslationCache;
