import axios from 'axios';

function normalizeApiUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://localhost:5000/api';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withScheme.endsWith('/api') ? withScheme : `${withScheme}/api`;
}

export const API_URL = normalizeApiUrl(import.meta.env.VITE_API_URL);
export const BACKEND_ORIGIN = API_URL.replace(/\/api\/?$/, '');
export const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || BACKEND_ORIGIN).replace(/\/+$/, '');

export const api = axios.create({
  baseURL: API_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('reunite_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function resolveAssetUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function extractErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as { error?: string })?.error || err.message || fallback;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
