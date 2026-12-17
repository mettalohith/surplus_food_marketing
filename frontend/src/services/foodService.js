import api from './api';

export const foodService = {
  getPublicImpact: () => api.get('/food/public-impact'),
  getAll: (params = {}) => api.get('/food', { params }),
  getNearby: (params = {}) => api.get('/food/nearby', { params }),
  getDiscounted: (params = {}) => api.get('/food/discounted', { params }),
  getDonations: (params = {}) => api.get('/food/donations', { params }),
  getById: (id) => api.get(`/food/${id}`),
  getMyListings: () => api.get('/food/my-listings'),
  create: (formData) => api.post('/food', formData),
  update: (id, formData) => api.put(`/food/${id}`, formData),
  togglePause: (id) => api.patch(`/food/${id}/pause`),
  remove: (id, reason) => api.delete(`/food/${id}`, { data: { reason } }),
};

export default foodService;
