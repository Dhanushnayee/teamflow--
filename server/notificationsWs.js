import { WebSocketServer } from 'ws';
import { resolveWebSocketActorId } from './requestAuth.js';

/**
 * Real-time WebSocket hub for Phase 10 Notifications (/ws/notifications/).
 * Mirrors Django Channels NotificationConsumer routing.
 */
export function createNotificationsWebSocketHub(httpServer, notificationsStore, authStore = null) {
  const wss = new WebSocketServer({ noServer: true });
  // Map<recipientId, Set<WebSocket>>
  const clientsByRecipient = new Map();

  function safeSend(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  function sendToRecipient(recipientId, type, data) {
    const sockets = clientsByRecipient.get(Number(recipientId));
    if (!sockets) return;
    for (const ws of sockets) {
      safeSend(ws, { type, data });
    }
  }

  httpServer.on('upgrade', (request, socket, head) => {
    let url;
    try {
      url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    } catch {
      return;
    }
    if (!/^\/ws\/notifications\/?$/.test(url.pathname)) {
      return;
    }

    const actorId = resolveWebSocketActorId(url, authStore);
    if (!actorId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    let actor;
    try {
      actor = notificationsStore.resolveActor(actorId);
    } catch {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      if (!clientsByRecipient.has(actor.id)) {
        clientsByRecipient.set(actor.id, new Set());
      }
      clientsByRecipient.get(actor.id).add(ws);

      safeSend(ws, {
        type: 'notification.snapshot',
        data: {
          actor_id: actor.id,
          unread_count: notificationsStore.getUnreadCount(actor.id).unread_count,
        },
      });

      ws.on('message', (raw) => {
        try {
          const parsed = JSON.parse(String(raw || ''));
          if (parsed.type === 'ping') {
            safeSend(ws, { type: 'pong', ts: new Date().toISOString() });
          }
        } catch {
          // Ignore malformed keepalive
        }
      });

      ws.on('close', () => {
        const set = clientsByRecipient.get(actor.id);
        if (set) {
          set.delete(ws);
          if (set.size === 0) clientsByRecipient.delete(actor.id);
        }
      });
    });
  });

  const notifier = { sendToRecipient };
  notificationsStore.setWsNotifier(notifier);
  return notifier;
}
