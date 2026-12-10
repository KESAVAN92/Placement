import { useCallback, useEffect, useState } from 'react';
import { getApiHealth } from '../services/api.js';

export function useApiHealth() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const result = await getApiHealth(signal);
      setHealth(result);
    } catch (requestError) {
      if (requestError.code === 'ERR_CANCELED') return;
      setHealth(null);
      setError(requestError.response?.data?.error?.message ?? 'The API did not respond. Check that the backend is running.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    const interval = window.setInterval(() => refresh(), 15000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [refresh]);

  return { health, error, loading, refresh: () => refresh() };
}
