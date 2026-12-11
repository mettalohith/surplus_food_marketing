import api from './api';

export const donationService = {
  requestDonation: (payload) => api.post('/donations/request', payload),
  getMyRequests: (params = {}) => api.get('/donations/my-requests', { params }),
  getRestaurantRequests: (params = {}) => api.get('/donations/restaurant-requests', { params }),
  getById: (id) => api.get(`/donations/${id}`),
  accept: (id) => api.patch(`/donations/${id}/accept`),
  reject: (id, reason) => api.patch(`/donations/${id}/reject`, { reason }),
  markReady: (id) => api.patch(`/donations/${id}/ready`),
  verifyPickup: (id, pickupCode) => api.patch(`/donations/${id}/verify-pickup`, { pickupCode }),
  cancel: (id, reason) => api.patch(`/donations/${id}/cancel`, { reason }),
};

export default donationService;
