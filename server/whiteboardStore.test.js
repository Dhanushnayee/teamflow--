import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createWhiteboardStore } from './whiteboardStore.js';
import { renderBoardToPdfBuffer, renderBoardToSvg } from './whiteboardExport.js';

function createTestEnv() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-wb-'));
  const organizationsStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'));
  const org2 = organizationsStore.createOrganization({
    name: 'External Org',
    email: 'admin@external.example.com',
  });
  const teamsStore = createTeamsStore(organizationsStore, path.join(tmpDir, 'teams.json'));
  const projectsStore = createProjectsStore(organizationsStore, teamsStore, path.join(tmpDir, 'projects.json'));
  const storeFile = path.join(tmpDir, 'whiteboards.json');
  const assetsDir = path.join(tmpDir, 'assets');
  const wbStore = createWhiteboardStore(organizationsStore, teamsStore, projectsStore, storeFile, assetsDir);

  const org2Member = organizationsStore.createEmployee(org2.id, {
    employee_id: 'EXT-001',
    full_name: 'External Admin',
    email: 'member@external.example.com',
    role: 'employee',
    department: 'Operations',
    job_title: 'Analyst',
    joined_at: '2025-01-15',
  });
  return {
    tmpDir,
    storeFile,
    assetsDir,
    organizationsStore,
    teamsStore,
    projectsStore,
    wbStore,
    org2OwnerId: org2Member.id,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

test('lists all 9 built-in developer diagram templates and instantiates each cleanly', () => {
  const env = createTestEnv();
  try {
    const tplRes = env.wbStore.listTemplates();
    assert.equal(tplRes.count, 9);
    for (const tpl of tplRes.results) {
      const board = env.wbStore.createBoard(
        {
          title: `Test ${tpl.name}`,
          template_slug: tpl.slug,
          visibility: 'organization',
        },
        1
      );
      assert.ok(board.id > 0);
      assert.ok(board.objects.length >= 2, `Template ${tpl.slug} should include diagram objects`);
      assert.ok(board.thumbnail_svg.startsWith('<svg '));
    }
  } finally {
    env.cleanup();
  }
});

test('supports full board CRUD, scopes, search, duplicate, favorite, and soft delete', () => {
  const env = createTestEnv();
  try {
    const created = env.wbStore.createBoard(
      {
        title: 'API Gateway Topology',
        description: 'Routing and rate limiters',
        visibility: 'organization',
        category: 'Architecture',
        background: 'grid',
      },
      7
    );
    assert.equal(created.owner, 7);
    assert.equal(created.background, 'grid');

    const mine = env.wbStore.listBoards({ scope: 'mine', search: 'gateway' }, 7);
    assert.ok(mine.results.some((b) => b.id === created.id));

    const shared = env.wbStore.listBoards({ scope: 'shared', search: 'gateway' }, 5);
    assert.ok(shared.results.some((b) => b.id === created.id));

    const fav = env.wbStore.toggleFavorite(created.id, 7);
    assert.equal(fav.is_favorite, true);
    const favList = env.wbStore.listBoards({ scope: 'favorites' }, 7);
    assert.ok(favList.results.some((b) => b.id === created.id));

    const updated = env.wbStore.updateBoard(created.id, { title: 'API Gateway v2', thumbnail_svg: '<script>bad</script>' }, 7);
    assert.equal(updated.title, 'API Gateway v2');
    assert.ok(!updated.thumbnail_svg.includes('<script>'), 'Client-supplied SVG thumbnail must be ignored');

    const copy = env.wbStore.duplicateBoard(created.id, 5);
    assert.equal(copy.owner, 5);
    assert.match(copy.title, /\(Copy\)$/);

    const del = env.wbStore.deleteBoard(created.id, 7);
    assert.equal(del.deleted, true);
    assert.throws(() => env.wbStore.getBoard(created.id, 7), (err) => err.status === 404);
  } finally {
    env.cleanup();
  }
});

test('enforces private/viewer/owner/cross-org RBAC and blocks IDOR', () => {
  const env = createTestEnv();
  try {
    // Employee 5 creates a private board
    const priv = env.wbStore.createBoard(
      {
        title: 'Private Architecture Scratchpad',
        visibility: 'private',
      },
      5
    );

    // Uninvited manager 7 cannot view, edit, delete, or connect via WS
    assert.throws(() => env.wbStore.getBoard(priv.id, 7), (err) => err.status === 403);
    assert.throws(() => env.wbStore.syncState(priv.id, { objects: [] }, 7), (err) => err.status === 403);
    assert.throws(() => env.wbStore.deleteBoard(priv.id, 7), (err) => err.status === 403);
    const wsCheck = env.wbStore.getBoardAccessForWs(priv.id, 7);
    assert.equal(wsCheck.allowed, false);
    assert.equal(wsCheck.status, 403);

    // Share with manager 7 as viewer
    const viewerCollab = env.wbStore.addCollaborator(priv.id, { member_id: 7, role: 'viewer' }, 5);
    assert.equal(viewerCollab.role, 'viewer');

    // Viewer can read & connect WS as viewer, but cannot mutate or change visibility
    const viewed = env.wbStore.getBoard(priv.id, 7);
    assert.equal(viewed.my_role, 'viewer');
    assert.throws(() => env.wbStore.syncState(priv.id, { objects: [] }, 7), (err) => err.status === 403);
    assert.throws(() => env.wbStore.upsertObject(priv.id, { id: 'o1', type: 'rect' }, 7), (err) => err.status === 403);
    assert.throws(() => env.wbStore.updateBoard(priv.id, { visibility: 'organization' }, 7), (err) => err.status === 403);

    // Cross-org access denied if org2 member exists
    if (env.org2OwnerId) {
      assert.throws(() => env.wbStore.getBoard(1, env.org2OwnerId), (err) => err.status === 403);
      assert.throws(() => env.wbStore.listBoards({ organization: 1 }, env.org2OwnerId), (err) => err.status === 403);
    }

    // Owner removes collaborator -> access revoked again
    env.wbStore.removeCollaborator(priv.id, viewerCollab.id, 5);
    assert.throws(() => env.wbStore.getBoard(priv.id, 7), (err) => err.status === 403);
  } finally {
    env.cleanup();
  }
});

test('handles optimistic revision conflicts (409), snapshots, restore, and URL sanitization', () => {
  const env = createTestEnv();
  try {
    const board = env.wbStore.createBoard(
      {
        title: 'Sync Test Board',
        visibility: 'organization',
        objects: [
          {
            id: 'img-bad',
            type: 'image',
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            data: { src: 'javascript:alert(1)' },
          },
        ],
      },
      1
    );
    assert.equal(board.objects[0].data.src, '');

    const snap = env.wbStore.createVersion(board.id, { label: 'Before refactor' }, 1);
    assert.equal(snap.version_number, 1);

    const saved = env.wbStore.syncState(
      board.id,
      {
        base_revision: board.revision,
        objects: [{ id: 'r1', type: 'rect', x: 50, y: 60, width: 140, height: 70, data: { text: 'Updated' } }],
      },
      1
    );
    assert.equal(saved.revision, board.revision + 1);

    // Stale revision rejected with 409
    assert.throws(
      () => env.wbStore.syncState(board.id, { base_revision: 1, objects: [] }, 7),
      (err) => err.status === 409
    );

    const restored = env.wbStore.restoreVersion(board.id, snap.id, 1);
    assert.equal(restored.objects.length, 1);
    assert.equal(restored.objects[0].id, 'img-bad');
  } finally {
    env.cleanup();
  }
});

test('validates image asset MIME, size, and path confinement', () => {
  const env = createTestEnv();
  try {
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    const saved = env.wbStore.saveAsset(
      1,
      { filename: '../../evil.png', mimeType: 'image/png', buffer: png1x1 },
      1
    );
    assert.equal(saved.filename, 'evil.png');
    assert.match(saved.url, /^\/api\/whiteboards\/1\/assets\/\d+\/$/);

    const fileMeta = env.wbStore.getAssetFile(1, saved.id, 7);
    assert.ok(fileMeta.absPath.startsWith(path.resolve(env.assetsDir) + path.sep));
    assert.ok(fs.existsSync(fileMeta.absPath));

    assert.throws(
      () => env.wbStore.saveAsset(1, { filename: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') }, 1),
      (err) => err.status === 400
    );
    assert.throws(
      () => env.wbStore.saveAsset(1, { filename: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(6 * 1024 * 1024) }, 1),
      (err) => err.status === 400
    );
  } finally {
    env.cleanup();
  }
});

test('exports XSS-safe SVG and valid PDF buffer, and persists 500+ object boards', async () => {
  const env = createTestEnv();
  try {
    const largeObjs = Array.from({ length: 520 }, (_, i) => ({
      id: `node-${i}`,
      type: 'rect',
      x: (i % 20) * 160,
      y: Math.floor(i / 20) * 90,
      width: 120,
      height: 60,
      z_index: i,
      data: { text: i === 0 ? '<script>alert(1)</script>' : `Service ${i}`, fill: '#dbeafe', stroke: '#2563eb' },
    }));

    const board = env.wbStore.createBoard({ title: 'Large Scale Map', visibility: 'organization' }, 1);
    const synced = env.wbStore.syncState(board.id, { objects: largeObjs }, 1);
    assert.equal(synced.object_count, 520);

    // Reload from disk to verify persistence
    const reloadedStore = createWhiteboardStore(
      env.organizationsStore,
      env.teamsStore,
      env.projectsStore,
      env.storeFile,
      env.assetsDir
    );
    const reloaded = reloadedStore.getBoard(board.id, 1);
    assert.equal(reloaded.objects.length, 520);

    const svg = renderBoardToSvg(reloaded, reloaded.objects);
    assert.ok(!svg.includes('<script>'));
    assert.ok(svg.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

    const pdfBuf = await renderBoardToPdfBuffer(reloaded, reloaded.objects.slice(0, 25));
    assert.ok(Buffer.isBuffer(pdfBuf));
    assert.ok(pdfBuf.length > 500);
    assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');
  } finally {
    env.cleanup();
  }
});
