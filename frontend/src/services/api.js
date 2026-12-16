import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');
const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

/**
 * Resolve relative `/uploads/...` paths returned by local fallback storage
 * against the backend origin, while leaving external URLs untouched.
 */
export const resolveAssetUrl = (pathOrUrl, fallback = '') => {
  if (!pathOrUrl) return fallback;
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('data:')) {
    return pathOrUrl;
  }
  if (pathOrUrl.startsWith('/')) {
    return `${BACKEND_ORIGIN}${pathOrUrl}`;
  }
  return `${BACKEND_ORIGIN}/${pathOrUrl}`;
};

export const extractErrorMessage = (error, defaultMessage = 'Something went wrong. Please try again.') => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message === 'Network Error') {
    return 'Unable to reach SurplusGuard server. Please verify the backend is running.';
  }
  return error?.message || defaultMessage;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Uses secure HttpOnly cookies set by the backend
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
});

api.interceptors.request.use(
  (config) => {
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    if (status === 401 && unauthorizedHandler && !url.includes('/auth/me') && !url.includes('/auth/login')) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export default api;
