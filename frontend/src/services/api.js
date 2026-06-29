import axios from 'axios';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, Promise.reject);

// Handle auth errors globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

// ─── API METHODS ─────────────────────────────────────────────────────────────

export const busAPI = {
  getAll: (params) => api.get('/buses', { params }),
  getById: (id) => api.get(`/buses/${id}`),
  create: (data) => api.post('/buses', data),
  update: (id, data) => api.put(`/buses/${id}`, data),
  delete: (id) => api.delete(`/buses/${id}`),
};

export const routeAPI = {
  getAll: (params) => api.get('/routes', { params }),
  getById: (id) => api.get(`/routes/${id}`),
  create: (data) => api.post('/routes', data),
  update: (id, data) => api.put(`/routes/${id}`, data),
  delete: (id) => api.delete(`/routes/${id}`),
  getNearbyStops: (lat, lon, radius) => api.get('/routes/stops/nearby', { params: { lat, lon, radius } }),
};

export const gpsAPI = {
  getAllBuses: () => api.get('/gps/buses'),
  getBus: (busId) => api.get(`/gps/bus/${busId}`),
  getNearby: (lat, lon, radius) => api.get('/gps/nearby', { params: { lat, lon, radius } }),
  updateLocation: (data) => api.post('/gps/update', data),
};

export const etaAPI = {
  predict: (busId, stopId) => api.get(`/eta/${busId}/${stopId}`),
  batchPredict: (busId, stopIds) => api.post('/eta/batch', { busId, stopIds }),
};

export const adminAPI = {
  getDashboard: () => api.get('/admin/dashboard'),
  getBottlenecks: (hours) => api.get('/admin/analytics/bottlenecks', { params: { hours } }),
  getRoutePerformance: () => api.get('/admin/analytics/route-performance'),
  getUsers: (params) => api.get('/admin/users', { params }),
  createUser: (data) => api.post('/admin/users', data),
};

export const notificationAPI = {
  subscribe: (subscription) => api.post('/notifications/subscribe', { subscription }),
  unsubscribe: () => api.delete('/notifications/unsubscribe'),
  setGeofence: (data) => api.post('/notifications/geofence', data),
  removeGeofence: (busId) => api.delete(`/notifications/geofence/${busId}`),
};
