import api from './api';

export const restaurantService = {
  getAll: (params = {}) => api.get('/restaurants', { params }),
  getById: (id) => api.get(`/restaurants/${id}`),
  getDashboard: () => api.get('/restaurants/dashboard'),
  updateProfile: (payload) => api.put('/restaurants/profile', payload),
  getMyListings: (params = {}) => api.get('/restaurants/my-listings', { params }),
};

export default restaurantService;
