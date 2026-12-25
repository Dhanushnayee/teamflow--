/**
 * Pure helper utilities for TeamFlow Infinite Whiteboard:
 * geometry, coordinate math, undo/redo history, idempotent WS sync, SVG export, and diagram stencils.
 */

export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 4.0;
export const DEFAULT_GRID_SIZE = 28;
export const MAX_HISTORY_STEPS = 60;

export const STICKY_COLORS = [
  { name: 'Sunbeam', fill: '#fef08a', stroke: '#eab308' },
  { name: 'Mint', fill: '#bbf7d0', stroke: '#22c55e' },
  { name: 'Sky', fill: '#bfdbfe', stroke: '#3b82f6' },
  { name: 'Coral', fill: '#fecaca', stroke: '#ef4444' },
  { name: 'Lavender', fill: '#e9d5ff', stroke: '#a855f7' },
  { name: 'Peach', fill: '#fed7aa', stroke: '#f97316' },
  { name: 'Slate', fill: '#e2e8f0', stroke: '#64748b' },
];

export const SHAPE_PALETTE = [
  '#ffffff',
  '#f8fafc',
  '#dbeafe',
  '#e0e7ff',
  '#dcfce7',
  '#fef3c7',
  '#fee2e2',
  '#f3e8ff',
  '#0f172a',
];

export const STROKE_PALETTE = [
  '#0f172a',
  '#334155',
  '#2563eb',
  '#4f46e5',
  '#16a34a',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
];

export const VISIBILITY_LABELS = {
  private: 'Private',
  team: 'Team',
  project: 'Project',
  organization: 'Organization',
};

export const DIAGRAM_STENCILS = [
  { id: 'svc', label: 'Service Box', category: 'Architecture', type: 'rect', width: 170, height: 72, data: { text: 'Microservice', fill: '#dbeafe', stroke: '#2563eb', cornerRadius: 10, fontSize: 14, align: 'center' } },
  { id: 'db', label: 'Database', category: 'Database', type: 'cylinder', width: 140, height: 84, data: { text: 'MySQL 8.0', fill: '#fef3c7', stroke: '#d97706', fontSize: 13 } },
  { id: 'cache', label: 'Redis Cache', category: 'Database', type: 'cylinder', width: 140, height: 80, data: { text: 'Redis Cache', fill: '#fee2e2', stroke: '#dc2626', fontSize: 13 } },
  { id: 'uml', label: 'UML Class / Entity', category: 'UML', type: 'uml_class', width: 220, height: 156, data: { title: 'EntityName', attributes: '+ id: bigint\n+ name: string', methods: '+ save()\n+ delete()', fill: '#ffffff', stroke: '#1e293b', fontSize: 13 } },
  { id: 'decision', label: 'Decision', category: 'Flowcharts', type: 'diamond', width: 160, height: 112, data: { text: 'Condition?', fill: '#fef3c7', stroke: '#d97706', fontSize: 13, align: 'center' } },
  { id: 'process', label: 'Process Step', category: 'Flowcharts', type: 'rect', width: 160, height: 64, data: { text: 'Process', fill: '#dcfce7', stroke: '#16a34a', cornerRadius: 8, fontSize: 14, align: 'center' } },
  { id: 'actor', label: 'Client / Node', category: 'Network', type: 'circle', width: 120, height: 104, data: { text: 'Client', fill: '#e0f2fe', stroke: '#0284c7', fontSize: 13 } },
  { id: 'gateway', label: 'API Gateway', category: 'Architecture', type: 'rect', width: 165, height: 68, data: { text: 'API Gateway', fill: '#e0e7ff', stroke: '#4f46e5', cornerRadius: 8, fontSize: 14, align: 'center' } },
  { id: 'queue', label: 'Message Queue', category: 'Architecture', type: 'rect', width: 165, height: 58, data: { text: 'Celery / Queue', fill: '#f3e8ff', stroke: '#7c3aed', cornerRadius: 28, fontSize: 13, align: 'center' } },
  { id: 'triangle', label: 'Alert / Signal', category: 'Network', type: 'triangle', width: 110, height: 96, data: { text: '', fill: '#fee2e2', stroke: '#dc2626', fontSize: 13 } },
];

export function generateObjectId(prefix = 'obj') {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function clampZoom(zoom) {
  const val = Number(zoom);
  if (!Number.isFinite(val)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, val));
}

export function screenToWorld(point, viewport) {
  const zoom = clampZoom(viewport?.zoom ?? 1);
  return {
    x: (point.x - (viewport?.x || 0)) / zoom,
    y: (point.y - (viewport?.y || 0)) / zoom,
  };
}

