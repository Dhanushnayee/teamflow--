import { useCallback, useEffect, useRef, useState } from 'react';
import { buildWsUrl } from '../utils/chatHelpers.js';

/**
 * Connects to a single conversation room WebSocket with automatic exponential
 * backoff reconnection, safe teardown, and typing indicator helpers.
 */
export function useConversationSocket({ conversationId, actorId, onEvent }) {
  const [status, setStatus] = useState('disconnected'); // connecting | connected | reconnecting | disconnected
  const socketRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const attemptsRef = useRef(0);
  const onEventRef = useRef(onEvent);
  const closedByUserRef = useRef(false);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!conversationId || !actorId) {
      setStatus('disconnected');
      return undefined;
    }

    closedByUserRef.current = false;
    attemptsRef.current = 0;

    function connect() {
      if (closedByUserRef.current) return;
      setStatus(attemptsRef.current > 0 ? 'reconnecting' : 'connecting');

      const url = buildWsUrl(
        `/ws/chat/conversations/${conversationId}/?actor_id=${encodeURIComponent(actorId)}`
      );
      let ws;
      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      socketRef.current = ws;

      ws.onopen = () => {
        if (closedByUserRef.current) {
          ws.close();
          return;
        }
        const wasReconnect = attemptsRef.current > 0;
        attemptsRef.current = 0;
        setStatus('connected');
        if (wasReconnect) {
          onEventRef.current?.({ type: 'connection.reconnected', data: { conversationId } });
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          onEventRef.current?.(parsed);
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onclose = () => {
        if (socketRef.current === ws) {
          socketRef.current = null;
        }
        if (closedByUserRef.current) {
          setStatus('disconnected');
          return;
        }
        scheduleReconnect();
      };

      ws.onerror = () => {
        // Error is followed by onclose which handles reconnect
      };
    }

    function scheduleReconnect() {
      if (closedByUserRef.current) return;
      attemptsRef.current += 1;
      const delay = Math.min(1000 * 2 ** (attemptsRef.current - 1), 15000);
      setStatus('reconnecting');
      reconnectTimerRef.current = window.setTimeout(connect, delay);
    }

    connect();

    return () => {
      closedByUserRef.current = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [conversationId, actorId]);

  const sendEvent = useCallback((payload) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const sendTyping = useCallback(
    (isTyping) => {
      sendEvent({ type: 'typing', is_typing: Boolean(isTyping) });
    },
    [sendEvent]
  );

  const sendReadReceipt = useCallback(
    (messageId) => {
      if (messageId) {
        sendEvent({ type: 'message.read', message_id: messageId });
      }
    },
    [sendEvent]
  );

  return { status, sendEvent, sendTyping, sendReadReceipt };
}

/**
 * Tracks online organization members via /ws/chat/presence/ with reconnect.
 */
export function usePresenceSocket({ organizationId, actorId }) {
  const [onlineMemberIds, setOnlineMemberIds] = useState([]);

  useEffect(() => {
    if (!actorId) return undefined;
    let active = true;
    let ws = null;
    let timer = null;
    let attempt = 0;

    function connect() {
      if (!active) return;
      const params = new URLSearchParams({ actor_id: String(actorId) });
      if (organizationId) params.set('organization', String(organizationId));
      const url = buildWsUrl(`/ws/chat/presence/?${params.toString()}`);

      try {
        ws = new WebSocket(url);
      } catch {
        schedule();
        return;
      }

      ws.onopen = () => {
        attempt = 0;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (
            (msg.type === 'presence.snapshot' || msg.type === 'presence.update') &&
            Array.isArray(msg.data?.online_member_ids)
          ) {
            setOnlineMemberIds(msg.data.online_member_ids.map(Number));
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (active) schedule();
      };
    }

    function schedule() {
      if (!active) return;
      attempt += 1;
      timer = window.setTimeout(connect, Math.min(1500 * attempt, 15000));
    }

    connect();

    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
      if (ws) ws.close();
    };
  }, [organizationId, actorId]);

  return onlineMemberIds;
}
