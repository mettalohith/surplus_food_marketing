import api from './api';

export const orderService = {
  create: (payload) => api.post('/orders', payload),
  getMyOrders: (params = {}) => api.get('/orders/my-orders', { params }),
  getRestaurantOrders: (params = {}) => api.get('/orders/restaurant-orders', { params }),
  getById: (id) => api.get(`/orders/${id}`),
  getPickupPass: (id) => api.get(`/orders/${id}/pickup-pass`),
  accept: (id) => api.patch(`/orders/${id}/accept`),
  reject: (id, reason) => api.patch(`/orders/${id}/reject`, { reason }),
  markReady: (id) => api.patch(`/orders/${id}/ready`),
  verifyPickup: (id, pickupCode) => api.patch(`/orders/${id}/verify-pickup`, { pickupCode }),
  confirmPayment: (id, payload = {}) => api.patch(`/orders/${id}/confirm-payment`, payload),
  cancel: (id, reason) => api.patch(`/orders/${id}/cancel`, { reason }),
};

export default orderService;