export function worldToScreen(point, viewport) {
  const zoom = clampZoom(viewport?.zoom ?? 1);
  return {
    x: point.x * zoom + (viewport?.x || 0),
    y: point.y * zoom + (viewport?.y || 0),
  };
}

export function zoomViewportAtPoint(viewport, pointer, deltaY) {
  const oldZoom = clampZoom(viewport?.zoom ?? 1);
  const scaleFactor = deltaY < 0 ? 1.1 : 1 / 1.1;
  const newZoom = clampZoom(oldZoom * scaleFactor);
  const mouseWorld = {
    x: (pointer.x - (viewport?.x || 0)) / oldZoom,
    y: (pointer.y - (viewport?.y || 0)) / oldZoom,
  };
  return {
    zoom: Number(newZoom.toFixed(4)),
    x: pointer.x - mouseWorld.x * newZoom,
    y: pointer.y - mouseWorld.y * newZoom,
  };
}

export function getObjectsBounds(objects = []) {
  const drawable = objects.filter((o) => o && o.type !== 'connector');
  if (drawable.length === 0) {
    return { minX: 0, minY: 0, maxX: 900, maxY: 600, width: 900, height: 600 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const obj of drawable) {
    const x = Number(obj.x) || 0;
    const y = Number(obj.y) || 0;
    const w = Math.max(Number(obj.width) || 40, 20);
    const h = Math.max(Number(obj.height) || 40, 20);
    if (obj.type === 'pen' && Array.isArray(obj.data?.points) && obj.data.points.length >= 2) {
      for (let i = 0; i < obj.data.points.length - 1; i += 2) {
        const px = x + Number(obj.data.points[i]);
        const py = y + Number(obj.data.points[i + 1]);
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
      }
      continue;
    }
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + w);
    maxY = Math.max(maxY, y + h);
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(100, maxX - minX),
    height: Math.max(100, maxY - minY),
  };
}

export function computeFitViewport(objects, canvasWidth, canvasHeight, padding = 72) {
  const safeW = Math.max(canvasWidth || 800, 200);
  const safeH = Math.max(canvasHeight || 600, 200);
  if (!objects || objects.length === 0) {
    return { x: 0, y: 0, zoom: 1 };
  }
  const b = getObjectsBounds(objects);
  const availW = Math.max(safeW - padding * 2, 100);
  const availH = Math.max(safeH - padding * 2, 100);
  const zoom = clampZoom(Math.min(availW / b.width, availH / b.height, 1.35));
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  return {
    zoom: Number(zoom.toFixed(4)),
    x: safeW / 2 - cx * zoom,
    y: safeH / 2 - cy * zoom,
  };
}

export function getConnectorEndpoints(connector, objectMap) {
  const src = objectMap.get(connector?.data?.fromId);
  const dst = objectMap.get(connector?.data?.toId);
  if (!src || !dst) return null;

  const sCx = (Number(src.x) || 0) + (Number(src.width) || 120) / 2;
  const sCy = (Number(src.y) || 0) + (Number(src.height) || 60) / 2;
  const dCx = (Number(dst.x) || 0) + (Number(dst.width) || 120) / 2;
  const dCy = (Number(dst.y) || 0) + (Number(dst.height) || 60) / 2;

  const dx = dCx - sCx;
  const dy = dCy - sCy;

  if (Math.abs(dx) > Math.abs(dy)) {
    const startX = dx > 0 ? (Number(src.x) || 0) + (Number(src.width) || 120) : Number(src.x) || 0;
    const endX = dx > 0 ? Number(dst.x) || 0 : (Number(dst.x) || 0) + (Number(dst.width) || 120);
    return { x1: startX, y1: sCy, x2: endX, y2: dCy };
  }
  const startY = dy > 0 ? (Number(src.y) || 0) + (Number(src.height) || 60) : Number(src.y) || 0;
  const endY = dy > 0 ? Number(dst.y) || 0 : (Number(dst.y) || 0) + (Number(dst.height) || 60);
  return { x1: sCx, y1: startY, x2: dCx, y2: endY };
}

