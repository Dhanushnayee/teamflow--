import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchHealthStatus } from '../services/api.js';

const INITIAL_STATE = {
  state: 'idle',
  ok: false,
  statusCode: null,
  status: '',
  message: '',
  raw: null,
  latencyMs: null,
  checkedAt: null,
  errorMessage: '',
};

export function useHealthCheck() {
  const [result, setResult] = useState(INITIAL_STATE);
  const controllerRef = useRef(null);

  const runCheck = useCallback(async () => {
    if (controllerRef.current) {
      controllerRef.current.abort();
    }

    const controller = new AbortController();
    controllerRef.current = controller;

    setResult((prev) => ({
      ...prev,
      state: 'loading',
      errorMessage: '',
    }));

    try {
      const data = await fetchHealthStatus(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setResult({
        state: data.ok ? 'success' : 'error',
        ok: data.ok,
        statusCode: data.statusCode,
        status: data.status,
        message: data.message,
        raw: data.raw,
        latencyMs: data.latencyMs,
        checkedAt: data.checkedAt,
        errorMessage: data.ok ? '' : data.message,
      });
    } catch (error) {
      if (controller.signal.aborted || error?.code === 'ERR_CANCELED') {
        return;
      }

      const fallbackMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Unable to reach the TeamFlow API endpoint.';

      setResult({
        state: 'error',
        ok: false,
        statusCode: error?.response?.status ?? null,
        status: 'error',
        message: '',
        raw: error?.response?.data ?? null,
        latencyMs: null,
        checkedAt: new Date(),
        errorMessage: fallbackMessage,
      });
    }
  }, []);

  useEffect(() => {
    runCheck();
    return () => {
      if (controllerRef.current) {
        controllerRef.current.abort();
      }
    };
  }, [runCheck]);

  return {
    ...result,
    runCheck,
  };
}
