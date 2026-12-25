import express from 'express';
import fs from 'node:fs';
import { ApiError } from './organizationsStore.js';
import { MAX_DOCUMENT_BYTES } from './filesStore.js';
import { resolveRequestActorId } from './requestAuth.js';

function getActorId(req) {
  return resolveRequestActorId(req, { fallback: 1 });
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
      console.error('Files API error:', err);
      return res.status(500).json({ status: 'error', message: 'Unexpected server error.' });
    }
  };
}

function parseMultipartForm(req, maxBytes = MAX_DOCUMENT_BYTES + 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '');
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) {
      return reject(new ApiError(400, 'Invalid multipart/form-data request: missing boundary.'));
    }
    const boundary = `--${(match[1] || match[2]).trim()}`;
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new ApiError(400, 'Uploaded payload exceeds server limit.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', () => reject(new ApiError(400, 'Failed to read upload stream.')));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const boundaryBuf = Buffer.from(boundary, 'utf8');
      const headerSep = Buffer.from('\r\n\r\n', 'utf8');
      const fields = {};
      let file = null;

      let pos = body.indexOf(boundaryBuf);
      while (pos !== -1) {
        pos += boundaryBuf.length;
        if (body.subarray(pos, pos + 2).toString('utf8') === '--') break;
        if (body.subarray(pos, pos + 2).toString('utf8') === '\r\n') pos += 2;
        const nextBoundary = body.indexOf(boundaryBuf, pos);
        if (nextBoundary === -1) break;
        const part = body.subarray(pos, nextBoundary - 2);
        const headerEnd = part.indexOf(headerSep);
        if (headerEnd !== -1) {
          const headerText = part.subarray(0, headerEnd).toString('utf8');
          const content = part.subarray(headerEnd + 4);
          const nameMatch = headerText.match(/name="([^"]+)"/i);
          const filenameMatch = headerText.match(/filename="([^"]*)"/i);
          if (nameMatch) {
            const fieldName = nameMatch[1];
            if (filenameMatch && filenameMatch[1]) {
              file = {
                fieldName,
                filename: filenameMatch[1],
                buffer: content,
              };
            } else {
              fields[fieldName] = content.toString('utf8');
            }
          }
        }
        pos = nextBoundary;
      }
      resolve({ fields, file });
    });
  });
}

function sendSecureDownload(res, downloadMeta) {
  res.setHeader('Content-Type', downloadMeta.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const safeDispName = String(downloadMeta.filename || 'file').replace(/["\r\n]/g, '_');
  const disposition = downloadMeta.allowInline ? 'inline' : 'attachment';
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeDispName}"`);
  fs.createReadStream(downloadMeta.absPath).pipe(res);
}

export function mountFilesRoutes(app, store) {
  const router = express.Router();

  // Folders
  router.get('/file-folders', handle((req, res, actorId) => {
    res.status(200).json(store.listFolders(req.query || {}, actorId));
  }));
  router.post('/file-folders', handle((req, res, actorId) => {
    res.status(201).json(store.createFolder(req.body || {}, actorId));
  }));
  router.patch('/file-folders/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateFolder(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/file-folders/:id', handle((req, res, actorId) => {
    store.deleteFolder(req.params.id, actorId);
    res.status(204).end();
  }));
  router.get('/file-folders/:id/contents', handle((req, res, actorId) => {
    res.status(200).json(store.getFolderContents(req.params.id, actorId));
  }));

  // Files
  router.get('/files', handle((req, res, actorId) => {
    res.status(200).json(store.listFiles(req.query || {}, actorId));
  }));
  router.post('/files', handle(async (req, res, actorId) => {
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (!ct.includes('multipart/form-data')) {
      throw new ApiError(400, 'Upload must use multipart/form-data.');
    }
    const { fields, file } = await parseMultipartForm(req);
    if (!file) throw new ApiError(400, 'A file attachment is required.');
    const created = store.uploadFile(
      { filename: file.filename, buffer: file.buffer, fields },
      actorId
    );
    res.status(201).json(created);
  }));
  router.get('/files/:id', handle((req, res, actorId) => {
    res.status(200).json(store.getFile(req.params.id, actorId));
  }));
  router.patch('/files/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateFile(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/files/:id', handle((req, res, actorId) => {
    store.deleteFile(req.params.id, actorId);
    res.status(204).end();
  }));
  router.get('/files/:id/download', handle((req, res, actorId) => {
    const inline = req.query.inline === '1';
    const meta = store.getFileForDownload(req.params.id, actorId, { inline });
    sendSecureDownload(res, meta);
  }));

  // Versions
  router.get('/files/:id/versions', handle((req, res, actorId) => {
    res.status(200).json(store.listVersions(req.params.id, actorId));
  }));
  router.post('/files/:id/versions', handle(async (req, res, actorId) => {
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (!ct.includes('multipart/form-data')) {
      throw new ApiError(400, 'Version upload must use multipart/form-data.');
    }
    const { fields, file } = await parseMultipartForm(req);
    if (!file) throw new ApiError(400, 'A file attachment is required.');
    const ver = store.uploadVersion(
      req.params.id,
      { filename: file.filename, buffer: file.buffer, changeNote: fields.change_note || '' },
      actorId
    );
    res.status(201).json(ver);
  }));
  router.get('/files/:id/versions/:versionId/download', handle((req, res, actorId) => {
    const meta = store.getVersionForDownload(req.params.id, req.params.versionId, actorId);
    sendSecureDownload(res, meta);
  }));
  router.post('/files/:id/versions/:versionId/restore', handle((req, res, actorId) => {
    res.status(200).json(store.restoreVersion(req.params.id, req.params.versionId, actorId));
  }));

  // Permissions
  router.get('/files/:id/permissions', handle((req, res, actorId) => {
    res.status(200).json(store.listPermissions(req.params.id, actorId));
  }));
  router.post('/files/:id/permissions', handle((req, res, actorId) => {
    res.status(201).json(store.shareFile(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/file-permissions/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updatePermission(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/file-permissions/:id', handle((req, res, actorId) => {
    store.revokePermission(req.params.id, actorId);
    res.status(204).end();
  }));

  // Comments
  router.get('/files/:id/comments', handle((req, res, actorId) => {
    res.status(200).json(store.listComments(req.params.id, actorId));
  }));
  router.post('/files/:id/comments', handle((req, res, actorId) => {
    res.status(201).json(store.addComment(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/file-comments/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateComment(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/file-comments/:id', handle((req, res, actorId) => {
    store.deleteComment(req.params.id, actorId);
    res.status(204).end();
  }));

  // Activity
  router.get('/files/:id/activity', handle((req, res, actorId) => {
    res.status(200).json(store.listActivity(req.params.id, actorId));
  }));

  app.use('/api', router);
}
