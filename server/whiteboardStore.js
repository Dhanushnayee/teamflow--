import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './organizationsStore.js';
import { WHITEBOARD_TEMPLATES, cloneTemplateObjects } from './whiteboardTemplates.js';
import { renderBoardToSvg } from './whiteboardExport.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_FILE = path.resolve(__dirname, '..', 'data', 'whiteboards.store.json');
const DEFAULT_ASSETS_DIR = path.resolve(__dirname, '..', 'data', 'whiteboard_assets');

export const WHITEBOARD_VISIBILITIES = ['private', 'team', 'project', 'organization'];
export const WHITEBOARD_ROLES = ['owner', 'editor', 'viewer'];
export const WHITEBOARD_BACKGROUNDS = ['dots', 'grid', 'blank'];
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;
export const ALLOWED_ASSET_MIMES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const ADMIN_ROLES = new Set(['super_admin', 'organization_owner', 'organization_admin']);
const SAFE_OBJ_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const ALLOWED_OBJ_TYPES = new Set([
  'rect',
  'circle',
  'diamond',
  'triangle',
  'cylinder',
  'cloud',
  'uml_class',
  'sticky',
  'text',
  'line',
  'arrow',
  'pen',
  'connector',
  'image',
]);

function sanitizeObject(item, fallbackIndex = 0) {
  if (!item || typeof item !== 'object') return null;
  const rawId = String(item.id || `obj-${crypto.randomBytes(5).toString('hex')}`).trim();
  const id = SAFE_OBJ_ID.test(rawId) ? rawId : `obj-${crypto.randomBytes(5).toString('hex')}`;
  const rawType = String(item.type || 'rect').trim().toLowerCase();
  const type = ALLOWED_OBJ_TYPES.has(rawType) ? rawType : 'rect';
  const rawData = item.data && typeof item.data === 'object' ? { ...item.data } : {};

  // Block dangerous image URL schemes
  if (type === 'image' && rawData.src !== undefined) {
    const src = String(rawData.src || '').trim();
    const isSafe =
      src.startsWith('/api/whiteboards/') ||
      src.startsWith('https://') ||
      src.startsWith('http://') ||
      src.startsWith('data:image/png;base64,') ||
      src.startsWith('data:image/jpeg;base64,') ||
      src.startsWith('data:image/webp;base64,') ||
      src.startsWith('data:image/gif;base64,');
    if (!isSafe) {
      rawData.src = '';
    }
  }

  return {
    id,
    type,
    x: Number.isFinite(Number(item.x)) ? Number(item.x) : 0,
    y: Number.isFinite(Number(item.y)) ? Number(item.y) : 0,
    width: Number.isFinite(Number(item.width)) ? Math.max(0, Number(item.width)) : 0,
    height: Number.isFinite(Number(item.height)) ? Math.max(0, Number(item.height)) : 0,
    rotation: Number.isFinite(Number(item.rotation)) ? Number(item.rotation) : 0,
    z_index: Number.isFinite(Number(item.z_index)) ? Math.round(Number(item.z_index)) : fallbackIndex,
    groupId: String(item.groupId || '').slice(0, 64),
    locked: Boolean(item.locked),
    data: rawData,
    version: Math.max(1, Number(item.version) || 1),
    updated_at: item.updated_at || new Date().toISOString(),
  };
}

