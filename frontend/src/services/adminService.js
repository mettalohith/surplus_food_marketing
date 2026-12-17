import api from './api';

export const adminService = {
  getDashboard: () => api.get('/admin/dashboard'),
  getUsers: (params = {}) => api.get('/admin/users', { params }),
  updateUserStatus: (id, accountStatus) => api.patch(`/admin/users/${id}/status`, { accountStatus }),
  getRestaurants: (params = {}) => api.get('/admin/restaurants', { params }),
  updateRestaurantStatus: (id, payload) => api.patch(`/admin/restaurants/${id}/status`, payload),
  getNgos: (params = {}) => api.get('/admin/ngos', { params }),
  updateNgoVerification: (id, payload) => api.patch(`/admin/ngos/${id}/verification`, payload),
  getVerifications: (params = {}) => api.get('/admin/verifications', { params }),
  approveVerification: (id, notes) => api.patch(`/admin/verifications/${id}/approve`, { notes }),
  rejectVerification: (id, reason) => api.patch(`/admin/verifications/${id}/reject`, { reason }),
  getListings: (params = {}) => api.get('/admin/listings', { params }),
  suspendListing: (id, payload) => api.patch(`/admin/listings/${id}/suspend`, payload),
  removeListing: (id, reason) => api.patch(`/admin/listings/${id}/remove`, { reason }),
  getOrders: (params = {}) => api.get('/admin/orders', { params }),
  getDonations: (params = {}) => api.get('/admin/donations', { params }),
  getComplaints: (params = {}) => api.get('/admin/complaints', { params }),
  resolveComplaint: (id, payload) => api.patch(`/admin/complaints/${id}/resolve`, payload),
  getAnalytics: () => api.get('/admin/analytics'),
  getActivityLogs: () => api.get('/admin/activity-logs'),
  getDemoStatus: () => api.get('/admin/demo-status'),
  seedDemoData: (refresh = false) => api.post('/admin/demo/seed', { refresh }),
  cleanDemoData: () => api.post('/admin/demo/clean'),
};

export default adminService;
