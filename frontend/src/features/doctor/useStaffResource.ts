import { useCallback, useEffect, useRef, useState } from 'react';
import { StaffApiError } from '../../shared/api/client';

/** Keep staff data current while visible, including when consent is withdrawn in another tab. */
export function useStaffResource<T>(read: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<StaffApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const pending = useRef<AbortController | null>(null);

  const refresh = useCallback(async (replace = false) => {
    if (pending.current && !replace) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    try {
      const result = await read(controller.signal);
      if (controller.signal.aborted) return;
      setData(result);
      setError(null);
      setUpdatedAt(new Date());
    } catch (cause) {
      if (controller.signal.aborted) return;
      const problem = cause instanceof StaffApiError ? cause : new StaffApiError('The service returned an unreadable response. Try refreshing.', 0);
      setError(problem);
      if ([401, 403, 404].includes(problem.status)) setData(null);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        pending.current = null;
      }
    }
  }, [read]);

  useEffect(() => {
    setData(null);
    setError(null);
    const poll = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    poll();
    const timer = window.setInterval(poll, 3000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
      pending.current?.abort();
      pending.current = null;
    };
  }, [refresh]);

  return { data, error, loading, updatedAt, refresh };
}