function buildSeedState() {
  const now = new Date().toISOString();
  const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString();

  const b1Objs = cloneTemplateObjects('system-architecture');
  const b2Objs = cloneTemplateObjects('sprint-retrospective');
  const b3Objs = cloneTemplateObjects('erd-schema');
  const b4Objs = cloneTemplateObjects('sequence-diagram');

  const boards = [
    {
      id: 1,
      organization: 1,
      team: 1,
      project: 1,
      owner: 1,
      title: 'Platform System Architecture',
      description: 'Core TeamFlow web, REST API, WebSocket hub, and MySQL 8.0 topology.',
      visibility: 'organization',
      category: 'Architecture',
      background: 'dots',
      viewport: { x: 40, y: 20, zoom: 1 },
      objects: b1Objs,
      thumbnail_svg: renderBoardToSvg({ title: 'Platform System Architecture' }, b1Objs, { thumbnail: true }),
      revision: 3,
      is_archived: false,
      favorite_member_ids: [1, 7],
      last_opened_at: hoursAgo(1),
      created_at: hoursAgo(72),
      updated_at: hoursAgo(1),
    },
    {
      id: 2,
      organization: 1,
      team: 1,
      project: 1,
      owner: 7,
      title: 'Sprint 14 Retrospective',
      description: 'Team retro notes covering delivery wins, bottlenecks, and action items.',
      visibility: 'organization',
      category: 'Agile',
      background: 'dots',
      viewport: { x: 20, y: 20, zoom: 1 },
      objects: b2Objs,
      thumbnail_svg: renderBoardToSvg({ title: 'Sprint 14 Retrospective' }, b2Objs, { thumbnail: true }),
      revision: 2,
      is_archived: false,
      favorite_member_ids: [7],
      last_opened_at: hoursAgo(4),
      created_at: hoursAgo(48),
      updated_at: hoursAgo(4),
    },
    {
      id: 3,
      organization: 1,
      team: 2,
      project: 2,
      owner: 1,
      title: 'Core Database ER Schema',
      description: 'Normalized MySQL relational diagram for organizations, projects, and tasks.',
      visibility: 'team',
      category: 'Database',
      background: 'grid',
      viewport: { x: 20, y: 20, zoom: 1 },
      objects: b3Objs,
      thumbnail_svg: renderBoardToSvg({ title: 'Core Database ER Schema' }, b3Objs, { thumbnail: true }),
      revision: 1,
      is_archived: false,
      favorite_member_ids: [1],
      last_opened_at: hoursAgo(10),
      created_at: hoursAgo(96),
      updated_at: hoursAgo(10),
    },
    {
      id: 4,
      organization: 1,
      team: 1,
      project: 1,
      owner: 5,
      title: 'Auth Flow Sequence Diagram',
      description: 'Private draft mapping JWT access tokens and HttpOnly cookie refresh rotation.',
      visibility: 'private',
      category: 'Sequence',
      background: 'grid',
      viewport: { x: 0, y: 0, zoom: 1 },
      objects: b4Objs,
      thumbnail_svg: renderBoardToSvg({ title: 'Auth Flow Sequence Diagram' }, b4Objs, { thumbnail: true }),
      revision: 1,
      is_archived: false,
      favorite_member_ids: [5],
      last_opened_at: hoursAgo(2),
      created_at: hoursAgo(24),
      updated_at: hoursAgo(2),
    },
  ];

  return {
    nextBoardId: 5,
    nextCollabId: 3,
    nextVersionId: 2,
    nextAssetId: 1,
    boards,
    collaborators: [
      { id: 1, board_id: 4, member_id: 1, role: 'editor', added_by: 5, created_at: now },
      { id: 2, board_id: 1, member_id: 5, role: 'editor', added_by: 1, created_at: now },
    ],
    versions: [
      {
        id: 1,
        board_id: 1,
        version_number: 1,
        label: 'Initial architecture blueprint',
        objects_snapshot: b1Objs,
        viewport_snapshot: { x: 40, y: 20, zoom: 1 },
        created_by: 1,
        created_at: hoursAgo(72),
      },
    ],
    assets: [],
  };
}

