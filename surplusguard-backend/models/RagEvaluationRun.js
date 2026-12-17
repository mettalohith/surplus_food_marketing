import mongoose from 'mongoose';

const evaluationCaseResultSchema = new mongoose.Schema(
  {
    caseId: { type: String, required: true },
    topic: { type: String, required: true },
    question: { type: String, required: true },
    expectRefusalOrUncertainty: { type: Boolean, default: false },
    retrievedCount: { type: Number, default: 0 },
    relevantRetrievedCount: { type: Number, default: 0 },
    precisionAtK: { type: Number, default: 0 },
    recallAtK: { type: Number, default: 0 },
    reciprocalRank: { type: Number, default: 0 },
    contextRelevance: { type: Number, default: 0 },
    retrievalLatencyMs: { type: Number, default: 0 },
    llmEvaluated: { type: Boolean, default: false },
    generationLatencyMs: { type: Number, default: 0 },
    groundedInKnowledgeBase: { type: Boolean, default: false },
    citationAccurate: { type: Boolean, default: false },
    passed: { type: Boolean, default: false },
    failureReason: { type: String, default: '' },
    retrievedSources: { type: [String], default: [] },
    answerPreview: { type: String, default: '' },
  },
  { _id: false }
);

const ragEvaluationRunSchema = new mongoose.Schema(
  {
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    topK: { type: Number, default: 5 },
    minScore: { type: Number, default: 0.25 },
    totalIndexedDocuments: { type: Number, default: 0 },
    totalIndexedChunks: { type: Number, default: 0 },
    embeddingModel: { type: String, default: '' },
    llmProvider: { type: String, default: '' },
    llmModel: { type: String, default: '' },
    vectorBackend: { type: String, default: 'cosine_vectors' },
    evaluateLLM: { type: Boolean, default: false },
    metrics: {
      totalCases: { type: Number, default: 0 },
      inScopeCases: { type: Number, default: 0 },
      adversarialCases: { type: Number, default: 0 },
      retrievalHitRate: { type: Number, default: 0 },
      precisionAtK: { type: Number, default: 0 },
      recallAtK: { type: Number, default: 0 },
      mrr: { type: Number, default: 0 },
      avgContextRelevance: { type: Number, default: 0 },
      avgRetrievalLatencyMs: { type: Number, default: 0 },
      llmCasesEvaluated: { type: Number, default: 0 },
      groundedAnswerRate: { type: Number, default: 0 },
      citationAccuracy: { type: Number, default: 0 },
      adversarialPassRate: { type: Number, default: 0 },
      avgGenerationLatencyMs: { type: Number, default: 0 },
      failedCount: { type: Number, default: 0 },
    },
    caseResults: {
      type: [evaluationCaseResultSchema],
      default: [],
    },
  },
  { timestamps: true }
);

const RagEvaluationRun = mongoose.model('RagEvaluationRun', ragEvaluationRunSchema);
export default RagEvaluationRun;
