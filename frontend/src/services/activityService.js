import api from './api';

export const activityService = {
  getTimeline: (params = {}) => api.get('/activity', { params }),
};

export default activityService;