export function createWhiteboardStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  dataFilePath = DEFAULT_DATA_FILE,
  assetsDirPath = DEFAULT_ASSETS_DIR
) {
  let state;
  const resolvedAssetsDir = path.resolve(assetsDirPath);

  function load() {
    try {
      if (fs.existsSync(dataFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(dataFilePath, 'utf8'));
        if (parsed && Array.isArray(parsed.boards)) {
          state = parsed;
          return;
        }
      }
    } catch {
      // Fallback to seed state if corrupted
    }
    state = buildSeedState();
    save();
  }

  function save() {
    const dir = path.dirname(dataFilePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${dataFilePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, dataFilePath);
  }

  load();

  function getActor(actorId) {
    const member = organizationsStore.getRawMembershipById(Number(actorId));
    if (!member) throw new ApiError(401, 'Authenticated organization membership not found.');
    if (member.status && member.status !== 'active') {
      throw new ApiError(403, 'Inactive organization members cannot access whiteboards.');
    }
    return member;
  }

  function isTeamMember(teamId, memberId) {
    if (!teamId) return false;
    try {
      const team = teamsStore.getTeam(teamId);
      if (!team) return false;
      if (Number(team.leader?.id ?? team.leader) === Number(memberId)) return true;
      return Array.isArray(team.members) && team.members.some((m) => Number(m.id ?? m.member ?? m.employee_id) === Number(memberId));
    } catch {
      return false;
    }
  }

  function isProjectMember(projectId, memberId) {
    if (!projectId) return false;
    try {
      const proj = projectsStore.getProject(projectId);
      if (!proj) return false;
      if (Number(proj.manager?.id ?? proj.manager) === Number(memberId)) return true;
      return Array.isArray(proj.members) && proj.members.some((m) => Number(m.id ?? m.employee ?? m.member_id) === Number(memberId));
    } catch {
      return false;
    }
  }

  function getBoardRole(board, actor) {
    if (!board || board.is_archived || !actor) return null;
    if (Number(board.organization) !== Number(actor.organization)) return null;
    if (Number(board.owner) === Number(actor.id)) return 'owner';
    if (ADMIN_ROLES.has(String(actor.role || '').toLowerCase())) return 'owner';

    const collab = state.collaborators.find(
      (c) => Number(c.board_id) === Number(board.id) && Number(c.member_id) === Number(actor.id)
    );
    if (collab) return collab.role;

    if (board.visibility === 'organization') return 'editor';
    if (board.visibility === 'team' && isTeamMember(board.team, actor.id)) return 'editor';
    if (board.visibility === 'project' && isProjectMember(board.project, actor.id)) return 'editor';
    return null;
  }

  function findBoardOrThrow(boardId) {
    const board = state.boards.find((b) => Number(b.id) === Number(boardId) && !b.is_archived);
    if (!board) throw new ApiError(404, 'Whiteboard not found.');
    return board;
  }

  function enrichCollaborator(collab) {
    const member = organizationsStore.getRawMembershipById(collab.member_id);
    return {
      id: collab.id,
      board_id: collab.board_id,
      member: collab.member_id,
      member_id: collab.member_id,
      role: collab.role,
      full_name: member?.full_name || 'Unknown Member',
      email: member?.email || '',
      job_title: member?.job_title || '',
      created_at: collab.created_at,
    };
  }

  function summarizeBoard(board, actor) {
    const owner = organizationsStore.getRawMembershipById(board.owner);
    let teamName = null;
    let projectName = null;
    if (board.team) {
      try { teamName = teamsStore.getTeam(board.team)?.name || null; } catch { teamName = null; }
    }
    if (board.project) {
      try { projectName = projectsStore.getProject(board.project)?.name || null; } catch { projectName = null; }
    }
    return {
      id: board.id,
      organization: board.organization,
      team: board.team || null,
      team_name: teamName,
      project: board.project || null,
      project_name: projectName,
      owner: board.owner,
      owner_name: owner?.full_name || 'Workspace Member',
      title: board.title,
      description: board.description || '',
      visibility: board.visibility,
      category: board.category || 'general',
      background: board.background || 'dots',
      thumbnail_svg: board.thumbnail_svg || '',
      revision: board.revision || 1,
      object_count: Array.isArray(board.objects) ? board.objects.length : 0,
      collaborator_count: state.collaborators.filter((c) => Number(c.board_id) === Number(board.id)).length,
      favorite_member_ids: Array.isArray(board.favorite_member_ids) ? board.favorite_member_ids : [],
      is_favorite: actor ? (board.favorite_member_ids || []).includes(Number(actor.id)) : false,
      my_role: actor ? getBoardRole(board, actor) : null,
      last_opened_at: board.last_opened_at || board.updated_at,
      created_at: board.created_at,
      updated_at: board.updated_at,
    };
  }

  function detailBoard(board, actor) {
    return {
      ...summarizeBoard(board, actor),
      viewport: board.viewport || { x: 0, y: 0, zoom: 1 },
      objects: (board.objects || []).slice().sort((a, b) => (a.z_index || 0) - (b.z_index || 0)),
      collaborators: state.collaborators
        .filter((c) => Number(c.board_id) === Number(board.id))
        .map(enrichCollaborator),
    };
  }

  function assertBoardAccess(boardId, actorId, requiredLevel = 'view') {
    const actor = getActor(actorId);
    const board = state.boards.find((b) => Number(b.id) === Number(boardId) && !b.is_archived);
    if (!board) throw new ApiError(404, 'Whiteboard not found.');
    const role = getBoardRole(board, actor);
    if (!role) {
      throw new ApiError(403, 'You do not have permission to access this whiteboard.');
    }
    if (requiredLevel === 'edit' && role === 'viewer') {
      throw new ApiError(403, 'You have view-only access to this whiteboard.');
    }
    if (requiredLevel === 'owner' && role !== 'owner') {
      throw new ApiError(403, 'Only the board owner or organization admin can perform this action.');
    }
    return { board, actor, role };
  }

  function resolveScopedLinks(orgId, teamId, projectId) {
    let resolvedTeam = null;
    let resolvedProject = null;
    if (teamId !== null && teamId !== undefined && teamId !== '') {
      const tid = Number(teamId);
      const t = teamsStore.getRawTeamById(tid);
      if (!t || Number(t.organization) !== Number(orgId)) {
        throw new ApiError(400, 'Selected team does not belong to this organization.');
      }
      resolvedTeam = tid;
    }
    if (projectId !== null && projectId !== undefined && projectId !== '') {
      const pid = Number(projectId);
      const p = projectsStore.getRawProjectById(pid);
      if (!p || Number(p.organization) !== Number(orgId)) {
        throw new ApiError(400, 'Selected project does not belong to this organization.');
      }
      resolvedProject = pid;
    }
    return { resolvedTeam, resolvedProject };
  }

  return {
    getBoardAccessForWs(boardId, actorId) {
      try {
        const { board, actor, role } = assertBoardAccess(boardId, actorId, 'view');
        return { allowed: true, board, actor, role };
      } catch (err) {
        return { allowed: false, status: err.status || 403, message: err.message };
      }
    },

    listTemplates() {
      return { count: WHITEBOARD_TEMPLATES.length, results: WHITEBOARD_TEMPLATES };
    },

    listBoards(filters = {}, actorId) {
      const actor = getActor(actorId);
      if (filters.organization && Number(filters.organization) !== Number(actor.organization)) {
        throw new ApiError(403, 'Cross-organization board access is forbidden.');
      }
      let rows = state.boards
        .filter((b) => !b.is_archived && getBoardRole(b, actor) !== null);

      const scope = String(filters.scope || 'all').toLowerCase();
      if (scope === 'mine') {
        rows = rows.filter((b) => Number(b.owner) === Number(actor.id));
      } else if (scope === 'shared') {
        rows = rows.filter((b) => Number(b.owner) !== Number(actor.id));
      } else if (scope === 'favorites') {
        rows = rows.filter((b) => (b.favorite_member_ids || []).includes(Number(actor.id)));
      }

      const search = String(filters.search || '').trim().toLowerCase();
      if (search) {
        rows = rows.filter((b) =>
          `${b.title} ${b.description || ''} ${b.category || ''}`.toLowerCase().includes(search)
        );
      }
      if (filters.visibility && WHITEBOARD_VISIBILITIES.includes(filters.visibility)) {
        rows = rows.filter((b) => b.visibility === filters.visibility);
      }
      if (filters.team) {
        rows = rows.filter((b) => Number(b.team) === Number(filters.team));
      }
      if (filters.project) {
        rows = rows.filter((b) => Number(b.project) === Number(filters.project));
      }

      rows.sort((a, b) => {
        if (scope === 'recent') {
          return String(b.last_opened_at || b.updated_at).localeCompare(String(a.last_opened_at || a.updated_at));
        }
        return String(b.updated_at).localeCompare(String(a.updated_at));
      });

      const results = rows.map((b) => summarizeBoard(b, actor));
      return { count: results.length, results };
    },

    getBoard(boardId, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'view');
      board.last_opened_at = new Date().toISOString();
      save();
      return detailBoard(board, actor);
    },

    createBoard(payload = {}, actorId) {
      const actor = getActor(actorId);
      if (payload.organization && Number(payload.organization) !== Number(actor.organization)) {
        throw new ApiError(403, 'Cannot create a whiteboard in another organization.');
      }
      const title = String(payload.title || '').trim();
      if (title.length < 2) throw new ApiError(400, 'Board title must be at least 2 characters.');
      const visibility = payload.visibility || 'organization';
      if (!WHITEBOARD_VISIBILITIES.includes(visibility)) {
        throw new ApiError(400, 'Invalid visibility option.');
      }
      const background = WHITEBOARD_BACKGROUNDS.includes(payload.background) ? payload.background : 'dots';
      const { resolvedTeam, resolvedProject } = resolveScopedLinks(
        actor.organization,
        payload.team,
        payload.project
      );

      const objects = payload.template_slug
        ? cloneTemplateObjects(payload.template_slug)
        : Array.isArray(payload.objects)
          ? payload.objects.map((o, i) => sanitizeObject(o, i)).filter(Boolean)
          : [];

      const now = new Date().toISOString();
      const tpl = payload.template_slug
        ? WHITEBOARD_TEMPLATES.find((t) => t.slug === payload.template_slug)
        : null;

      const board = {
        id: state.nextBoardId++,
        organization: actor.organization,
        team: resolvedTeam,
        project: resolvedProject,
        owner: actor.id,
        title: title.slice(0, 180),
        description: String(payload.description || tpl?.description || '').trim().slice(0, 1000),
        visibility,
        category: String(payload.category || tpl?.category || 'General').trim().slice(0, 64),
        background,
        viewport: { x: 40, y: 20, zoom: 1 },
        objects,
        thumbnail_svg: renderBoardToSvg({ title }, objects, { thumbnail: true }),
        revision: 1,
        is_archived: false,
        favorite_member_ids: [],
        last_opened_at: now,
        created_at: now,
        updated_at: now,
      };
      state.boards.unshift(board);
      save();
      return detailBoard(board, actor);
    },

    updateBoard(boardId, payload = {}, actorId) {
      const { board, actor, role } = assertBoardAccess(boardId, actorId, 'edit');
      if (payload.title !== undefined) {
        const title = String(payload.title || '').trim();
        if (title.length < 2) throw new ApiError(400, 'Board title must be at least 2 characters.');
        board.title = title.slice(0, 180);
      }
      if (payload.description !== undefined) {
        board.description = String(payload.description || '').trim().slice(0, 1000);
      }
      if (payload.category !== undefined) {
        board.category = String(payload.category || 'General').trim().slice(0, 64);
      }
      if (payload.background !== undefined && WHITEBOARD_BACKGROUNDS.includes(payload.background)) {
        board.background = payload.background;
      }
      if (payload.visibility !== undefined || payload.team !== undefined || payload.project !== undefined) {
        if (role !== 'owner') {
          throw new ApiError(403, 'Only the board owner or admin can change sharing visibility.');
        }
        if (payload.visibility !== undefined) {
          if (!WHITEBOARD_VISIBILITIES.includes(payload.visibility)) {
            throw new ApiError(400, 'Invalid visibility option.');
          }
          board.visibility = payload.visibility;
        }
        if (payload.team !== undefined || payload.project !== undefined) {
          const { resolvedTeam, resolvedProject } = resolveScopedLinks(
            board.organization,
            payload.team !== undefined ? payload.team : board.team,
            payload.project !== undefined ? payload.project : board.project
          );
          board.team = resolvedTeam;
          board.project = resolvedProject;
        }
      }
      board.updated_at = new Date().toISOString();
      save();
      return detailBoard(board, actor);
    },

    deleteBoard(boardId, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'owner');
      board.is_archived = true;
      board.updated_at = new Date().toISOString();
      save();
      return { deleted: true, id: board.id };
    },

    duplicateBoard(boardId, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'view');
      const now = new Date().toISOString();
      const clonedObjects = (board.objects || []).map((o) => ({ ...o, data: { ...(o.data || {}) } }));
      const copy = {
        ...board,
        id: state.nextBoardId++,
        owner: actor.id,
        title: `${board.title} (Copy)`.slice(0, 180),
        objects: clonedObjects,
        viewport: { ...(board.viewport || { x: 0, y: 0, zoom: 1 }) },
        thumbnail_svg: renderBoardToSvg({ title: `${board.title} (Copy)` }, clonedObjects, { thumbnail: true }),
        revision: 1,
        favorite_member_ids: [],
        last_opened_at: now,
        created_at: now,
        updated_at: now,
      };
      state.boards.unshift(copy);
      save();
      return detailBoard(copy, actor);
    },

    toggleFavorite(boardId, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'view');
      const favs = new Set((board.favorite_member_ids || []).map(Number));
      let isFavorite;
      if (favs.has(Number(actor.id))) {
        favs.delete(Number(actor.id));
        isFavorite = false;
      } else {
        favs.add(Number(actor.id));
        isFavorite = true;
      }
      board.favorite_member_ids = Array.from(favs).sort((a, b) => a - b);
      save();
      return { is_favorite: isFavorite, favorite_member_ids: board.favorite_member_ids };
    },

    syncState(boardId, payload = {}, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'edit');
      if (!Array.isArray(payload.objects)) {
        throw new ApiError(400, 'objects must be an array.');
      }
      if (payload.objects.length > 2500) {
        throw new ApiError(400, 'Board exceeds maximum object limit (2500).');
      }
      // Optional optimistic concurrency guard
      if (
        payload.base_revision !== undefined &&
        payload.force !== true &&
        Number(payload.base_revision) < Number(board.revision)
      ) {
        throw new ApiError(409, 'This board was updated by another collaborator. Syncing latest version.', {
          revision: board.revision,
        });
      }
      const cleaned = payload.objects.map((o, i) => sanitizeObject(o, i)).filter(Boolean);
      board.objects = cleaned;
      if (payload.viewport && typeof payload.viewport === 'object') {
        board.viewport = {
          x: Number(payload.viewport.x) || 0,
          y: Number(payload.viewport.y) || 0,
          zoom: Math.min(Math.max(Number(payload.viewport.zoom) || 1, 0.1), 5),
        };
      }
      board.thumbnail_svg = renderBoardToSvg(board, cleaned, { thumbnail: true });
      board.revision = (Number(board.revision) || 0) + 1;
      board.updated_at = new Date().toISOString();
      save();
      return {
        status: 'saved',
        revision: board.revision,
        saved_at: board.updated_at,
        object_count: cleaned.length,
        thumbnail_svg: board.thumbnail_svg,
      };
    },

    upsertObject(boardId, rawObj, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'edit');
      const obj = sanitizeObject(rawObj, (board.objects || []).length);
      if (!obj) throw new ApiError(400, 'Invalid object payload.');
      const idx = board.objects.findIndex((o) => o.id === obj.id);
      if (idx >= 0) {
        obj.version = (Number(board.objects[idx].version) || 1) + 1;
        board.objects[idx] = obj;
      } else {
        board.objects.push(obj);
      }
      board.revision = (Number(board.revision) || 0) + 1;
      board.updated_at = new Date().toISOString();
      board.thumbnail_svg = renderBoardToSvg(board, board.objects, { thumbnail: true });
      save();
      return { object: obj, revision: board.revision };
    },

    deleteObject(boardId, objectId, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'edit');
      const oid = String(objectId || '').trim();
      const before = board.objects.length;
      board.objects = board.objects.filter((o) => o.id !== oid);
      if (board.objects.length !== before) {
        board.revision = (Number(board.revision) || 0) + 1;
        board.updated_at = new Date().toISOString();
        board.thumbnail_svg = renderBoardToSvg(board, board.objects, { thumbnail: true });
        save();
      }
      return { id: oid, deleted: true, revision: board.revision };
    },

    listCollaborators(boardId, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'view');
      const rows = state.collaborators
        .filter((c) => Number(c.board_id) === Number(board.id))
        .map(enrichCollaborator);
      return { count: rows.length, results: rows };
    },

    addCollaborator(boardId, payload = {}, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'owner');
      const memberId = Number(payload.member_id ?? payload.member);
      const target = organizationsStore.getRawMembershipById(memberId);
      if (!target || Number(target.organization) !== Number(board.organization)) {
        throw new ApiError(400, 'Collaborator must be an active member of this organization.');
      }
      const role = payload.role === 'viewer' ? 'viewer' : 'editor';
      let existing = state.collaborators.find(
        (c) => Number(c.board_id) === Number(board.id) && Number(c.member_id) === memberId
      );
      if (existing) {
        existing.role = role;
      } else {
        existing = {
          id: state.nextCollabId++,
          board_id: board.id,
          member_id: memberId,
          role,
          added_by: actor.id,
          created_at: new Date().toISOString(),
        };
        state.collaborators.push(existing);
      }
      save();
      return enrichCollaborator(existing);
    },

    removeCollaborator(boardId, collabId, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'owner');
      const before = state.collaborators.length;
      state.collaborators = state.collaborators.filter(
        (c) => !(Number(c.board_id) === Number(board.id) && Number(c.id) === Number(collabId))
      );
      if (state.collaborators.length === before) {
        throw new ApiError(404, 'Collaborator not found.');
      }
      save();
      return { deleted: true };
    },

    listVersions(boardId, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'view');
      const rows = state.versions
        .filter((v) => Number(v.board_id) === Number(board.id))
        .sort((a, b) => b.version_number - a.version_number)
        .slice(0, 50)
        .map((v) => {
          const creator = organizationsStore.getRawMembershipById(v.created_by);
          return {
            id: v.id,
            version_number: v.version_number,
            label: v.label,
            object_count: (v.objects_snapshot || []).length,
            created_by: v.created_by,
            created_by_name: creator?.full_name || 'System',
            created_at: v.created_at,
          };
        });
      return { count: rows.length, results: rows };
    },

    createVersion(boardId, payload = {}, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'edit');
      const existing = state.versions.filter((v) => Number(v.board_id) === Number(board.id));
      const nextNum = existing.reduce((max, v) => Math.max(max, v.version_number), 0) + 1;
      const version = {
        id: state.nextVersionId++,
        board_id: board.id,
        version_number: nextNum,
        label: String(payload.label || `Snapshot v${nextNum}`).trim().slice(0, 120),
        objects_snapshot: (board.objects || []).map((o) => ({ ...o, data: { ...(o.data || {}) } })),
        viewport_snapshot: { ...(board.viewport || { x: 0, y: 0, zoom: 1 }) },
        created_by: actor.id,
        created_at: new Date().toISOString(),
      };
      state.versions.push(version);
      save();
      return {
        id: version.id,
        version_number: version.version_number,
        label: version.label,
        object_count: version.objects_snapshot.length,
        created_by: actor.id,
        created_by_name: actor.full_name,
        created_at: version.created_at,
      };
    },

    restoreVersion(boardId, versionId, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'edit');
      const version = state.versions.find(
        (v) => Number(v.board_id) === Number(board.id) && Number(v.id) === Number(versionId)
      );
      if (!version) throw new ApiError(404, 'Version snapshot not found.');
      board.objects = (version.objects_snapshot || []).map((o) => ({ ...o, data: { ...(o.data || {}) } }));
      board.viewport = { ...(version.viewport_snapshot || board.viewport) };
      board.thumbnail_svg = renderBoardToSvg(board, board.objects, { thumbnail: true });
      board.revision = (Number(board.revision) || 0) + 1;
      board.updated_at = new Date().toISOString();
      save();
      return detailBoard(board, actor);
    },

    saveAsset(boardId, { filename, mimeType, buffer }, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'edit');
      const ext = ALLOWED_ASSET_MIMES[String(mimeType || '').toLowerCase()];
      if (!ext) {
        throw new ApiError(400, 'Only PNG, JPEG, WEBP, and GIF image assets are supported.');
      }
      if (!buffer || buffer.length === 0) {
        throw new ApiError(400, 'Uploaded image file is empty.');
      }
      if (buffer.length > MAX_ASSET_BYTES) {
        throw new ApiError(400, 'Image exceeds the 5 MB limit.');
      }
      fs.mkdirSync(resolvedAssetsDir, { recursive: true });
      const storedFilename = `${board.id}_${crypto.randomBytes(12).toString('hex')}${ext}`;
      const targetPath = path.resolve(resolvedAssetsDir, storedFilename);
      if (!targetPath.startsWith(resolvedAssetsDir + path.sep)) {
        throw new ApiError(400, 'Invalid asset storage path.');
      }
      fs.writeFileSync(targetPath, buffer);
      const asset = {
        id: state.nextAssetId++,
        board_id: board.id,
        original_filename: path.basename(String(filename || `image${ext}`)).slice(0, 220),
        stored_filename: storedFilename,
        mime_type: String(mimeType).toLowerCase(),
        size_bytes: buffer.length,
        uploaded_by: actor.id,
        created_at: new Date().toISOString(),
      };
      state.assets.push(asset);
      save();
      return {
        id: asset.id,
        url: `/api/whiteboards/${board.id}/assets/${asset.id}/`,
        filename: asset.original_filename,
        mime_type: asset.mime_type,
        size_bytes: asset.size_bytes,
      };
    },

    getAssetFile(boardId, assetId, actorId) {
      const { board } = assertBoardAccess(boardId, actorId, 'view');
      const asset = state.assets.find(
        (a) => Number(a.board_id) === Number(board.id) && Number(a.id) === Number(assetId)
      );
      if (!asset) throw new ApiError(404, 'Asset not found.');
      const absPath = path.resolve(resolvedAssetsDir, asset.stored_filename);
      if (!absPath.startsWith(resolvedAssetsDir + path.sep) || !fs.existsSync(absPath)) {
        throw new ApiError(404, 'Stored asset missing.');
      }
      return { absPath, mimeType: asset.mime_type, filename: asset.original_filename };
    },

    getExportData(boardId, actorId) {
      const { board, actor } = assertBoardAccess(boardId, actorId, 'view');
      return { board: detailBoard(board, actor), rawBoard: board };
    },

    _internal: { findBoardOrThrow },
  };
}
