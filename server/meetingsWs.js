import { WebSocketServer } from 'ws';
import { resolveWebSocketActorId } from './requestAuth.js';

/**
 * Real-time WebSocket hub for Phase 16 Meeting Intelligence (/ws/meetings/:meetingId).
 * Mirrors Django Channels MeetingConsumer routing.
 */
export function createMeetingsWebSocketHub(httpServer, calendarStore, organizationsStore, authStore = null) {
  const wss = new WebSocketServer({ noServer: true });
  // Map<meetingId, Set<WebSocket>>
  const clientsByMeeting = new Map();

  function safeSend(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastToMeeting(meetingId, type, data) {
    const sockets = clientsByMeeting.get(Number(meetingId));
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
    const match = url.pathname.match(/^\/ws\/meetings\/(\d+)\/?$/);
    if (!match) return;

    const meetingId = Number(match[1]);
    const actorId = resolveWebSocketActorId(url, authStore);
    if (!actorId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const meeting = calendarStore.getRawEventById(meetingId);
    const actor = organizationsStore.getRawMembershipById(actorId);
    if (!meeting || !actor || actor.organization !== meeting.organization) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      if (!clientsByMeeting.has(meetingId)) {
        clientsByMeeting.set(meetingId, new Set());
      }
      clientsByMeeting.get(meetingId).add(ws);

      safeSend(ws, {
        type: 'connection.ready',
        data: { meeting_id: meetingId, actor_id: actor.id },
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
        const set = clientsByMeeting.get(meetingId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) clientsByMeeting.delete(meetingId);
        }
      });
    });
  });

  return { broadcastToMeeting };
}
