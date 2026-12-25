import { WebSocketServer } from 'ws';

const CURSOR_PALETTE = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#4f46e5',
];

/**
 * Real-time WebSocket hub for TeamFlow Infinite Whiteboard (/ws/whiteboards/:boardId).
 * Mirrors Django Channels WhiteboardConsumer using real server-side room state.
 */
export function createWhiteboardWebSocketHub(httpServer, whiteboardStore, authStore = null) {
  const wss = new WebSocketServer({ noServer: true });
  // Map<boardId, Set<WebSocket>>
  const rooms = new Map();

  function safeSend(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  function uniqueUsersForRoom(boardId) {
    const sockets = rooms.get(Number(boardId));
    if (!sockets) return [];
    const byId = new Map();
    for (const ws of sockets) {
      if (ws.meta?.user) {
        byId.set(ws.meta.user.id, ws.meta.user);
      }
    }
    return Array.from(byId.values());
  }

  function broadcastToBoard(boardId, type, data, excludeWs = null) {
    const sockets = rooms.get(Number(boardId));
    if (!sockets) return;
    const payload = JSON.stringify({ type, data });
    for (const ws of sockets) {
      if (ws === excludeWs) continue;
      if (ws.readyState === 1) {
        ws.send(payload);
      }
    }
  }

  function resolveWsActorId(url) {
    const token = url.searchParams.get('token');
    if (token && authStore?.verifyAccessToken) {
      const user = authStore.verifyAccessToken(token);
      if (user?.membership_id) return Number(user.membership_id);
      return null;
    }
    if (process.env.NODE_ENV === 'production') {
      return null;
    }
    const rawActorId = url.searchParams.get('actor_id');
    return rawActorId && /^\d+$/.test(rawActorId) ? Number(rawActorId) : 1;
  }

  httpServer.on('upgrade', (request, socket, head) => {
    let url;
    try {
      url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    } catch {
      return;
    }
    const match = url.pathname.match(/^\/ws\/whiteboards\/(\d+)\/?$/);
    if (!match) return;

    const boardId = Number(match[1]);
    const actorId = resolveWsActorId(url);
    if (!actorId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const access = whiteboardStore.getBoardAccessForWs(boardId, actorId);
    if (!access.allowed) {
      const code = access.status === 404 ? '404 Not Found' : '403 Forbidden';
      socket.write(`HTTP/1.1 ${code}\r\n\r\n`);
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      const color = CURSOR_PALETTE[Number(access.actor.id) % CURSOR_PALETTE.length];
      ws.meta = {
        boardId,
        role: access.role,
        user: {
          id: access.actor.id,
          name: access.actor.full_name,
          role: access.role,
          color,
        },
      };

      if (!rooms.has(boardId)) {
        rooms.set(boardId, new Set());
      }
      rooms.get(boardId).add(ws);

      const users = uniqueUsersForRoom(boardId);
      safeSend(ws, {
        type: 'presence.snapshot',
        data: {
          board_id: boardId,
          self: ws.meta.user,
          users,
          revision: access.board.revision,
        },
      });
      broadcastToBoard(boardId, 'user.joined', { user: ws.meta.user, users }, ws);

      ws.on('message', (raw) => {
        let msg;
        try {
          msg = JSON.parse(String(raw || ''));
        } catch {
          safeSend(ws, { type: 'error', message: 'Invalid JSON payload.' });
          return;
        }

        if (msg.type === 'ping') {
          safeSend(ws, { type: 'pong', ts: new Date().toISOString() });
          return;
        }

        if (msg.type === 'cursor.move') {
          broadcastToBoard(
            boardId,
            'cursor.moved',
            {
              user_id: ws.meta.user.id,
              name: ws.meta.user.name,
              color: ws.meta.user.color,
              x: Number(msg.x) || 0,
              y: Number(msg.y) || 0,
            },
            ws
          );
          return;
        }

        if (msg.type === 'sync.request') {
          try {
            const latest = whiteboardStore.getBoard(boardId, access.actor.id);
            safeSend(ws, {
              type: 'board.batch_sync',
              data: { objects: latest.objects, revision: latest.revision },
            });
          } catch {
            safeSend(ws, { type: 'error', message: 'Unable to sync board state.' });
          }
          return;
        }

        if (ws.meta.role === 'viewer') {
          safeSend(ws, { type: 'error', message: 'View-only access cannot modify this board.' });
          return;
        }

        try {
          if (msg.type === 'object.create' && msg.data?.id) {
            const res = whiteboardStore.upsertObject(boardId, msg.data, access.actor.id);
            broadcastToBoard(boardId, 'object.created', res.object, ws);
            safeSend(ws, { type: 'ack', op: 'object.create', id: res.object.id, revision: res.revision });
          } else if (msg.type === 'object.update' && msg.data?.id) {
            const res = whiteboardStore.upsertObject(boardId, msg.data, access.actor.id);
            broadcastToBoard(boardId, 'object.updated', res.object, ws);
            safeSend(ws, { type: 'ack', op: 'object.update', id: res.object.id, revision: res.revision });
          } else if (msg.type === 'object.delete' && msg.data?.id) {
            const res = whiteboardStore.deleteObject(boardId, msg.data.id, access.actor.id);
            broadcastToBoard(boardId, 'object.deleted', { id: res.id }, ws);
            safeSend(ws, { type: 'ack', op: 'object.delete', id: res.id, revision: res.revision });
          } else if (msg.type === 'board.batch_sync' && Array.isArray(msg.data?.objects)) {
            const res = whiteboardStore.syncState(
              boardId,
              { objects: msg.data.objects, force: true },
              access.actor.id
            );
            const latest = whiteboardStore.getBoard(boardId, access.actor.id);
            broadcastToBoard(
              boardId,
              'board.batch_sync',
              { objects: latest.objects, revision: res.revision },
              ws
            );
            safeSend(ws, { type: 'ack', op: 'board.batch_sync', revision: res.revision });
          }
        } catch (err) {
          safeSend(ws, { type: 'error', message: err.message || 'Unable to apply whiteboard update.' });
        }
      });

      ws.on('close', () => {
        const set = rooms.get(boardId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) rooms.delete(boardId);
        }
        broadcastToBoard(boardId, 'user.left', {
          user_id: ws.meta.user.id,
          users: uniqueUsersForRoom(boardId),
        });
      });
    });
  });

  return { broadcastToBoard, getRoomUsers: uniqueUsersForRoom };
}
