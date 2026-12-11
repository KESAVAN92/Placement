import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 120000,
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = window.localStorage.getItem('placemate-access-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export async function getApiHealth(signal) {
  const { data } = await api.get('/health', { signal });
  if (!data.success || !data.data) {
    throw new Error('The API returned an unexpected health response.');
  }
  return data.data;
}

export default api;
