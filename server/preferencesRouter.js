import express from 'express';
import { ApiError } from './organizationsStore.js';
import { MAX_IMAGE_BYTES } from './preferencesStore.js';
import { assertRequestOrgAccess, resolveRequestActorId } from './requestAuth.js';

function getActorId(req) {
  return resolveRequestActorId(req, { fallback: null });
}

function handleError(res, err) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      status: 'error',
      message: err.message,
      ...(err.fields ? { errors: err.fields } : {}),
    });
  }
  console.error('Preferences API error:', err);
  return res.status(500).json({
    status: 'error',
    message: 'An unexpected server error occurred.',
  });
}

function parseMultipartFile(req, fieldNames = ['avatar', 'logo', 'file']) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '');
    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!boundaryMatch) {
      return reject(new ApiError(400, 'Invalid multipart/form-data request: missing boundary.'));
    }
    const boundary = `--${(boundaryMatch[1] || boundaryMatch[2]).trim()}`;
    const maxBodyBytes = MAX_IMAGE_BYTES + 256 * 1024;
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBodyBytes) {
        req.destroy();
        reject(new ApiError(400, 'Uploaded image exceeds the maximum allowed size of 2 MB.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', (err) => reject(err));
    req.on('end', () => {
      try {
        const body = Buffer.concat(chunks);
        const boundaryBuf = Buffer.from(boundary, 'utf8');
        const parts = [];
        let start = body.indexOf(boundaryBuf);
        while (start !== -1) {
          start += boundaryBuf.length;
          if (body.subarray(start, start + 2).toString('utf8') === '--') break;
          if (body.subarray(start, start + 2).toString('utf8') === '\r\n') start += 2;
          const next = body.indexOf(boundaryBuf, start);
          if (next === -1) break;
          let partEnd = next;
          if (body.subarray(partEnd - 2, partEnd).toString('utf8') === '\r\n') partEnd -= 2;
          parts.push(body.subarray(start, partEnd));
          start = next;
        }

        const headerSep = Buffer.from('\r\n\r\n', 'utf8');
        for (const part of parts) {
          const sepIdx = part.indexOf(headerSep);
          if (sepIdx === -1) continue;
          const headerText = part.subarray(0, sepIdx).toString('utf8');
          const content = part.subarray(sepIdx + 4);
          const nameMatch = headerText.match(/name="([^"]+)"/i);
          if (!nameMatch) continue;
          const fieldName = nameMatch[1];
          const fileMatch = headerText.match(/filename="([^"]*)"/i);
          if (fileMatch && fieldNames.includes(fieldName)) {
            const typeMatch = headerText.match(/content-type:\s*([^\r\n]+)/i);
            resolve({
              buffer: content,
              filename: fileMatch[1] || 'upload.png',
              contentType: typeMatch ? typeMatch[1].trim() : '',
            });
            return;
          }
        }
        reject(new ApiError(400, `Missing uploaded image file (${fieldNames.join(' or ')}).`));
      } catch (err) {
        reject(err);
      }
    });
  });
}

async function extractUploadedImage(req, fieldNames) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (ct.includes('multipart/form-data')) {
    return parseMultipartFile(req, fieldNames);
  }
  const body = req.body || {};
  const rawData = body.data || body.content_base64 || body.file || '';
  if (!rawData || typeof rawData !== 'string') {
    throw new ApiError(400, 'Please provide an image file to upload.');
  }

  let base64 = rawData.trim();
  let mime = body.content_type || body.mime_type || '';
  const dataUrlMatch = base64.match(/^data:([^;]+);base64,(.+)$/s);
  if (dataUrlMatch) {
    mime = dataUrlMatch[1].trim();
    base64 = dataUrlMatch[2].trim();
  }

  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    throw new ApiError(400, 'Invalid base64 image payload.');
  }
  return {
    buffer,
    filename: body.filename || 'upload.png',
    contentType: mime,
  };
}

