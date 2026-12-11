import api from './api';

export const adminService = {
  getDashboard: () => api.get('/admin/dashboard'),
  getUsers: (params = {}) => api.get('/admin/users', { params }),
  updateUserStatus: (id, accountStatus) => api.patch(`/admin/users/${id}/status`, { accountStatus }),
  getRestaurants: (params = {}) => api.get('/admin/restaurants', { params }),
  getNgos: (params = {}) => api.get('/admin/ngos', { params }),
  getVerifications: (params = {}) => api.get('/admin/verifications', { params }),
  approveVerification: (id, notes) => api.patch(`/admin/verifications/${id}/approve`, { notes }),
  rejectVerification: (id, reason) => api.patch(`/admin/verifications/${id}/reject`, { reason }),
  getListings: (params = {}) => api.get('/admin/listings', { params }),
  removeListing: (id, reason) => api.patch(`/admin/listings/${id}/remove`, { reason }),
  getOrders: (params = {}) => api.get('/admin/orders', { params }),
  getDonations: (params = {}) => api.get('/admin/donations', { params }),
  getComplaints: (params = {}) => api.get('/admin/complaints', { params }),
  resolveComplaint: (id, payload) => api.patch(`/admin/complaints/${id}/resolve`, payload),
  getAnalytics: () => api.get('/admin/analytics'),
};

export default adminService;
