import api from './api';

export const marketplacePlusService = {
  // Community Group Ordering
  createGroupOrder: (payload) => api.post('/group-orders', payload),
  getMyGroupOrders: () => api.get('/group-orders/my-groups'),
  getRestaurantGroupOrders: () => api.get('/group-orders/restaurant'),
  getGroupOrderByCode: (groupCode) => api.get(`/group-orders/code/${groupCode}`),
  joinGroupOrder: (groupCode, quantity) => api.post(`/group-orders/${groupCode}/join`, { quantity }),
  leaveGroupOrder: (id) => api.patch(`/group-orders/${id}/leave`),
  updateGroupOrderStatus: (id, payload) => api.patch(`/group-orders/${id}/status`, payload),

  // Smart Pickup Slots
  getRestaurantPickupSlots: (restaurantId) => api.get(`/pickup-slots/restaurant/${restaurantId}`),
  getMyPickupSlots: () => api.get('/pickup-slots/my-slots'),
  createPickupSlot: (payload) => api.post('/pickup-slots', payload),
  updatePickupSlot: (id, payload) => api.patch(`/pickup-slots/${id}`, payload),
  deletePickupSlot: (id) => api.delete(`/pickup-slots/${id}`),

  // Food Reservation Waitlist
  joinWaitlist: (payload) => api.post('/waitlist', payload),
  getMyWaitlist: () => api.get('/waitlist/my-waitlist'),
  claimWaitlistOffer: (id) => api.post(`/waitlist/${id}/claim`),
  leaveWaitlist: (id) => api.delete(`/waitlist/${id}`),

  // Live Donation Collection Tracking
  updateDonationTracking: (id, payload) => api.patch(`/donations/${id}/tracking`, payload),
};

export default marketplacePlusService;
