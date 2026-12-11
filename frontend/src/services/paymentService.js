import api from './api';

export const paymentService = {
  createOrder: (orderId, paymentMethod = 'razorpay') =>
    api.post('/payments/create-order', { orderId, paymentMethod }),
  verify: (payload) => api.post('/payments/verify', payload),
  getByOrder: (orderId) => api.get(`/payments/${orderId}`),
};

export default paymentService;
