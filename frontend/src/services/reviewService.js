import api from './api';

export const reviewService = {
  create: (payload) => api.post('/reviews', payload),
  getByRestaurant: (restaurantId, params = {}) =>
    api.get(`/restaurants/${restaurantId}/reviews`, { params }),
  remove: (id) => api.delete(`/reviews/${id}`),
};

export default reviewService;
