import api from './api';

export const aiService = {
  getStatus: () => api.get('/ai/status'),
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

  // Admin Knowledge Base RAG endpoints
  getKnowledgeBase: (params = {}) => api.get('/admin/knowledge-base', { params }),
  uploadKnowledgeDoc: (formData) => api.post('/admin/knowledge-base/upload', formData),
  deleteKnowledgeDoc: (id) => api.delete(`/admin/knowledge-base/${id}`),
};

export default aiService;
