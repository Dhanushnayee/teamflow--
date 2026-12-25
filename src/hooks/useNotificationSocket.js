import { useEffect, useRef } from 'react';
import { buildNotificationWsUrl } from '../utils/notificationHelpers.js';

/**
 * Single resilient WebSocket subscription for /ws/notifications/ with
 * exponential backoff reconnection, ping keepalive, and clean unmount teardown.
 */
export function useNotificationSocket({ actorId = 1, enabled = true, onEvent }) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled || !actorId) return undefined;

    let socket = null;
    let pingTimer = null;
    let reconnectTimer = null;
    let attempts = 0;
    let disposed = false;

    const cleanupTimers = () => {
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      try {
        socket = new WebSocket(buildNotificationWsUrl(actorId));
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        attempts = 0;
        pingTimer = setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30000);
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload && payload.type !== 'pong' && onEventRef.current) {
            onEventRef.current(payload);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      socket.onclose = () => {
        cleanupTimers();
        if (!disposed) {
          scheduleReconnect();
        }
      };

      socket.onerror = () => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.close();
        }
      };
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      attempts += 1;
      const delay = Math.min(15000, 1000 * 2 ** Math.min(attempts, 4));
      reconnectTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      disposed = true;
      cleanupTimers();
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onclose = null;
        socket.onerror = null;
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close();
        }
      }
    };
  }, [actorId, enabled]);
}
