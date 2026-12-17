import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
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
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('data:') || pathOrUrl.startsWith('/demo-food/')) {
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
    const code = error?.response?.data?.code || '';
    const url = error?.config?.url || '';
    const isAiProviderError = String(code).startsWith('AI_PROVIDER_');
    const isAuthEndpoint = url.includes('/auth/me') || url.includes('/auth/login');
    const isGenuineAppAuthFailure =
      status === 401 &&
      !isAiProviderError &&
      (!code || code === 'AUTH_TOKEN_INVALID');

    if (isGenuineAppAuthFailure && unauthorizedHandler && !isAuthEndpoint) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export default api;
