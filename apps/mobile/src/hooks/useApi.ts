import NetInfo from '@react-native-community/netinfo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/errors';

export interface ApiResult<T> {
  data: T | undefined;
  error: ApiError | Error | undefined;
  loading: boolean;
  /** Primera carga (sin datos todavía). */
  initial: boolean;
  reload: () => Promise<void>;
  setData: (d: T | ((prev: T | undefined) => T)) => void;
}

/** Carga con estados de carga / error / sin conexión; recarga al volver a la pantalla. */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []): ApiResult<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<ApiError | Error>();
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const d = await fnRef.current();
      if (!alive.current) return;
      setData(d);
      setError(undefined);
    } catch (e) {
      if (!alive.current) return;
      setError(e as Error);
    } finally {
      if (alive.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return { data, error, loading, initial: loading && data === undefined, reload, setData: setData as ApiResult<T>['setData'] };
}

/** true si el teléfono no tiene red. */
export function useOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(
    () =>
      NetInfo.addEventListener((s) => {
        setOffline(s.isConnected === false);
      }),
    [],
  );
  return offline;
}
