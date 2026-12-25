import { WebSocketServer } from 'ws';
import { resolveWebSocketActorId } from './requestAuth.js';

/**
 * Real-time WebSocket hub for Phase 8 preview server.
 * Mirrors Django Channels routing:
 *  - /ws/chat/conversations/<conversation_id>/
 *  - /ws/chat/presence/
 */
export function createChatWebSocketHub(httpServer, chatStore, authStore = null) {
  const wss = new WebSocketServer({ noServer: true });

  // Map<conversationId, Set<WebSocket>>
  const roomClients = new Map();
  // Map<orgId, Map<memberId, Set<WebSocket>>>
  const presenceClients = new Map();

  function safeSend(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastToConversation(conversationId, type, data) {
    const clients = roomClients.get(Number(conversationId));
    if (!clients) return;
    for (const client of clients) {
      safeSend(client, { type, data });
    }
  }

  function getOnlineIds(orgId) {
    const orgMap = presenceClients.get(Number(orgId));
    if (!orgMap) return [];
    return Array.from(orgMap.keys()).sort((a, b) => a - b);
  }

  function broadcastPresence(orgId, memberId, status) {
    const orgMap = presenceClients.get(Number(orgId));
    if (!orgMap) return;
    const payload = {
      type: 'presence.update',
      data: {
        member_id: Number(memberId),
        status,
        online_member_ids: getOnlineIds(orgId),
      },
    };
    for (const sockets of orgMap.values()) {
      for (const client of sockets) {
        safeSend(client, payload);
      }
    }
  }

  httpServer.on('upgrade', (request, socket, head) => {
    let url;
    try {
      url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    } catch {
      socket.destroy();
      return;
    }

    const convMatch = url.pathname.match(/^\/ws\/chat\/conversations\/(\d+)\/?$/);
    const isPresence = /^\/ws\/chat\/presence\/?$/.test(url.pathname);

    if (!convMatch && !isPresence) {
      return;
    }

    const actorId = resolveWebSocketActorId(url, authStore);
    if (!actorId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    if (convMatch) {
      const conversationId = Number(convMatch[1]);
      const access = chatStore.canActorAccessConversation(conversationId, actorId);
      if (!access.allowed) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        ws.meta = {
          kind: 'conversation',
          conversationId,
          actor: access.actor,
        };
        if (!roomClients.has(conversationId)) {
          roomClients.set(conversationId, new Set());
        }
        roomClients.get(conversationId).add(ws);

        safeSend(ws, {
          type: 'connection.ready',
          data: { conversation_id: conversationId, actor_id: access.actor.id },
        });

        ws.on('message', (raw) => {
          let parsed;
          try {
            parsed = JSON.parse(String(raw || ''));
          } catch {
            safeSend(ws, { type: 'error', message: 'Invalid JSON payload.' });
            return;
          }

          if (parsed.type === 'typing') {
            broadcastToConversation(conversationId, 'typing.update', {
              conversation_id: conversationId,
              member_id: access.actor.id,
              full_name: access.actor.full_name,
              is_typing: Boolean(parsed.is_typing),
            });
            return;
          }

          if (parsed.type === 'message.send') {
            try {
              const created = chatStore.createMessage(
                conversationId,
                { content: parsed.content, message_type: parsed.message_type || 'TEXT' },
                access.actor.id
              );
              broadcastToConversation(conversationId, 'message.created', created);
            } catch (err) {
              safeSend(ws, { type: 'error', message: err.message || 'Unable to send message.' });
            }
            return;
          }

          if (parsed.type === 'message.read' && parsed.message_id) {
            try {
              const { receipt } = chatStore.markMessageRead(parsed.message_id, access.actor.id);
              broadcastToConversation(conversationId, 'message.read', receipt);
            } catch {
              // Ignore unauthorized read receipt
            }
            return;
          }

          if (parsed.type === 'ping') {
            safeSend(ws, { type: 'pong', ts: new Date().toISOString() });
          }
        });

        ws.on('close', () => {
          const clients = roomClients.get(conversationId);
          if (clients) {
            clients.delete(ws);
            if (clients.size === 0) roomClients.delete(conversationId);
          }
          broadcastToConversation(conversationId, 'typing.update', {
            conversation_id: conversationId,
            member_id: access.actor.id,
            full_name: access.actor.full_name,
            is_typing: false,
          });
        });
      });
      return;
    }

    if (isPresence) {
      const rawOrg = url.searchParams.get('organization');
      const orgId = rawOrg && /^\d+$/.test(rawOrg) ? Number(rawOrg) : null;
      let actor;
      try {
        actor = chatStore.resolveActor(actorId, orgId);
      } catch {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        const targetOrg = actor.organization;
        if (!presenceClients.has(targetOrg)) {
          presenceClients.set(targetOrg, new Map());
        }
        const orgMap = presenceClients.get(targetOrg);
        if (!orgMap.has(actor.id)) {
          orgMap.set(actor.id, new Set());
        }
        orgMap.get(actor.id).add(ws);

        safeSend(ws, {
          type: 'presence.snapshot',
          data: { online_member_ids: getOnlineIds(targetOrg) },
        });
        broadcastPresence(targetOrg, actor.id, 'online');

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
          const currentOrgMap = presenceClients.get(targetOrg);
          if (!currentOrgMap) return;
          const set = currentOrgMap.get(actor.id);
          if (set) {
            set.delete(ws);
            if (set.size === 0) currentOrgMap.delete(actor.id);
          }
          broadcastPresence(targetOrg, actor.id, currentOrgMap.has(actor.id) ? 'online' : 'offline');
        });
      });
    }
  });

  return {
    broadcastToConversation,
    getOnlineIds,
  };
}
