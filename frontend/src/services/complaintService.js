import api from './api';

export const complaintService = {
  create: (formData) => api.post('/complaints', formData),
  getMyComplaints: () => api.get('/complaints/my-complaints'),
  getById: (id) => api.get(`/complaints/${id}`),
};

export default complaintService;
