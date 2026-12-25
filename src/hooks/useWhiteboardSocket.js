import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken } from '../services/authService.js';

/**
 * Real-time WebSocket collaboration hook for TeamFlow Infinite Whiteboard.
 * Handles auto-reconnect, pending message queue, throttled cursor updates, and presence.
 */
export function useWhiteboardSocket({
  boardId,
  actorId,
  enabled = true,
  onEvent,
}) {
  const wsRef = useRef(null);
  const onEventRef = useRef(onEvent);
  const pendingQueueRef = useRef([]);
  const reconnectTimerRef = useRef(null);
  const retryCountRef = useRef(0);
  const lastCursorEmitRef = useRef(0);
  const destroyedRef = useRef(false);

  const [connectionState, setConnectionState] = useState('disconnected'); // connecting | connected | reconnecting | offline
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [remoteCursors, setRemoteCursors] = useState({});

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const flushQueue = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    while (pendingQueueRef.current.length > 0) {
      const msg = pendingQueueRef.current.shift();
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const sendMessage = useCallback((payload, { queueIfOffline = true } = {}) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    if (queueIfOffline && payload?.type !== 'cursor.move') {
      pendingQueueRef.current.push(payload);
      if (pendingQueueRef.current.length > 200) {
        pendingQueueRef.current.shift();
      }
    }
    return false;
  }, []);

  const emitCursor = useCallback(
    (x, y) => {
      const now = performance.now();
      if (now - lastCursorEmitRef.current < 45) return;
      lastCursorEmitRef.current = now;
      sendMessage({ type: 'cursor.move', x, y }, { queueIfOffline: false });
    },
    [sendMessage]
  );

  useEffect(() => {
    if (!enabled || !boardId) return undefined;
    destroyedRef.current = false;

    const connect = () => {
      if (destroyedRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAccessToken();
      const qs = new URLSearchParams();
      if (token) {
        qs.set('token', token);
      } else if (actorId) {
        qs.set('actor_id', String(actorId));
      }
      const wsUrl = `${protocol}//${window.location.host}/ws/whiteboards/${boardId}/?${qs.toString()}`;

      setConnectionState((prev) => (prev === 'disconnected' ? 'connecting' : 'reconnecting'));
      let socket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        setConnectionState('offline');
        return;
      }
      wsRef.current = socket;

      socket.onopen = () => {
        if (destroyedRef.current) {
          socket.close();
          return;
        }
        const wasReconnect = retryCountRef.current > 0;
        retryCountRef.current = 0;
        setConnectionState('connected');
        flushQueue();
        if (wasReconnect) {
          socket.send(JSON.stringify({ type: 'sync.request' }));
        }
      };

      socket.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.type === 'presence.snapshot') {
          setOnlineUsers(msg.data?.users || []);
          return;
        }
        if (msg.type === 'user.joined') {
          setOnlineUsers(msg.data?.users || []);
          return;
        }
        if (msg.type === 'user.left') {
          setOnlineUsers(msg.data?.users || []);
          if (msg.data?.user_id != null) {
            setRemoteCursors((prev) => {
              const next = { ...prev };
              delete next[msg.data.user_id];
              return next;
            });
          }
          return;
        }
        if (msg.type === 'cursor.moved' && msg.data?.user_id != null) {
          setRemoteCursors((prev) => ({
            ...prev,
            [msg.data.user_id]: {
              user_id: msg.data.user_id,
              name: msg.data.name || 'Collaborator',
              color: msg.data.color || '#2563eb',
              x: Number(msg.data.x) || 0,
              y: Number(msg.data.y) || 0,
              ts: Date.now(),
            },
          }));
          return;
        }
        if (onEventRef.current) {
          onEventRef.current(msg);
        }
      };

      socket.onclose = (ev) => {
        if (destroyedRef.current) return;
        wsRef.current = null;
        if (ev.code === 4403 || ev.code === 1008) {
          setConnectionState('offline');
          return;
        }
        setConnectionState('reconnecting');
        const delay = Math.min(1000 * Math.pow(1.6, retryCountRef.current), 15000);
        retryCountRef.current += 1;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      socket.onerror = () => {
        // onclose handles reconnect
      };
    };

    connect();

    // Heartbeat keepalive
    const pingInterval = setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);

    return () => {
      destroyedRef.current = true;
      clearInterval(pingInterval);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [boardId, actorId, enabled, flushQueue]);

  return {
    connectionState,
    onlineUsers,
    remoteCursors,
    sendMessage,
    emitCursor,
  };
}
