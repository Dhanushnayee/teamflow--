import express from 'express';
import fs from 'node:fs';
import { ApiError } from './organizationsStore.js';
import { MAX_ASSET_BYTES, ALLOWED_ASSET_MIMES } from './whiteboardStore.js';
import { renderBoardToPdfBuffer, renderBoardToSvg } from './whiteboardExport.js';

function getActorId(req) {
  if (req.user?.membership_id) return Number(req.user.membership_id);
  const raw = req.headers['x-teamflow-actor-id'] ?? req.query.actor_id;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : 1;
}

function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res, getActorId(req));
    } catch (err) {
      if (err instanceof ApiError) {
        return res.status(err.status).json({
          status: 'error',
          message: err.message,
          ...(err.fields ? { errors: err.fields } : {}),
        });
      }
      console.error('Whiteboard API error:', err);
      return res.status(500).json({ status: 'error', message: 'Unexpected whiteboard server error.' });
    }
  };
}

function safeFileSlug(title) {
  return String(title || 'whiteboard')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'whiteboard';
}

export function createWhiteboardRouter(whiteboardStore, whiteboardWsHub) {
  const router = express.Router();

  // Templates route MUST be mounted before /:id
  router.get('/templates', handle((_req, res) => {
    res.json(whiteboardStore.listTemplates());
  }));

  router.get('/', handle((req, res, actorId) => {
    res.json(whiteboardStore.listBoards(req.query, actorId));
  }));

  router.post('/', handle((req, res, actorId) => {
    const created = whiteboardStore.createBoard(req.body || {}, actorId);
    res.status(201).json(created);
  }));

  router.get('/:id', handle((req, res, actorId) => {
    res.json(whiteboardStore.getBoard(req.params.id, actorId));
  }));

  router.patch('/:id', handle((req, res, actorId) => {
    const updated = whiteboardStore.updateBoard(req.params.id, req.body || {}, actorId);
    whiteboardWsHub?.broadcastToBoard(updated.id, 'board.meta_updated', {
      id: updated.id,
      title: updated.title,
      visibility: updated.visibility,
      background: updated.background,
      updated_at: updated.updated_at,
    });
    res.json(updated);
  }));

  router.delete('/:id', handle((req, res, actorId) => {
    whiteboardStore.deleteBoard(req.params.id, actorId);
    res.status(204).end();
  }));

  router.post('/:id/duplicate', handle((req, res, actorId) => {
    const copy = whiteboardStore.duplicateBoard(req.params.id, actorId);
    res.status(201).json(copy);
  }));

  router.post('/:id/favorite', handle((req, res, actorId) => {
    res.json(whiteboardStore.toggleFavorite(req.params.id, actorId));
  }));

  router.put('/:id/state', handle((req, res, actorId) => {
    const result = whiteboardStore.syncState(req.params.id, req.body || {}, actorId);
    whiteboardWsHub?.broadcastToBoard(req.params.id, 'board.state_saved', {
      revision: result.revision,
      saved_at: result.saved_at,
      actor_id: actorId,
    });
    res.json(result);
  }));

  router.post('/:id/objects', handle((req, res, actorId) => {
    const result = whiteboardStore.upsertObject(req.params.id, req.body || {}, actorId);
    whiteboardWsHub?.broadcastToBoard(req.params.id, 'object.created', result.object);
    res.status(201).json(result);
  }));

  router.patch('/:id/objects/:objectId', handle((req, res, actorId) => {
    const result = whiteboardStore.upsertObject(
      req.params.id,
      { ...(req.body || {}), id: req.params.objectId },
      actorId
    );
    whiteboardWsHub?.broadcastToBoard(req.params.id, 'object.updated', result.object);
    res.json(result);
  }));

  router.delete('/:id/objects/:objectId', handle((req, res, actorId) => {
    const result = whiteboardStore.deleteObject(req.params.id, req.params.objectId, actorId);
    whiteboardWsHub?.broadcastToBoard(req.params.id, 'object.deleted', { id: result.id });
    res.json(result);
  }));

  router.get('/:id/collaborators', handle((req, res, actorId) => {
    res.json(whiteboardStore.listCollaborators(req.params.id, actorId));
  }));

  router.post('/:id/collaborators', handle((req, res, actorId) => {
    const added = whiteboardStore.addCollaborator(req.params.id, req.body || {}, actorId);
    res.status(201).json(added);
  }));

  router.delete('/:id/collaborators/:collabId', handle((req, res, actorId) => {
    whiteboardStore.removeCollaborator(req.params.id, req.params.collabId, actorId);
    res.status(204).end();
  }));

  router.get('/:id/versions', handle((req, res, actorId) => {
    res.json(whiteboardStore.listVersions(req.params.id, actorId));
  }));

  router.post('/:id/versions', handle((req, res, actorId) => {
    const created = whiteboardStore.createVersion(req.params.id, req.body || {}, actorId);
    res.status(201).json(created);
  }));

  router.post('/:id/versions/:versionId/restore', handle((req, res, actorId) => {
    const restored = whiteboardStore.restoreVersion(req.params.id, req.params.versionId, actorId);
    whiteboardWsHub?.broadcastToBoard(req.params.id, 'board.batch_sync', {
      objects: restored.objects,
      revision: restored.revision,
    });
    res.json(restored);
  }));

  router.post('/:id/assets', express.json({ limit: '8mb' }), handle((req, res, actorId) => {
    const dataUrl = String(req.body?.data_url || '');
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/i);
    if (!match) {
      throw new ApiError(400, 'Provide a valid base64 PNG, JPEG, WEBP, or GIF data_url.');
    }
    const mimeType = match[1].toLowerCase();
    if (!ALLOWED_ASSET_MIMES[mimeType]) {
      throw new ApiError(400, 'Unsupported image type.');
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > MAX_ASSET_BYTES) {
      throw new ApiError(400, 'Image exceeds 5 MB limit.');
    }
    const saved = whiteboardStore.saveAsset(
      req.params.id,
      { filename: req.body?.filename || `asset${ALLOWED_ASSET_MIMES[mimeType]}`, mimeType, buffer },
      actorId
    );
    res.status(201).json(saved);
  }));

  router.get('/:id/assets/:assetId', handle((req, res, actorId) => {
    const meta = whiteboardStore.getAssetFile(req.params.id, req.params.assetId, actorId);
    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    fs.createReadStream(meta.absPath).pipe(res);
  }));

  router.get('/:id/export', handle(async (req, res, actorId) => {
    const format = String(req.query.format || 'svg').toLowerCase();
    const { board, rawBoard } = whiteboardStore.getExportData(req.params.id, actorId);
    const slug = safeFileSlug(board.title);

    if (format === 'svg') {
      const svg = renderBoardToSvg(rawBoard, rawBoard.objects || []);
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${slug}.svg"`);
      return res.send(svg);
    }
    if (format === 'pdf') {
      const pdfBuffer = await renderBoardToPdfBuffer(rawBoard, rawBoard.objects || []);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${slug}.pdf"`);
      return res.send(pdfBuffer);
    }
    if (format === 'json') {
      res.setHeader('Content-Disposition', `attachment; filename="${slug}.json"`);
      return res.json(board);
    }
    throw new ApiError(400, 'Supported export formats: svg, pdf, json.');
  }));

  return router;
}
