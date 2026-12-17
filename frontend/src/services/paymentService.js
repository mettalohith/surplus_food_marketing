import api from './api';

export const paymentService = {
  confirmPickupPayment: (orderId, payload = {}) =>
    api.patch(`/payments/${orderId}/confirm-pickup`, payload),
  getByOrder: (orderId) => api.get(`/payments/${orderId}`),
  getMyPayments: () => api.get('/payments/my-payments'),
};

export default paymentService;
