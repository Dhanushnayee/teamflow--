import express from 'express';
import { ApiError } from './organizationsStore.js';
import { resolveRequestActorId } from './requestAuth.js';

function resolveActorId(req) {
  return resolveRequestActorId(req, { fallback: 1 });
}

function handle(fn) {
  return (req, res) => {
    try {
      fn(req, res, { actorId: resolveActorId(req) });
    } catch (error) {
      if (error instanceof ApiError) {
        return res.status(error.status).json({
          status: 'error',
          message: error.message,
          ...(error.fields ? { errors: error.fields } : {}),
        });
      }
      return res.status(500).json({
        status: 'error',
        message: 'Unexpected server error while processing chat request.',
      });
    }
  };
}

export function createChatRouter(chatStore, wsHub = null) {
  const router = express.Router();
  const largeJson = express.json({ limit: '8mb' });

  router.get(
    '/search',
    handle((req, res, { actorId }) => {
      res.status(200).json(
        chatStore.search(
          { q: req.query.q || '', organization: req.query.organization || null },
          actorId
        )
      );
    })
  );

  router.get(
    '/conversations',
    handle((req, res, { actorId }) => {
      res.status(200).json(
        chatStore.listConversations(
          { organization: req.query.organization || null, type: req.query.type || '' },
          actorId
        )
      );
    })
  );

  router.post(
    '/conversations',
    handle((req, res, { actorId }) => {
      const { conversation, created } = chatStore.createConversation(req.body || {}, actorId);
      res.status(created ? 201 : 200).json(conversation);
    })
  );

  router.get(
    '/conversations/:id',
    handle((req, res, { actorId }) => {
      res.status(200).json(chatStore.getConversation(req.params.id, actorId));
    })
  );

  router.patch(
    '/conversations/:id',
    handle((req, res, { actorId }) => {
      const updated = chatStore.updateConversation(req.params.id, req.body || {}, actorId);
      wsHub?.broadcastToConversation(req.params.id, 'conversation.updated', updated);
      res.status(200).json(updated);
    })
  );

  router.delete(
    '/conversations/:id',
    handle((req, res, { actorId }) => {
      chatStore.deleteConversation(req.params.id, actorId);
      res.status(204).end();
    })
  );

  router.get(
    '/conversations/:id/participants',
    handle((req, res, { actorId }) => {
      res.status(200).json(chatStore.listParticipants(req.params.id, actorId));
    })
  );

  router.post(
    '/conversations/:id/participants',
    handle((req, res, { actorId }) => {
      const participant = chatStore.addParticipant(req.params.id, req.body || {}, actorId);
      wsHub?.broadcastToConversation(req.params.id, 'participant.joined', participant);
      res.status(201).json(participant);
    })
  );

  router.delete(
    '/conversations/:id/participants/:participantId',
    handle((req, res, { actorId }) => {
      const removed = chatStore.removeParticipant(
        req.params.id,
        req.params.participantId,
        actorId
      );
      wsHub?.broadcastToConversation(req.params.id, 'participant.left', {
        id: removed.id,
        organization_membership: removed.organization_membership,
      });
      res.status(204).end();
    })
  );

  router.get(
    '/conversations/:id/messages',
    handle((req, res, { actorId }) => {
      res.status(200).json(
        chatStore.listMessages(
          req.params.id,
          { limit: req.query.limit, before: req.query.before },
          actorId
        )
      );
    })
  );

  router.post(
    '/conversations/:id/messages',
    handle((req, res, { actorId }) => {
      const created = chatStore.createMessage(req.params.id, req.body || {}, actorId);
      wsHub?.broadcastToConversation(req.params.id, 'message.created', created);
      res.status(201).json(created);
    })
  );

  router.get(
    '/conversations/:id/read-status',
    handle((req, res, { actorId }) => {
      res.status(200).json(chatStore.getReadStatus(req.params.id, actorId));
    })
  );

  router.patch(
    '/messages/:id',
    handle((req, res, { actorId }) => {
      const updated = chatStore.updateMessage(req.params.id, req.body || {}, actorId);
      wsHub?.broadcastToConversation(updated.conversation, 'message.updated', updated);
      res.status(200).json(updated);
    })
  );

  router.delete(
    '/messages/:id',
    handle((req, res, { actorId }) => {
      const deleted = chatStore.deleteMessage(req.params.id, actorId);
      wsHub?.broadcastToConversation(deleted.conversation, 'message.deleted', deleted);
      res.status(200).json(deleted);
    })
  );

  router.post(
    '/messages/:id/pin',
    handle((req, res, { actorId }) => {
      const updated = chatStore.togglePinMessage(req.params.id, actorId);
      wsHub?.broadcastToConversation(updated.conversation, 'message.updated', updated);
      res.status(200).json(updated);
    })
  );

  router.get(
    '/conversations/:id/threads',
    handle((req, res, { actorId }) => {
      res.status(200).json(
        chatStore.listThreads(
          req.params.id,
          { topic: req.query.topic || '', q: req.query.q || '', pinned: req.query.pinned || '' },
          actorId
        )
      );
    })
  );

  router.post(
    '/messages/:id/read',
    handle((req, res, { actorId }) => {
      const { conversation_id, receipt } = chatStore.markMessageRead(req.params.id, actorId);
      wsHub?.broadcastToConversation(conversation_id, 'message.read', receipt);
      res.status(200).json(receipt);
    })
  );

  router.post(
    '/messages/:id/attachments',
    largeJson,
    handle((req, res, { actorId }) => {
      const { attachment, message, conversation_id } = chatStore.addAttachment(
        req.params.id,
        req.body || {},
        actorId
      );
      wsHub?.broadcastToConversation(conversation_id, 'message.updated', message);
      res.status(201).json(attachment);
    })
  );

  router.get(
    '/attachments/:id',
    handle((req, res, { actorId }) => {
      const { row, absPath } = chatStore.getAttachmentForDownload(req.params.id, actorId);
      const safeName = row.original_filename.replace(/["\r\n]/g, '');
      const disposition = row.mime_type.startsWith('image/') ? 'inline' : 'attachment';
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
      res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
      res.sendFile(absPath);
    })
  );

  router.delete(
    '/attachments/:id',
    handle((req, res, { actorId }) => {
      const { conversation_id, message } = chatStore.deleteAttachment(req.params.id, actorId);
      wsHub?.broadcastToConversation(conversation_id, 'message.updated', message);
      res.status(204).end();
    })
  );

  return router;
}