export function createProfileRouter(preferencesStore) {
  const router = express.Router();

  router.get(['/me', '/me/'], (req, res) => {
    try {
      const data = preferencesStore.getMyProfile(getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.patch(['/me', '/me/'], (req, res) => {
    try {
      const data = preferencesStore.updateMyProfile(req.body || {}, getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.get(['/me/avatar', '/me/avatar/'], (req, res) => {
    try {
      const { filePath, mime } = preferencesStore.getMyAvatar(getActorId(req));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.sendFile(filePath);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.post(
    ['/me/avatar', '/me/avatar/'],
    express.json({ limit: '5mb' }),
    async (req, res) => {
      try {
        const fileInfo = await extractUploadedImage(req, ['avatar', 'file']);
        const data = preferencesStore.uploadMyAvatar(fileInfo, getActorId(req));
        return res.status(200).json(data);
      } catch (err) {
        return handleError(res, err);
      }
    }
  );

  router.delete(['/me/avatar', '/me/avatar/'], (req, res) => {
    try {
      const data = preferencesStore.deleteMyAvatar(getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  return router;
}

export function createPreferencesRouter(preferencesStore) {
  const router = express.Router();

  router.get(['/', ''], (req, res) => {
    try {
      const data = preferencesStore.getPreferences(getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.patch(['/', ''], (req, res) => {
    try {
      const data = preferencesStore.updatePreferences(req.body || {}, getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.patch(['/appearance', '/appearance/'], (req, res) => {
    try {
      const data = preferencesStore.updatePreferences(
        req.body || {},
        getActorId(req),
        ['theme', 'layout_density', 'sidebar_collapsed', 'reduced_motion']
      );
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.patch(['/locale', '/locale/'], (req, res) => {
    try {
      const data = preferencesStore.updatePreferences(
        req.body || {},
        getActorId(req),
        ['timezone', 'language', 'date_format', 'time_format']
      );
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.get(['/workspace', '/workspace/'], (req, res) => {
    try {
      const data = preferencesStore.getUserWorkspace(getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.patch(['/workspace', '/workspace/'], (req, res) => {
    try {
      const data = preferencesStore.updateUserWorkspace(req.body || {}, getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.post(['/workspace/pin', '/workspace/pin/'], (req, res) => {
    try {
      const data = preferencesStore.pinProject(req.body?.project_id, getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.delete(['/workspace/pin/:projectId', '/workspace/pin/:projectId/'], (req, res) => {
    try {
      const data = preferencesStore.unpinProject(req.params.projectId, getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  router.post(['/workspace/recent', '/workspace/recent/'], (req, res) => {
    try {
      const data = preferencesStore.recordRecentWorkspaceItem(req.body || {}, getActorId(req));
      return res.status(200).json(data);
    } catch (err) {
      return handleError(res, err);
    }
  });

  return router;
}

export function mountOrganizationSettingsRoutes(app, preferencesStore) {
  app.get(
    ['/api/organizations/:id/settings', '/api/organizations/:id/settings/'],
    (req, res) => {
      try {
        assertRequestOrgAccess(req, req.params.id);
        const data = preferencesStore.getOrganizationSettings(req.params.id, getActorId(req));
        return res.status(200).json(data);
      } catch (err) {
        return handleError(res, err);
      }
    }
  );

  app.patch(
    ['/api/organizations/:id/settings', '/api/organizations/:id/settings/'],
    (req, res) => {
      try {
        if (req.user?.is_demo) {
          throw new ApiError(403, 'Demo accounts cannot modify system-wide organization settings.');
        }
        assertRequestOrgAccess(req, req.params.id);
        const data = preferencesStore.updateOrganizationSettings(
          req.params.id,
          req.body || {},
          getActorId(req)
        );
        return res.status(200).json(data);
      } catch (err) {
        return handleError(res, err);
      }
    }
  );

  app.get(
    ['/api/organizations/:id/logo', '/api/organizations/:id/logo/'],
    (req, res) => {
      try {
        const { filePath, mime } = preferencesStore.getOrganizationLogo(req.params.id);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.sendFile(filePath);
      } catch (err) {
        return handleError(res, err);
      }
    }
  );

  app.post(
    ['/api/organizations/:id/logo', '/api/organizations/:id/logo/'],
    express.json({ limit: '5mb' }),
    async (req, res) => {
      try {
        assertRequestOrgAccess(req, req.params.id);
        const fileInfo = await extractUploadedImage(req, ['logo', 'file']);
        const data = preferencesStore.uploadOrganizationLogo(
          req.params.id,
          fileInfo,
          getActorId(req)
        );
        return res.status(200).json(data);
      } catch (err) {
        return handleError(res, err);
      }
    }
  );

  app.delete(
    ['/api/organizations/:id/logo', '/api/organizations/:id/logo/'],
    (req, res) => {
      try {
        assertRequestOrgAccess(req, req.params.id);
        const data = preferencesStore.deleteOrganizationLogo(req.params.id, getActorId(req));
        return res.status(200).json(data);
      } catch (err) {
        return handleError(res, err);
      }
    }
  );
}