export function normalizeRect(x1, y1, x2, y2) {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export function rectsIntersect(a, b) {
  return !(
    a.x + a.width < b.x ||
    a.x > b.x + b.width ||
    a.y + a.height < b.y ||
    a.y > b.y + b.height
  );
}

/**
 * Idempotent upsert/delete helpers for real-time WebSocket reconciliation.
 */
export function applyRemoteObjectUpsert(objects, incoming, selectedIdsSet = null) {
  if (!incoming || !incoming.id) return objects;
  if (selectedIdsSet && selectedIdsSet.has(incoming.id)) {
    // Preserve actively dragged/selected local object to avoid jumpiness
    return objects;
  }
  const idx = objects.findIndex((o) => o.id === incoming.id);
  if (idx === -1) {
    return [...objects, incoming];
  }
  const next = objects.slice();
  next[idx] = { ...next[idx], ...incoming, data: { ...(incoming.data || next[idx].data || {}) } };
  return next;
}

export function applyRemoteObjectDelete(objects, objectId) {
  if (!objectId) return objects;
  return objects.filter((o) => o.id !== objectId && o.data?.fromId !== objectId && o.data?.toId !== objectId);
}

/**
 * Immutable snapshot undo/redo stack helper.
 */
export function createHistoryStack(initialObjects = []) {
  const clone = (list) => list.map((o) => ({ ...o, data: { ...(o.data || {}) } }));
  return {
    past: [],
    present: clone(initialObjects),
    future: [],
  };
}

export function pushHistory(stack, nextObjects) {
  const clone = (list) => list.map((o) => ({ ...o, data: { ...(o.data || {}) } }));
  const past = [...stack.past, stack.present].slice(-MAX_HISTORY_STEPS);
  return {
    past,
    present: clone(nextObjects),
    future: [],
  };
}

export function undoHistory(stack) {
  if (!stack.past.length) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future].slice(0, MAX_HISTORY_STEPS),
  };
}

export function redoHistory(stack) {
  if (!stack.future.length) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present].slice(-MAX_HISTORY_STEPS),
    present: next,
    future: stack.future.slice(1),
  };
}

export function escapeSvgText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildClientSvgExport(boardTitle, objects = []) {
  const bounds = getObjectsBounds(objects);
  const pad = 48;
  const minX = bounds.minX - pad;
  const minY = bounds.minY - pad;
  const width = Math.max(400, bounds.width + pad * 2);
  const height = Math.max(300, bounds.height + pad * 2);
  const byId = new Map(objects.map((o) => [o.id, o]));
  const sorted = [...objects].sort((a, b) => (Number(a.z_index) || 0) - (Number(b.z_index) || 0));

  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}" width="${Math.round(width)}" height="${Math.round(height)}" aria-label="${escapeSvgText(boardTitle)}">`,
    `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" fill="#f8fafc"/>`,
    `<defs><marker id="wb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/></marker></defs>`,
  ];

  for (const obj of sorted) {
    const d = obj.data || {};
    const x = Number(obj.x) || 0;
    const y = Number(obj.y) || 0;
    const w = Math.max(Number(obj.width) || 0, 1);
    const h = Math.max(Number(obj.height) || 0, 1);
    const fill = escapeSvgText(d.fill || '#ffffff');
    const stroke = escapeSvgText(d.stroke || '#334155');
    const text = escapeSvgText(d.text || d.title || '');
    if (obj.type === 'connector') {
      const ep = getConnectorEndpoints(obj, byId);
      if (ep) {
        out.push(`<line x1="${ep.x1.toFixed(1)}" y1="${ep.y1.toFixed(1)}" x2="${ep.x2.toFixed(1)}" y2="${ep.y2.toFixed(1)}" stroke="${stroke}" stroke-width="${Number(d.strokeWidth) || 2}" marker-end="url(#wb-arrow)"/>`);
      }
    } else if (obj.type === 'rect' || obj.type === 'sticky' || obj.type === 'uml_class') {
      out.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${Number(d.cornerRadius ?? 8)}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
      if (text) {
        out.push(`<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="13" fill="#0f172a">${text}</text>`);
      }
    } else if (obj.type === 'circle') {
      out.push(`<ellipse cx="${(x + w / 2).toFixed(1)}" cy="${(y + h / 2).toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
    } else if (obj.type === 'diamond') {
      const pts = `${(x + w / 2).toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${(y + h / 2).toFixed(1)} ${(x + w / 2).toFixed(1)},${(y + h).toFixed(1)} ${x.toFixed(1)},${(y + h / 2).toFixed(1)}`;
      out.push(`<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
    } else if (obj.type === 'text' && text) {
      out.push(`<text x="${x.toFixed(1)}" y="${(y + 18).toFixed(1)}" font-family="sans-serif" font-size="${Number(d.fontSize) || 16}" fill="${fill}">${text}</text>`);
    } else if ((obj.type === 'pen' || obj.type === 'line' || obj.type === 'arrow') && Array.isArray(d.points) && d.points.length >= 4) {
      const pts = [];
      for (let i = 0; i < d.points.length - 1; i += 2) {
        pts.push(`${(x + Number(d.points[i])).toFixed(1)},${(y + Number(d.points[i + 1])).toFixed(1)}`);
      }
      out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${Number(d.strokeWidth) || 2}" stroke-linecap="round"${obj.type === 'arrow' ? ' marker-end="url(#wb-arrow)"' : ''}/>`);
    }
  }
  out.push('</svg>');
  return out.join('\n');
}
