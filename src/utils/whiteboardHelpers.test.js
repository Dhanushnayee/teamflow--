import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_ZOOM,
  MAX_ZOOM,
  clampZoom,
  screenToWorld,
  worldToScreen,
  zoomViewportAtPoint,
  getObjectsBounds,
  computeFitViewport,
  getConnectorEndpoints,
  normalizeRect,
  rectsIntersect,
  applyRemoteObjectUpsert,
  applyRemoteObjectDelete,
  createHistoryStack,
  pushHistory,
  undoHistory,
  redoHistory,
  escapeSvgText,
  buildClientSvgExport,
} from './whiteboardHelpers.js';

test('clampZoom enforces min and max bounds and handles invalid input', () => {
  assert.equal(clampZoom(0.01), MIN_ZOOM);
  assert.equal(clampZoom(99), MAX_ZOOM);
  assert.equal(clampZoom(1.5), 1.5);
  assert.equal(clampZoom(NaN), 1);
  assert.equal(clampZoom('bad'), 1);
});

test('screenToWorld and worldToScreen are accurate inverses', () => {
  const viewport = { x: 120, y: -45, zoom: 1.5 };
  const world = { x: 240, y: 180 };
  const screen = worldToScreen(world, viewport);
  const back = screenToWorld(screen, viewport);
  assert.ok(Math.abs(back.x - world.x) < 1e-6);
  assert.ok(Math.abs(back.y - world.y) < 1e-6);
});

test('zoomViewportAtPoint preserves world coordinate under cursor', () => {
  const viewport = { x: 50, y: 80, zoom: 1 };
  const pointer = { x: 400, y: 300 };
  const before = screenToWorld(pointer, viewport);
  const zoomedIn = zoomViewportAtPoint(viewport, pointer, -100);
  const after = screenToWorld(pointer, zoomedIn);
  assert.ok(zoomedIn.zoom > viewport.zoom);
  assert.ok(Math.abs(before.x - after.x) < 0.2);
  assert.ok(Math.abs(before.y - after.y) < 0.2);
});

test('computeFitViewport centers shapes inside viewport safely', () => {
  const empty = computeFitViewport([], 1000, 700);
  assert.deepEqual(empty, { x: 0, y: 0, zoom: 1 });

  const objects = [
    { id: 'a', type: 'rect', x: 0, y: 0, width: 200, height: 100 },
    { id: 'b', type: 'rect', x: 800, y: 500, width: 200, height: 100 },
  ];
  const fit = computeFitViewport(objects, 1000, 700, 60);
  assert.ok(fit.zoom >= MIN_ZOOM && fit.zoom <= 1.35);
  const centerWorld = { x: 500, y: 300 };
  const centerScreen = worldToScreen(centerWorld, fit);
  assert.ok(Math.abs(centerScreen.x - 500) < 1);
  assert.ok(Math.abs(centerScreen.y - 350) < 1);
});

test('getConnectorEndpoints snaps to horizontal or vertical faces', () => {
  const map = new Map([
    ['s', { id: 's', type: 'rect', x: 0, y: 0, width: 100, height: 60 }],
    ['h', { id: 'h', type: 'rect', x: 300, y: 0, width: 100, height: 60 }],
    ['v', { id: 'v', type: 'rect', x: 0, y: 240, width: 100, height: 60 }],
  ]);

  const horiz = getConnectorEndpoints({ data: { fromId: 's', toId: 'h' } }, map);
  assert.equal(horiz.x1, 100);
  assert.equal(horiz.x2, 300);

  const vert = getConnectorEndpoints({ data: { fromId: 's', toId: 'v' } }, map);
  assert.equal(vert.y1, 60);
  assert.equal(vert.y2, 240);

  assert.equal(getConnectorEndpoints({ data: { fromId: 'missing', toId: 'h' } }, map), null);
});

