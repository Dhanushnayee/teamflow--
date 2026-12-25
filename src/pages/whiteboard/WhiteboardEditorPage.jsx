import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import WhiteboardTopBar from '../../components/whiteboard/WhiteboardTopBar.jsx';
import WhiteboardToolbar from '../../components/whiteboard/WhiteboardToolbar.jsx';
import WhiteboardCanvas from '../../components/whiteboard/WhiteboardCanvas.jsx';
import WhiteboardPropertiesPanel from '../../components/whiteboard/WhiteboardPropertiesPanel.jsx';
import WhiteboardMinimap from '../../components/whiteboard/WhiteboardMinimap.jsx';
import WhiteboardShareModal from '../../components/whiteboard/WhiteboardShareModal.jsx';
import WhiteboardHistoryModal from '../../components/whiteboard/WhiteboardHistoryModal.jsx';
import { useWhiteboardSocket } from '../../hooks/useWhiteboardSocket.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  downloadBoardExport,
  getWhiteboard,
  syncWhiteboardState,
  updateWhiteboard,
  uploadBoardImageAsset,
} from '../../services/whiteboardService.js';
import { getNetworkErrorMessage } from '../../services/api.js';
import {
  applyRemoteObjectDelete,
  applyRemoteObjectUpsert,
  buildClientSvgExport,
  clampZoom,
  computeFitViewport,
  createHistoryStack,
  generateObjectId,
  pushHistory,
  redoHistory,
  screenToWorld,
  undoHistory,
} from '../../utils/whiteboardHelpers.js';

const DRAFT_KEY_PREFIX = 'teamflow.wb.draft.';
const BACKGROUNDS = ['dots', 'grid', 'blank'];

