import mongoose from 'mongoose';

const knowledgeDocumentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Document title is required'],
      trim: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    sourceUrl: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      enum: [
        'fssai_guidelines',
        'food_hygiene',
        'storage_temperature',
        'allergens_labeling',
        'donation_guidelines',
        'platform_guide',
        'restaurant_guide',
        'ngo_guide',
        'customer_guide',
        'policy_faq',
        'demo_test',
      ],
      default: 'platform_guide',
      index: true,
    },
    isOfficialGuidance: {
      type: Boolean,
      default: false,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
    contentHash: {
      type: String,
      trim: true,
      index: true,
    },
    embeddingModel: {
      type: String,
      trim: true,
      default: '',
    },
    embeddingDimension: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['processing', 'indexed', 'failed'],
      default: 'processing',
    },
    errorMessage: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

const KnowledgeDocument = mongoose.model('KnowledgeDocument', knowledgeDocumentSchema);
export default KnowledgeDocument;
