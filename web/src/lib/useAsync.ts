// Хук загрузки данных: loading/error/data + отмена при размонтировании.

import { useCallback, useEffect, useState } from 'react';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    loading: true,
    error: null,
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(fn, deps);

  useEffect(() => {
    let cancelled = false;
    setState({ data: null, loading: true, error: null });
    reload()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Не удалось загрузить данные';
        setState({ data: null, loading: false, error: message });
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  return state;
}
