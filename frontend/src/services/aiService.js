import api from './api';

export const aiService = {
  getStatus: () => api.get('/ai/status'),
  testAuth: () => api.get('/ai/test-auth'),
  chat: (payload) => api.post('/ai/chat', payload),
  askFoodSafetyAdvisor: (payload) => api.post('/ai/food-safety-advisor', payload),
  getConversations: () => api.get('/ai/conversations'),
  getConversationMessages: (id) => api.get(`/ai/conversations/${id}`),
  analyzeFoodImage: (formData) => api.post('/ai/food-image-analysis', formData),
  parseVoiceListing: (payloadOrFormData) => api.post('/ai/voice-listing', payloadOrFormData),
  translate: (payload) => api.post('/ai/translate', payload),
  getRecommendations: (params = {}) => api.get('/ai/recommendations', { params }),
  getPreferences: () => api.get('/ai/preferences'),
  updatePreferences: (payload) => api.put('/ai/preferences', payload),

  // Admin Knowledge Base & RAG Evaluation endpoints
  getKnowledgeBase: (params = {}) => api.get('/admin/knowledge-base', { params }),
  uploadKnowledgeDoc: (formData) => api.post('/admin/knowledge-base/upload', formData, { timeout: 120000 }),
  seedDefaultKnowledgeBase: () => api.post('/admin/knowledge-base/seed-defaults', {}, { timeout: 120000 }),
  evaluateRag: (payload = {}) => api.post('/admin/knowledge-base/evaluate', payload, { timeout: 120000 }),
  getLatestRagEvaluation: () => api.get('/admin/knowledge-base/evaluations/latest'),
  deleteKnowledgeDoc: (id) => api.delete(`/admin/knowledge-base/${id}`),
  getSafetySources: () => api.get('/ai/safety/sources'),
};

export default aiService;
