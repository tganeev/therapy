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
    const fail = (err: unknown) => {
      if (cancelled) return;
      const message =
        err instanceof Error ? err.message : 'Не удалось загрузить данные';
      setState({ data: null, loading: false, error: message });
    };
    try {
      // fn может бросить синхронно до создания промиса (например, не-async
      // стрелка над синхронно бросающим клиентом) — это ошибка загрузки,
      // а не повод ронять страницу в ErrorBoundary.
      reload()
        .then((data) => {
          if (!cancelled) setState({ data, loading: false, error: null });
        })
        .catch(fail);
    } catch (err) {
      fail(err);
    }
    return () => {
      cancelled = true;
    };
  }, [reload]);

  return state;
}