export default function WhiteboardEditorPage() {
  const { boardId } = useParams();
  const { user, activeMembership } = useAuth();
  const actorId = activeMembership?.id || user?.membership_id || user?.id;

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const autosaveTimerRef = useRef(null);
  const revisionRef = useRef(1);
  const selectedIdsRef = useRef([]);
  const isRemoteSyncRef = useRef(false);

  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [history, setHistory] = useState(() => createHistoryStack([]));
  const [viewport, setViewport] = useState({ x: 40, y: 20, zoom: 1 });
  const [canvasSize, setCanvasSize] = useState({ width: 960, height: 640 });
  const [activeTool, setActiveTool] = useState('select');
  const [selectedIds, setSelectedIds] = useState([]);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const objects = history.present;
  const myRole = board?.my_role || 'viewer';
  const readOnly = myRole === 'viewer';

  useEffect(() => {
    selectedIdsRef.current = selectedIds;
  }, [selectedIds]);

  const showNotice = useCallback((msg) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? '' : prev)), 2600);
  }, []);

  // Load initial board from server (and recover any unsaved local draft)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getWhiteboard(boardId)
      .then((data) => {
        if (!active) return;
        setBoard(data);
        revisionRef.current = data.revision || 1;
        let initialObjects = Array.isArray(data.objects) ? data.objects : [];
        try {
          const rawDraft = window.localStorage.getItem(`${DRAFT_KEY_PREFIX}${boardId}`);
          if (rawDraft) {
            const draft = JSON.parse(rawDraft);
            if (draft && Number(draft.revision) >= Number(data.revision) && Array.isArray(draft.objects)) {
              initialObjects = draft.objects;
              setSaveStatus('unsaved');
            }
          }
        } catch {
          // Ignore storage issues
        }
        setHistory(createHistoryStack(initialObjects));
        if (data.viewport) {
          setViewport({
            x: Number(data.viewport.x) || 0,
            y: Number(data.viewport.y) || 0,
            zoom: clampZoom(data.viewport.zoom ?? 1),
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(getNetworkErrorMessage(err, 'Unable to load this whiteboard.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [boardId]);

  // Measure canvas container smoothly via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const updateSize = () => {
      setCanvasSize({ width: el.clientWidth || 800, height: el.clientHeight || 600 });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  // Handle incoming real-time WebSocket events (idempotent & loop-safe)
  const handleSocketEvent = useCallback((msg) => {
    if (!msg?.type) return;
    if (msg.type === 'object.created' || msg.type === 'object.updated') {
      isRemoteSyncRef.current = true;
      setHistory((prev) => ({
        ...prev,
        present: applyRemoteObjectUpsert(prev.present, msg.data, new Set(selectedIdsRef.current)),
      }));
      return;
    }
    if (msg.type === 'object.deleted' && msg.data?.id) {
      isRemoteSyncRef.current = true;
      setHistory((prev) => ({
        ...prev,
        present: applyRemoteObjectDelete(prev.present, msg.data.id),
      }));
      return;
    }
    if (msg.type === 'board.batch_sync' && Array.isArray(msg.data?.objects)) {
      isRemoteSyncRef.current = true;
      setHistory(createHistoryStack(msg.data.objects));
      if (msg.data.revision) revisionRef.current = msg.data.revision;
      setSaveStatus('saved');
      return;
    }
    if (msg.type === 'board.meta_updated' && msg.data) {
      setBoard((prev) => (prev ? { ...prev, ...msg.data } : prev));
      return;
    }
    if (msg.type === 'ack' && msg.revision) {
      revisionRef.current = Math.max(revisionRef.current, Number(msg.revision));
    }
  }, []);

  const { connectionState, onlineUsers, remoteCursors, sendMessage, emitCursor } =
    useWhiteboardSocket({
      boardId,
      actorId,
      enabled: Boolean(board) && !loading && !error,
      onEvent: handleSocketEvent,
    });

  // Debounced autosave to server + local draft safety net
  const scheduleAutosave = useCallback(
    (nextObjects, nextViewport = viewport) => {
      if (readOnly || !boardId) return;
      setSaveStatus('unsaved');
      try {
        window.localStorage.setItem(
          `${DRAFT_KEY_PREFIX}${boardId}`,
          JSON.stringify({ revision: revisionRef.current, objects: nextObjects, ts: Date.now() })
        );
      } catch {
        // Ignore quota errors
      }
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(async () => {
        setSaveStatus('saving');
        try {
          const res = await syncWhiteboardState(boardId, {
            objects: nextObjects,
            viewport: nextViewport,
            base_revision: revisionRef.current,
          });
          revisionRef.current = res.revision;
          setSaveStatus('saved');
          try {
            window.localStorage.removeItem(`${DRAFT_KEY_PREFIX}${boardId}`);
          } catch {
            // Ignore
          }
        } catch (err) {
          if (err?.response?.status === 409) {
            setSaveStatus('conflict');
            const latest = await getWhiteboard(boardId).catch(() => null);
            if (latest) {
              revisionRef.current = latest.revision;
              setHistory(createHistoryStack(latest.objects || []));
            }
          } else {
            setSaveStatus('offline');
          }
        }
      }, 650);
    },
    [boardId, readOnly, viewport]
  );

  // Flush unsaved draft on unmount
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const commitObjects = useCallback(
    (nextObjects, wsOps = []) => {
      if (readOnly) return;
      setHistory((prev) => pushHistory(prev, nextObjects));
      scheduleAutosave(nextObjects);
      if (!isRemoteSyncRef.current) {
        wsOps.forEach((op) => sendMessage(op));
      }
      isRemoteSyncRef.current = false;
    },
    [readOnly, scheduleAutosave, sendMessage]
  );

  const handleAddObject = useCallback(
    (obj) => {
      const next = [...objects, obj];
      commitObjects(next, [{ type: 'object.create', data: obj }]);
    },
    [objects, commitObjects]
  );

  const handleUpdateObject = useCallback(
    (updated) => {
      const next = objects.map((o) => (o.id === updated.id ? updated : o));
      commitObjects(next, [{ type: 'object.update', data: updated }]);
    },
    [objects, commitObjects]
  );

  const handleUpdateObjectsBatch = useCallback(
    (updates) => {
      const byId = new Map(updates.map((u) => [u.id, u]));
      const next = objects.map((o) => byId.get(o.id) || o);
      commitObjects(
        next,
        updates.map((u) => ({ type: 'object.update', data: u }))
      );
    },
    [objects, commitObjects]
  );

  const handleDeleteObject = useCallback(
    (id) => {
      const next = objects.filter((o) => o.id !== id && o.data?.fromId !== id && o.data?.toId !== id);
      commitObjects(next, [{ type: 'object.delete', data: { id } }]);
      setSelectedIds((prev) => prev.filter((sid) => sid !== id));
    },
    [objects, commitObjects]
  );

  const handleDeleteSelected = useCallback(() => {
    if (readOnly || selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    const next = objects.filter(
      (o) => !set.has(o.id) && !set.has(o.data?.fromId) && !set.has(o.data?.toId)
    );
    commitObjects(
      next,
      selectedIds.map((id) => ({ type: 'object.delete', data: { id } }))
    );
    setSelectedIds([]);
  }, [readOnly, selectedIds, objects, commitObjects]);

  const handleDuplicateSelected = useCallback(() => {
    if (readOnly || selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    const clones = objects
      .filter((o) => set.has(o.id) && o.type !== 'connector')
      .map((o) => ({
        ...o,
        id: generateObjectId(o.type),
        x: (Number(o.x) || 0) + 28,
        y: (Number(o.y) || 0) + 28,
        z_index: objects.length + 1,
        data: { ...(o.data || {}) },
      }));
    if (clones.length === 0) return;
    commitObjects(
      [...objects, ...clones],
      clones.map((c) => ({ type: 'object.create', data: c }))
    );
    setSelectedIds(clones.map((c) => c.id));
  }, [readOnly, selectedIds, objects, commitObjects]);

  const handleUpdateSelected = useCallback(
    (transformFn) => {
      if (readOnly || selectedIds.length === 0) return;
      const set = new Set(selectedIds);
      const updatedList = [];
      const next = objects.map((o) => {
        if (!set.has(o.id)) return o;
        const u = transformFn(o);
        updatedList.push(u);
        return u;
      });
      commitObjects(
        next,
        updatedList.map((u) => ({ type: 'object.update', data: u }))
      );
    },
    [readOnly, selectedIds, objects, commitObjects]
  );

  const handleBringToFront = useCallback(() => {
    const maxZ = objects.reduce((m, o) => Math.max(m, Number(o.z_index) || 0), 0);
    handleUpdateSelected((o) => ({ ...o, z_index: maxZ + 1 }));
  }, [objects, handleUpdateSelected]);

  const handleSendToBack = useCallback(() => {
    const minZ = objects.reduce((m, o) => Math.min(m, Number(o.z_index) || 0), 0);
    handleUpdateSelected((o) => ({ ...o, z_index: minZ - 1 }));
  }, [objects, handleUpdateSelected]);

  const handleGroupSelected = useCallback(() => {
    if (selectedIds.length < 2) return;
    const gid = generateObjectId('grp');
    handleUpdateSelected((o) => ({ ...o, groupId: gid }));
  }, [selectedIds.length, handleUpdateSelected]);

  const handleUngroupSelected = useCallback(() => {
    handleUpdateSelected((o) => ({ ...o, groupId: '' }));
  }, [handleUpdateSelected]);

  const handleUndo = useCallback(() => {
    if (readOnly || history.past.length === 0) return;
    const nextStack = undoHistory(history);
    setHistory(nextStack);
    scheduleAutosave(nextStack.present);
    sendMessage({ type: 'board.batch_sync', data: { objects: nextStack.present } });
  }, [readOnly, history, scheduleAutosave, sendMessage]);

  const handleRedo = useCallback(() => {
    if (readOnly || history.future.length === 0) return;
    const nextStack = redoHistory(history);
    setHistory(nextStack);
    scheduleAutosave(nextStack.present);
    sendMessage({ type: 'board.batch_sync', data: { objects: nextStack.present } });
  }, [readOnly, history, scheduleAutosave, sendMessage]);

  const handleZoomBy = useCallback(
    (factor) => {
      const cx = canvasSize.width / 2;
      const cy = canvasSize.height / 2;
      const nextZoom = clampZoom(viewport.zoom * factor);
      const worldCenter = screenToWorld({ x: cx, y: cy }, viewport);
      setViewport({
        zoom: Number(nextZoom.toFixed(4)),
        x: cx - worldCenter.x * nextZoom,
        y: cy - worldCenter.y * nextZoom,
      });
    },
    [canvasSize, viewport]
  );

  const handleFitScreen = useCallback(() => {
    setViewport(computeFitViewport(objects, canvasSize.width, canvasSize.height));
  }, [objects, canvasSize]);

  const handleResetZoom = useCallback(() => {
    setViewport({ x: 40, y: 20, zoom: 1 });
  }, []);

  const handlePanToWorld = useCallback(
    (wx, wy) => {
      setViewport((prev) => ({
        ...prev,
        x: canvasSize.width / 2 - wx * prev.zoom,
        y: canvasSize.height / 2 - wy * prev.zoom,
      }));
    },
    [canvasSize]
  );

  const handleRename = useCallback(
    async (newTitle) => {
      try {
        const updated = await updateWhiteboard(boardId, { title: newTitle });
        setBoard((prev) => (prev ? { ...prev, title: updated.title } : updated));
      } catch (err) {
        showNotice(getNetworkErrorMessage(err, 'Unable to rename board.'));
      }
    },
    [boardId, showNotice]
  );

  const handleCycleBackground = useCallback(async () => {
    const cur = board?.background || 'dots';
    const next = BACKGROUNDS[(BACKGROUNDS.indexOf(cur) + 1) % BACKGROUNDS.length];
    setBoard((prev) => (prev ? { ...prev, background: next } : prev));
    if (!readOnly) {
      updateWhiteboard(boardId, { background: next }).catch(() => {});
    }
  }, [board?.background, boardId, readOnly]);

  const handleUploadImage = useCallback(
    async (file) => {
      if (readOnly) return;
      try {
        const asset = await uploadBoardImageAsset(boardId, file);
        const center = screenToWorld({ x: canvasSize.width / 2, y: canvasSize.height / 2 }, viewport);
        const obj = {
          id: generateObjectId('img'),
          type: 'image',
          x: center.x - 140,
          y: center.y - 100,
          width: 280,
          height: 200,
          rotation: 0,
          z_index: objects.length + 1,
          data: { src: asset.url, filename: asset.filename, opacity: 1 },
        };
        handleAddObject(obj);
        setSelectedIds([obj.id]);
        showNotice(`Inserted ${asset.filename}`);
      } catch (err) {
        showNotice(getNetworkErrorMessage(err, 'Unable to upload image asset.'));
      }
    },
    [readOnly, boardId, canvasSize, viewport, objects.length, handleAddObject, showNotice]
  );

  const handleInsertStencil = useCallback(
    (stencil) => {
      const center = screenToWorld({ x: canvasSize.width / 2, y: canvasSize.height / 2 }, viewport);
      const created = {
        id: generateObjectId(stencil.type),
        type: stencil.type,
        x: center.x - stencil.width / 2,
        y: center.y - stencil.height / 2,
        width: stencil.width,
        height: stencil.height,
        rotation: 0,
        z_index: objects.length + 1,
        data: { ...(stencil.data || {}) },
      };
      handleAddObject(created);
      setSelectedIds([created.id]);
      setActiveTool('select');
    },
    [canvasSize, viewport, objects.length, handleAddObject]
  );

  const handleExport = useCallback(
    async (format) => {
      const safeSlug = String(board?.title || 'whiteboard')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-') || 'whiteboard';
      if (format === 'png') {
        const dataUrl = canvasRef.current?.toPngDataUrl(2);
        if (!dataUrl) {
          showNotice('Canvas is not ready for PNG export.');
          return;
        }
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `${safeSlug}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showNotice('Exported PNG');
        return;
      }
      try {
        await downloadBoardExport(boardId, format, board?.title);
        showNotice(`Exported ${format.toUpperCase()}`);
      } catch {
        if (format === 'svg') {
          const svg = buildClientSvgExport(board?.title || 'Whiteboard', objects);
          const blobUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `${safeSlug}.svg`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
          showNotice('Exported SVG');
        } else {
          showNotice(`Unable to export ${format.toUpperCase()}.`);
        }
      }
    },
    [board?.title, boardId, objects, showNotice]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedIds(objects.filter((o) => o.type !== 'connector').map((o) => o.id));
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (e.key === 'Escape') {
        setActiveTool('select');
        setSelectedIds([]);
        return;
      }
      if (e.shiftKey && e.key === '!') {
        e.preventDefault();
        handleFitScreen();
        return;
      }
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        handleZoomBy(1.15);
        return;
      }
      if (e.key === '-') {
        e.preventDefault();
        handleZoomBy(1 / 1.15);
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        handleResetZoom();
        return;
      }
      const toolMap = {
        v: 'select',
        h: 'pan',
        p: 'pen',
        e: 'eraser',
        t: 'text',
        n: 'sticky',
        r: 'rect',
        o: 'circle',
        d: 'diamond',
        l: 'line',
        a: 'arrow',
        c: 'connector',
      };
      if (!mod && toolMap[e.key.toLowerCase()]) {
        const nextTool = toolMap[e.key.toLowerCase()];
        if (!readOnly || nextTool === 'select' || nextTool === 'pan') {
          setActiveTool(nextTool);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    readOnly,
    objects,
    handleUndo,
    handleRedo,
    handleDuplicateSelected,
    handleDeleteSelected,
    handleFitScreen,
    handleZoomBy,
    handleResetZoom,
  ]);

  const selectedObjects = useMemo(() => {
    const set = new Set(selectedIds);
    return objects.filter((o) => set.has(o.id));
  }, [objects, selectedIds]);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading whiteboard...
      </div>
    );
  }

  if (error || !board) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
        <p className="text-base font-semibold text-slate-900">Unable to open whiteboard</p>
        <p className="max-w-md text-sm text-slate-600">{error || 'This board could not be found.'}</p>
        <Link
          to="/whiteboards"
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          Back to Whiteboards
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-50">
      <WhiteboardTopBar
        board={board}
        myRole={myRole}
        saveStatus={saveStatus}
        connectionState={connectionState}
        onlineUsers={onlineUsers}
        zoom={viewport.zoom}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onRename={handleRename}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onZoomIn={() => handleZoomBy(1.15)}
        onZoomOut={() => handleZoomBy(1 / 1.15)}
        onResetZoom={handleResetZoom}
        onFitScreen={handleFitScreen}
        onOpenShare={() => setShareOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onExport={handleExport}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <WhiteboardToolbar
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          background={board.background || 'dots'}
          onCycleBackground={handleCycleBackground}
          onUploadImage={handleUploadImage}
          onInsertStencil={handleInsertStencil}
          readOnly={readOnly}
        />

        <div ref={containerRef} className="relative flex min-w-0 flex-1 overflow-hidden">
          <WhiteboardCanvas
            ref={canvasRef}
            objects={objects}
            viewport={viewport}
            canvasSize={canvasSize}
            background={board.background || 'dots'}
            activeTool={activeTool}
            selectedIds={selectedIds}
            readOnly={readOnly}
            remoteCursors={remoteCursors}
            onViewportChange={setViewport}
            onSelectionChange={setSelectedIds}
            onAddObject={handleAddObject}
            onUpdateObject={handleUpdateObject}
            onUpdateObjectsBatch={handleUpdateObjectsBatch}
            onDeleteObject={handleDeleteObject}
            onCursorMove={emitCursor}
            onToolAutoReset={() => setActiveTool('select')}
          />

          <div className="absolute bottom-3 right-3 z-10">
            <WhiteboardMinimap
              objects={objects}
              viewport={viewport}
              canvasSize={canvasSize}
              onPanToWorld={handlePanToWorld}
            />
          </div>

          {notice ? (
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-md">
              {notice}
            </div>
          ) : null}
        </div>

        <WhiteboardPropertiesPanel
          selectedObjects={selectedObjects}
          readOnly={readOnly}
          onUpdateSelected={handleUpdateSelected}
          onDeleteSelected={handleDeleteSelected}
          onDuplicateSelected={handleDuplicateSelected}
          onBringToFront={handleBringToFront}
          onSendToBack={handleSendToBack}
          onGroupSelected={handleGroupSelected}
          onUngroupSelected={handleUngroupSelected}
        />
      </div>

      {shareOpen ? (
        <WhiteboardShareModal
          board={board}
          myRole={myRole}
          onClose={() => setShareOpen(false)}
          onBoardUpdated={(updated) => setBoard((prev) => ({ ...prev, ...updated }))}
        />
      ) : null}

      {historyOpen ? (
        <WhiteboardHistoryModal
          boardId={board.id}
          readOnly={readOnly}
          onClose={() => setHistoryOpen(false)}
          onRestored={(restored) => {
            setBoard(restored);
            revisionRef.current = restored.revision;
            setHistory(createHistoryStack(restored.objects || []));
            sendMessage({ type: 'board.batch_sync', data: { objects: restored.objects || [] } });
            showNotice('Restored snapshot');
          }}
        />
      ) : null}
    </div>
  );
}