test('normalizeRect and rectsIntersect handle negative drag coordinates', () => {
  const r = normalizeRect(100, 200, 40, 80);
  assert.deepEqual(r, { x: 40, y: 80, width: 60, height: 120 });
  assert.equal(rectsIntersect(r, { x: 50, y: 100, width: 20, height: 20 }), true);
  assert.equal(rectsIntersect(r, { x: 300, y: 300, width: 20, height: 20 }), false);
});

test('applyRemoteObjectUpsert and Delete are idempotent and protect active selection', () => {
  const base = [
    { id: 'n1', type: 'rect', x: 0, y: 0, width: 100, height: 50, data: { text: 'Node 1' } },
    { id: 'n2', type: 'rect', x: 200, y: 0, width: 100, height: 50, data: { text: 'Node 2' } },
    { id: 'c1', type: 'connector', data: { fromId: 'n1', toId: 'n2' } },
  ];

  // Upsert new object twice -> still single entry
  const incoming = { id: 'n3', type: 'sticky', x: 10, y: 10, width: 150, height: 150, data: { text: 'Hi' } };
  const once = applyRemoteObjectUpsert(base, incoming);
  const twice = applyRemoteObjectUpsert(once, incoming);
  assert.equal(twice.length, 4);

  // Selected object is protected from remote jump
  const selected = new Set(['n1']);
  const skipped = applyRemoteObjectUpsert(twice, { id: 'n1', x: 999, y: 999 }, selected);
  assert.equal(skipped.find((o) => o.id === 'n1').x, 0);

  // Deleting n1 also removes dangling connector c1
  const deleted = applyRemoteObjectDelete(twice, 'n1');
  assert.equal(deleted.some((o) => o.id === 'n1'), false);
  assert.equal(deleted.some((o) => o.id === 'c1'), false);
  assert.equal(deleted.length, 2);
});

test('undo/redo history stack supports branching edits cleanly', () => {
  let stack = createHistoryStack([{ id: '1', type: 'rect', data: { text: 'A' } }]);
  stack = pushHistory(stack, [{ id: '1', type: 'rect', data: { text: 'B' } }]);
  stack = pushHistory(stack, [{ id: '1', type: 'rect', data: { text: 'C' } }]);

  assert.equal(stack.present[0].data.text, 'C');
  stack = undoHistory(stack);
  assert.equal(stack.present[0].data.text, 'B');
  stack = undoHistory(stack);
  assert.equal(stack.present[0].data.text, 'A');
  stack = redoHistory(stack);
  assert.equal(stack.present[0].data.text, 'B');

  // New push clears future branch
  stack = pushHistory(stack, [{ id: '1', type: 'rect', data: { text: 'D' } }]);
  assert.equal(stack.future.length, 0);
  assert.equal(stack.present[0].data.text, 'D');
});

test('buildClientSvgExport escapes XML and handles large boards (500+ objects) quickly', () => {
  assert.equal(escapeSvgText('<script>"&\'</script>'), '&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;');
  const unsafe = buildClientSvgExport('Board <XSS>', [
    { id: 'x1', type: 'rect', x: 0, y: 0, width: 120, height: 60, data: { text: '<img src=x onerror=alert(1)>' } },
  ]);
  assert.ok(!unsafe.includes('<script'));
  assert.ok(!unsafe.includes('<img'));
  assert.ok(unsafe.includes('&lt;img src=x onerror=alert(1)&gt;'));

  const large = Array.from({ length: 550 }, (_, i) => ({
    id: `obj-${i}`,
    type: i % 3 === 0 ? 'sticky' : 'rect',
    x: (i % 25) * 180,
    y: Math.floor(i / 25) * 120,
    width: 140,
    height: 80,
    z_index: i,
    data: { text: `Node ${i}`, fill: '#dbeafe', stroke: '#2563eb' },
  }));
  const bounds = getObjectsBounds(large);
  assert.ok(bounds.width > 4000);
  const start = Date.now();
  const svg = buildClientSvgExport('Large Board', large);
  const elapsed = Date.now() - start;
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.endsWith('</svg>'));
  assert.ok(elapsed < 1000, `Expected SVG export under 1s, took ${elapsed}ms`);
});
