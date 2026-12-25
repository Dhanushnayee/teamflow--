import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Arrow,
  Circle,
  Ellipse,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  RegularPolygon,
  Stage,
  Text,
  Transformer,
} from 'react-konva';
import {
  DEFAULT_GRID_SIZE,
  STICKY_COLORS,
  generateObjectId,
  getConnectorEndpoints,
  normalizeRect,
  rectsIntersect,
  screenToWorld,
  zoomViewportAtPoint,
} from '../../utils/whiteboardHelpers.js';

function useLoadedImage(src) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    if (!src) {
      setImage(null);
      return undefined;
    }
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setImage(img);
    img.onerror = () => setImage(null);
    img.src = src;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);
  return image;
}

const ImageNode = memo(function ImageNode({ obj }) {
  const img = useLoadedImage(obj.data?.src);
  if (!img) {
    return (
      <Rect
        width={obj.width || 200}
        height={obj.height || 140}
        fill="#f1f5f9"
        stroke="#cbd5e1"
        strokeWidth={1.5}
        cornerRadius={6}
      />
    );
  }
  return <KonvaImage image={img} width={obj.width || 200} height={obj.height || 140} cornerRadius={4} />;
});

const WhiteboardNode = memo(function WhiteboardNode({
  obj,
  isSelected,
  isDraggable,
  onSelect,
  onDragMove,
  onDragEnd,
  onTransformEnd,
  onStartEdit,
  onErase,
  onConnectorClick,
  activeTool,
}) {
  const d = obj.data || {};
  const w = Math.max(Number(obj.width) || 120, 12);
  const h = Math.max(Number(obj.height) || 60, 12);
  const stroke = d.stroke || '#334155';
  const fill = d.fill || '#ffffff';
  const strokeWidth = Number(d.strokeWidth ?? 2);
  const opacity = Number(d.opacity ?? 1);
  const fontSize = Number(d.fontSize ?? 14);
  const align = d.align || 'center';

  const handleClick = (e) => {
    e.cancelBubble = true;
    if (activeTool === 'eraser') {
      onErase(obj.id);
      return;
    }
    if (activeTool === 'connector') {
      onConnectorClick(obj.id);
      return;
    }
    if (activeTool === 'select') {
      onSelect(obj.id, e.evt?.shiftKey);
    }
  };

  const commonProps = {
    id: obj.id,
    name: `wb-node wb-node-${obj.id}`,
    x: Number(obj.x) || 0,
    y: Number(obj.y) || 0,
    rotation: Number(obj.rotation) || 0,
    draggable: isDraggable && !obj.locked,
    opacity,
    onClick: handleClick,
    onTap: handleClick,
    onDblClick: (e) => {
      e.cancelBubble = true;
      if (obj.type !== 'image' && obj.type !== 'pen' && obj.type !== 'line' && obj.type !== 'arrow') {
        onStartEdit(obj);
      }
    },
    onDragMove: (e) => onDragMove(obj, e.target.x(), e.target.y()),
    onDragEnd: (e) => onDragEnd(obj, e.target.x(), e.target.y()),
    onTransformEnd: (e) => {
      const node = e.target;
      const sx = node.scaleX();
      const sy = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      onTransformEnd(obj, {
        x: node.x(),
        y: node.y(),
        width: Math.max(20, w * sx),
        height: Math.max(20, h * sy),
        rotation: node.rotation(),
      });
    },
  };

  if (obj.type === 'rect') {
    return (
      <Group {...commonProps}>
        <Rect
          width={w}
          height={h}
          fill={fill}
          stroke={isSelected ? '#2563eb' : stroke}
          strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
          cornerRadius={Number(d.cornerRadius ?? 8)}
          shadowColor="rgba(15,23,42,0.06)"
          shadowBlur={4}
          shadowOffsetY={2}
        />
        {d.text ? (
          <Text
            text={d.text}
            width={w - 16}
            height={h - 12}
            x={8}
            y={6}
            fontSize={fontSize}
            fontFamily="DM Sans, sans-serif"
            fill="#0f172a"
            align={align}
            verticalAlign="middle"
            wrap="word"
            listening={false}
          />
        ) : null}
      </Group>
    );
  }

  if (obj.type === 'sticky') {
    return (
      <Group {...commonProps}>
        <Rect
          width={w}
          height={h}
          fill={fill || STICKY_COLORS[0].fill}
          stroke={isSelected ? '#2563eb' : d.stroke || '#eab308'}
          strokeWidth={isSelected ? 2 : 1}
          cornerRadius={4}
          shadowColor="rgba(15,23,42,0.12)"
          shadowBlur={10}
          shadowOffsetY={4}
        />
        <Text
          text={d.text || ''}
          width={w - 24}
          height={h - 24}
          x={12}
          y={12}
          fontSize={fontSize}
          fontFamily="DM Sans, sans-serif"
          fill="#0f172a"
          align={align === 'center' ? 'left' : align}
          verticalAlign="top"
          lineHeight={1.4}
          wrap="word"
          listening={false}
        />
      </Group>
    );
  }

  if (obj.type === 'text') {
    return (
      <Group {...commonProps}>
        <Rect
          width={w}
          height={h}
          fill="transparent"
          stroke={isSelected ? '#93c5fd' : 'transparent'}
          strokeWidth={1}
          dash={[4, 4]}
        />
        <Text
          text={d.text || 'Text'}
          width={w}
          fontSize={Number(d.fontSize ?? 18)}
          fontFamily="DM Sans, sans-serif"
          fontStyle="500"
          fill={fill === '#ffffff' ? '#0f172a' : fill}
          align={d.align || 'left'}
          wrap="word"
        />
      </Group>
    );
  }

  if (obj.type === 'circle') {
    return (
      <Group {...commonProps}>
        <Ellipse
          x={w / 2}
          y={h / 2}
          radiusX={w / 2}
          radiusY={h / 2}
          fill={fill}
          stroke={isSelected ? '#2563eb' : stroke}
          strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
        />
        {d.text ? (
          <Text
            text={d.text}
            width={w - 16}
            height={h - 16}
            x={8}
            y={8}
            fontSize={fontSize}
            fontFamily="DM Sans, sans-serif"
            fill="#0f172a"
            align="center"
            verticalAlign="middle"
            wrap="word"
            listening={false}
          />
        ) : null}
      </Group>
    );
  }

  if (obj.type === 'diamond') {
    return (
      <Group {...commonProps}>
        <Line
          points={[w / 2, 0, w, h / 2, w / 2, h, 0, h / 2]}
          closed
          fill={fill}
          stroke={isSelected ? '#2563eb' : stroke}
          strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
        />
        {d.text ? (
          <Text
            text={d.text}
            width={w * 0.65}
            height={h * 0.6}
            x={w * 0.175}
            y={h * 0.2}
            fontSize={fontSize}
            fontFamily="DM Sans, sans-serif"
            fill="#0f172a"
            align="center"
            verticalAlign="middle"
            wrap="word"
            listening={false}
          />
        ) : null}
      </Group>
    );
  }

  if (obj.type === 'triangle') {
    return (
      <Group {...commonProps}>
        <RegularPolygon
          x={w / 2}
          y={h * 0.62}
          sides={3}
          radius={Math.min(w, h) * 0.52}
          fill={fill}
          stroke={isSelected ? '#2563eb' : stroke}
          strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
        />
      </Group>
    );
  }

  if (obj.type === 'cylinder') {
    const ry = Math.min(14, h * 0.18);
    return (
      <Group {...commonProps}>
        <Rect x={0} y={ry} width={w} height={Math.max(h - ry * 2, 10)} fill={fill} stroke={isSelected ? '#2563eb' : stroke} strokeWidth={strokeWidth} />
        <Ellipse x={w / 2} y={h - ry} radiusX={w / 2} radiusY={ry} fill={fill} stroke={isSelected ? '#2563eb' : stroke} strokeWidth={strokeWidth} />
        <Rect x={strokeWidth / 2} y={ry} width={Math.max(w - strokeWidth, 2)} height={Math.max(h - ry * 2, 4)} fill={fill} listening={false} />
        <Ellipse x={w / 2} y={ry} radiusX={w / 2} radiusY={ry} fill={fill} stroke={isSelected ? '#2563eb' : stroke} strokeWidth={strokeWidth} />
        {d.text ? (
          <Text
            text={d.text}
            width={w - 14}
            height={h - ry * 2}
            x={7}
            y={ry + 4}
            fontSize={Math.min(fontSize, 13)}
            fontFamily="DM Sans, sans-serif"
            fill="#0f172a"
            align="center"
            verticalAlign="middle"
            wrap="word"
            listening={false}
          />
        ) : null}
      </Group>
    );
  }

  if (obj.type === 'uml_class') {
    const headerH = 34;
    const attrH = Math.max(44, (h - headerH) * 0.56);
    return (
      <Group {...commonProps}>
        <Rect
          width={w}
          height={h}
          fill={fill}
          stroke={isSelected ? '#2563eb' : stroke}
          strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
          cornerRadius={6}
          shadowColor="rgba(15,23,42,0.06)"
          shadowBlur={4}
          shadowOffsetY={2}
        />
        <Rect width={w} height={headerH} fill="#f1f5f9" cornerRadius={[6, 6, 0, 0]} listening={false} />
        <Line points={[0, headerH, w, headerH]} stroke={stroke} strokeWidth={1} listening={false} />
        <Line points={[0, headerH + attrH, w, headerH + attrH]} stroke="#cbd5e1" strokeWidth={1} listening={false} />
        <Text
          text={d.title || 'Class'}
          width={w - 12}
          height={headerH}
          x={6}
          y={0}
          fontSize={13}
          fontStyle="bold"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fill="#0f172a"
          align="center"
          verticalAlign="middle"
          listening={false}
        />
        <Text
          text={d.attributes || ''}
          width={w - 18}
          height={attrH - 10}
          x={9}
          y={headerH + 6}
          fontSize={11}
          fontFamily="JetBrains Mono, monospace"
          fill="#334155"
          lineHeight={1.4}
          wrap="word"
          listening={false}
        />
        <Text
          text={d.methods || ''}
          width={w - 18}
          height={Math.max(20, h - headerH - attrH - 8)}
          x={9}
          y={headerH + attrH + 5}
          fontSize={11}
          fontFamily="JetBrains Mono, monospace"
          fill="#475569"
          lineHeight={1.4}
          wrap="word"
          listening={false}
        />
      </Group>
    );
  }

  if (obj.type === 'image') {
    return (
      <Group {...commonProps}>
        <ImageNode obj={obj} />
        {isSelected ? (
          <Rect width={w} height={h} stroke="#2563eb" strokeWidth={1.5} listening={false} />
        ) : null}
      </Group>
    );
  }

  if (obj.type === 'pen' || obj.type === 'line') {
    const pts = Array.isArray(d.points) ? d.points : [0, 0, w, 0];
    return (
      <Line
        {...commonProps}
        points={pts}
        stroke={isSelected ? '#2563eb' : stroke}
        strokeWidth={isSelected ? strokeWidth + 1 : strokeWidth}
        tension={obj.type === 'pen' ? 0.35 : 0}
        lineCap="round"
        lineJoin="round"
        dash={d.dash === 'dashed' ? [8, 6] : undefined}
        hitStrokeWidth={12}
      />
    );
  }

  if (obj.type === 'arrow') {
    const pts = Array.isArray(d.points) ? d.points : [0, 0, w, 0];
    return (
      <Group {...commonProps}>
        <Arrow
          points={pts}
          stroke={isSelected ? '#2563eb' : stroke}
          fill={isSelected ? '#2563eb' : stroke}
          strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
          pointerLength={10}
          pointerWidth={9}
          hitStrokeWidth={12}
        />
        {d.label ? (
          <Text
            text={d.label}
            x={(pts[0] + pts[pts.length - 2]) / 2 - 70}
            y={(pts[1] + pts[pts.length - 1]) / 2 - 18}
            width={140}
            align="center"
            fontSize={11}
            fontFamily="DM Sans, sans-serif"
            fill="#334155"
            listening={false}
          />
        ) : null}
      </Group>
    );
  }

  return null;
});

const WhiteboardCanvas = forwardRef(function WhiteboardCanvas(
  {
    objects,
    viewport,
    canvasSize,
    background,
    activeTool,
    selectedIds,
    readOnly = false,
    remoteCursors,
    onViewportChange,
    onSelectionChange,
    onAddObject,
    onUpdateObject,
    onUpdateObjectsBatch,
    onDeleteObject,
    onCursorMove,
    onToolAutoReset,
  },
  ref
) {
  const stageRef = useRef(null);
  const trRef = useRef(null);
  const isPanningRef = useRef(false);
  const lastPointerRef = useRef(null);
  const spaceHeldRef = useRef(false);
  const dragGroupStartRef = useRef(null);

  const [drawingObj, setDrawingObj] = useState(null);
  const [selectionBox, setSelectionBox] = useState(null);
  const [connectorStartId, setConnectorStartId] = useState(null);
  const [connectorPreviewPos, setConnectorPreviewPos] = useState(null);
  const [editingObj, setEditingObj] = useState(null);
  const [editDraft, setEditDraft] = useState('');

  useImperativeHandle(ref, () => ({
    toPngDataUrl(pixelRatio = 2) {
      if (!stageRef.current) return null;
      return stageRef.current.toDataURL({ pixelRatio, mimeType: 'image/png' });
    },
    getStage() {
      return stageRef.current;
    },
  }));

  // Hold Space for temporary pan
  useEffect(() => {
    const down = (e) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) {
        spaceHeldRef.current = true;
      }
    };
    const up = (e) => {
      if (e.code === 'Space') {
        spaceHeldRef.current = false;
        isPanningRef.current = false;
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Reset pending connector when switching tools
  useEffect(() => {
    if (activeTool !== 'connector') {
      setConnectorStartId(null);
      setConnectorPreviewPos(null);
    }
  }, [activeTool]);

  // Attach Konva Transformer to selected nodes
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    if (readOnly || activeTool !== 'select' || selectedIds.length === 0) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }
    const nodes = selectedIds
      .map((id) => stage.findOne(`.wb-node-${id}`))
      .filter((node) => node && node.getAttr('draggable'));
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  }, [selectedIds, objects, activeTool, readOnly]);

  const objectMap = useMemo(() => new Map(objects.map((o) => [o.id, o])), [objects]);
  const sortedObjects = useMemo(
    () => [...objects].sort((a, b) => (Number(a.z_index) || 0) - (Number(b.z_index) || 0)),
    [objects]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const cursorList = useMemo(() => Object.values(remoteCursors || {}), [remoteCursors]);

  const handleWheel = useCallback(
    (e) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;
      if (e.evt.ctrlKey || e.evt.metaKey || Math.abs(e.evt.deltaX) < 1) {
        const pointer = stage.getPointerPosition();
        if (!pointer) return;
        const nextVp = zoomViewportAtPoint(viewport, pointer, e.evt.deltaY);
        onViewportChange(nextVp);
      } else {
        // Trackpad 2-finger pan
        onViewportChange({
          ...viewport,
          x: viewport.x - e.evt.deltaX,
          y: viewport.y - e.evt.deltaY,
        });
      }
    },
    [viewport, onViewportChange]
  );

  const handleNodeSelect = useCallback(
    (id, shiftKey) => {
      const target = objectMap.get(id);
      const groupIds =
        target?.groupId
          ? objects.filter((o) => o.groupId === target.groupId).map((o) => o.id)
          : [id];

      if (shiftKey) {
        const merged = new Set(selectedIds);
        groupIds.forEach((gid) => {
          if (merged.has(gid)) merged.delete(gid);
          else merged.add(gid);
        });
        onSelectionChange(Array.from(merged));
      } else {
        onSelectionChange(groupIds);
      }
    },
    [objectMap, objects, selectedIds, onSelectionChange]
  );

  const handleConnectorClick = useCallback(
    (nodeId) => {
      if (readOnly) return;
      if (!connectorStartId) {
        setConnectorStartId(nodeId);
        return;
      }
      if (connectorStartId === nodeId) {
        setConnectorStartId(null);
        return;
      }
      onAddObject({
        id: generateObjectId('conn'),
        type: 'connector',
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        rotation: 0,
        z_index: 0,
        data: { fromId: connectorStartId, toId: nodeId, stroke: '#334155', strokeWidth: 2, label: '' },
      });
      setConnectorStartId(null);
      setConnectorPreviewPos(null);
    },
    [connectorStartId, onAddObject, readOnly]
  );

  const handleStageMouseDown = useCallback(
    (e) => {
      const stage = stageRef.current;
      if (!stage) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      const world = screenToWorld(pointer, viewport);
      const isStageBg = e.target === stage;

      if (activeTool === 'pan' || spaceHeldRef.current || e.evt.button === 1) {
        isPanningRef.current = true;
        lastPointerRef.current = pointer;
        return;
      }

      if (readOnly) return;

      if (activeTool === 'select' && isStageBg) {
        onSelectionChange([]);
        setSelectionBox({ x1: world.x, y1: world.y, x2: world.x, y2: world.y });
        return;
      }

      if (activeTool === 'pen') {
        const obj = {
          id: generateObjectId('pen'),
          type: 'pen',
          x: world.x,
          y: world.y,
          width: 4,
          height: 4,
          rotation: 0,
          z_index: objects.length + 1,
          data: { points: [0, 0], stroke: '#0f172a', strokeWidth: 2.5, opacity: 1 },
        };
        setDrawingObj(obj);
        return;
      }

      if (activeTool === 'line' || activeTool === 'arrow') {
        setDrawingObj({
          id: generateObjectId(activeTool),
          type: activeTool,
          x: world.x,
          y: world.y,
          width: 4,
          height: 4,
          rotation: 0,
          z_index: objects.length + 1,
          data: { points: [0, 0, 0, 0], stroke: '#334155', strokeWidth: 2, label: '' },
        });
        return;
      }

      if (activeTool === 'sticky') {
        const note = STICKY_COLORS[objects.length % STICKY_COLORS.length];
        const created = {
          id: generateObjectId('note'),
          type: 'sticky',
          x: world.x - 100,
          y: world.y - 70,
          width: 200,
          height: 150,
          rotation: 0,
          z_index: objects.length + 1,
          data: { text: 'New note', fill: note.fill, stroke: note.stroke, fontSize: 14, align: 'left' },
        };
        onAddObject(created);
        onSelectionChange([created.id]);
        onToolAutoReset?.();
        return;
      }

      if (activeTool === 'text') {
        const created = {
          id: generateObjectId('txt'),
          type: 'text',
          x: world.x,
          y: world.y - 12,
          width: 220,
          height: 44,
          rotation: 0,
          z_index: objects.length + 1,
          data: { text: 'Double-click to edit', fill: '#0f172a', fontSize: 18, align: 'left' },
        };
        onAddObject(created);
        onSelectionChange([created.id]);
        onToolAutoReset?.();
        return;
      }

      if (['rect', 'circle', 'diamond', 'triangle', 'cylinder', 'uml_class'].includes(activeTool)) {
        const w = activeTool === 'uml_class' ? 220 : activeTool === 'cylinder' ? 140 : 160;
        const h = activeTool === 'uml_class' ? 160 : activeTool === 'diamond' ? 110 : 84;
        const created = {
          id: generateObjectId(activeTool),
          type: activeTool,
          x: world.x - w / 2,
          y: world.y - h / 2,
          width: w,
          height: h,
          rotation: 0,
          z_index: objects.length + 1,
          data:
            activeTool === 'uml_class'
              ? {
                  title: 'ClassName',
                  attributes: '+ id: int\n+ name: string',
                  methods: '+ create()',
                  fill: '#ffffff',
                  stroke: '#1e293b',
                  fontSize: 13,
                }
              : {
                  text: activeTool === 'cylinder' ? 'Database' : '',
                  fill: activeTool === 'cylinder' ? '#fef3c7' : '#ffffff',
                  stroke: '#334155',
                  strokeWidth: 2,
                  cornerRadius: 8,
                  fontSize: 14,
                  align: 'center',
                },
        };
        onAddObject(created);
        onSelectionChange([created.id]);
        onToolAutoReset?.();
      }
    },
    [activeTool, viewport, readOnly, objects.length, onAddObject, onSelectionChange, onToolAutoReset]
  );

  const handleStageMouseMove = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    if (isPanningRef.current && lastPointerRef.current) {
      const dx = pointer.x - lastPointerRef.current.x;
      const dy = pointer.y - lastPointerRef.current.y;
      lastPointerRef.current = pointer;
      onViewportChange({ ...viewport, x: viewport.x + dx, y: viewport.y + dy });
      return;
    }

    const world = screenToWorld(pointer, viewport);
    onCursorMove?.(world.x, world.y);

    if (activeTool === 'connector' && connectorStartId) {
      setConnectorPreviewPos(world);
    }

    if (selectionBox) {
      setSelectionBox((prev) => (prev ? { ...prev, x2: world.x, y2: world.y } : null));
      return;
    }

    if (drawingObj) {
      const dx = world.x - drawingObj.x;
      const dy = world.y - drawingObj.y;
      if (drawingObj.type === 'pen') {
        const pts = drawingObj.data.points;
        const lastX = pts[pts.length - 2];
        const lastY = pts[pts.length - 1];
        if (Math.hypot(dx - lastX, dy - lastY) < 3) return;
        setDrawingObj({
          ...drawingObj,
          width: Math.max(drawingObj.width, Math.abs(dx)),
          height: Math.max(drawingObj.height, Math.abs(dy)),
          data: { ...drawingObj.data, points: [...pts, dx, dy] },
        });
      } else {
        setDrawingObj({
          ...drawingObj,
          width: Math.max(4, Math.abs(dx)),
          height: Math.max(4, Math.abs(dy)),
          data: { ...drawingObj.data, points: [0, 0, dx, dy] },
        });
      }
    }
  }, [viewport, onViewportChange, onCursorMove, activeTool, connectorStartId, selectionBox, drawingObj]);

  const handleStageMouseUp = useCallback(() => {
    isPanningRef.current = false;
    lastPointerRef.current = null;

    if (selectionBox) {
      const rect = normalizeRect(selectionBox.x1, selectionBox.y1, selectionBox.x2, selectionBox.y2);
      if (rect.width > 4 && rect.height > 4) {
        const hits = objects
          .filter((o) => o.type !== 'connector')
          .filter((o) =>
            rectsIntersect(rect, {
              x: Number(o.x) || 0,
              y: Number(o.y) || 0,
              width: Number(o.width) || 40,
              height: Number(o.height) || 40,
            })
          )
          .map((o) => o.id);
        onSelectionChange(hits);
      }
      setSelectionBox(null);
      return;
    }

    if (drawingObj) {
      onAddObject(drawingObj);
      setDrawingObj(null);
      if (drawingObj.type !== 'pen') {
        onToolAutoReset?.();
      }
    }
  }, [selectionBox, objects, onSelectionChange, drawingObj, onAddObject, onToolAutoReset]);

  const handleDragMove = useCallback(
    (obj, x, y) => {
      if (obj.groupId && !dragGroupStartRef.current) {
        dragGroupStartRef.current = { id: obj.id, x: obj.x, y: obj.y };
      }
      // Keep React state lightweight — only commit on dragEnd
      void x;
      void y;
    },
    []
  );

  const handleDragEnd = useCallback(
    (obj, nextX, nextY) => {
      const dx = nextX - Number(obj.x);
      const dy = nextY - Number(obj.y);
      dragGroupStartRef.current = null;

      if (obj.groupId) {
        const updates = objects
          .filter((o) => o.groupId === obj.groupId)
          .map((o) => ({
            ...o,
            x: (Number(o.x) || 0) + dx,
            y: (Number(o.y) || 0) + dy,
          }));
        onUpdateObjectsBatch(updates);
      } else {
        onUpdateObject({ ...obj, x: nextX, y: nextY });
      }
    },
    [objects, onUpdateObject, onUpdateObjectsBatch]
  );

  const handleStartEdit = useCallback(
    (obj) => {
      if (readOnly || obj.locked) return;
      setEditingObj(obj);
      setEditDraft(obj.type === 'uml_class' ? obj.data?.title || '' : obj.data?.text || '');
    },
    [readOnly]
  );

  const commitInlineEdit = useCallback(() => {
    if (!editingObj) return;
    if (editingObj.type === 'uml_class') {
      onUpdateObject({
        ...editingObj,
        data: { ...(editingObj.data || {}), title: editDraft },
      });
    } else {
      onUpdateObject({
        ...editingObj,
        data: { ...(editingObj.data || {}), text: editDraft },
      });
    }
    setEditingObj(null);
  }, [editingObj, editDraft, onUpdateObject]);

  // Dynamic CSS grid background synced to viewport pan & zoom (zero DOM/Konva grid node overhead!)
  const gridSpacing = DEFAULT_GRID_SIZE * viewport.zoom;
  const bgStyle =
    background === 'dots'
      ? {
          backgroundImage: 'radial-gradient(#cbd5e1 1.15px, transparent 1.15px)',
          backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
          backgroundColor: '#f8fafc',
        }
      : background === 'grid'
        ? {
            backgroundImage:
              'linear-gradient(to right, rgba(203,213,225,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(203,213,225,0.45) 1px, transparent 1px)',
            backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            backgroundColor: '#f8fafc',
          }
        : { backgroundColor: '#ffffff' };

  const cursorClass =
    activeTool === 'pan' || spaceHeldRef.current
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'pen' || activeTool === 'line' || activeTool === 'arrow'
        ? 'cursor-crosshair'
        : activeTool === 'eraser'
          ? 'cursor-cell'
          : activeTool === 'text'
            ? 'cursor-text'
            : 'cursor-default';

  const editOverlayStyle = useMemo(() => {
    if (!editingObj) return null;
    const zoom = viewport.zoom;
    return {
      left: `${editingObj.x * zoom + viewport.x}px`,
      top: `${editingObj.y * zoom + viewport.y}px`,
      width: `${Math.max(120, (editingObj.width || 160) * zoom)}px`,
      height: `${Math.max(36, (editingObj.type === 'uml_class' ? 36 : editingObj.height || 80) * zoom)}px`,
      fontSize: `${Math.max(12, Number(editingObj.data?.fontSize || 14) * zoom)}px`,
    };
  }, [editingObj, viewport]);

  return (
    <div
      style={bgStyle}
      className={`relative flex-1 overflow-hidden select-none touch-none ${cursorClass}`}
    >
      <Stage
        ref={stageRef}
        width={Math.max(canvasSize.width, 100)}
        height={Math.max(canvasSize.height, 100)}
        x={viewport.x}
        y={viewport.y}
        scaleX={viewport.zoom}
        scaleY={viewport.zoom}
        onWheel={handleWheel}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={handleStageMouseUp}
      >
        {/* Connectors layer */}
        <Layer>
          {sortedObjects
            .filter((o) => o.type === 'connector')
            .map((conn) => {
              const ep = getConnectorEndpoints(conn, objectMap);
              if (!ep) return null;
              const isSel = selectedSet.has(conn.id);
              const stroke = isSel ? '#2563eb' : conn.data?.stroke || '#475569';
              return (
                <Group
                  key={conn.id}
                  onClick={(e) => {
                    e.cancelBubble = true;
                    if (activeTool === 'eraser' && !readOnly) {
                      onDeleteObject(conn.id);
                    } else {
                      onSelectionChange([conn.id]);
                    }
                  }}
                >
                  <Arrow
                    points={[ep.x1, ep.y1, ep.x2, ep.y2]}
                    stroke={stroke}
                    fill={stroke}
                    strokeWidth={isSel ? 3 : Number(conn.data?.strokeWidth || 2)}
                    pointerLength={9}
                    pointerWidth={8}
                    hitStrokeWidth={12}
                  />
                  {conn.data?.label ? (
                    <Text
                      text={conn.data.label}
                      x={(ep.x1 + ep.x2) / 2 - 55}
                      y={(ep.y1 + ep.y2) / 2 - 16}
                      width={110}
                      align="center"
                      fontSize={11}
                      fontFamily="DM Sans, sans-serif"
                      fill="#1e293b"
                      listening={false}
                    />
                  ) : null}
                </Group>
              );
            })}
          {connectorStartId && connectorPreviewPos && objectMap.get(connectorStartId) ? (
            (() => {
              const src = objectMap.get(connectorStartId);
              return (
                <Arrow
                  points={[
                    (Number(src.x) || 0) + (Number(src.width) || 120) / 2,
                    (Number(src.y) || 0) + (Number(src.height) || 60) / 2,
                    connectorPreviewPos.x,
                    connectorPreviewPos.y,
                  ]}
                  stroke="#2563eb"
                  fill="#2563eb"
                  strokeWidth={2}
                  dash={[6, 4]}
                  listening={false}
                />
              );
            })()
          ) : null}
        </Layer>

        {/* Main objects layer */}
        <Layer>
          {sortedObjects
            .filter((o) => o.type !== 'connector')
            .map((obj) => (
              <WhiteboardNode
                key={obj.id}
                obj={obj}
                isSelected={selectedSet.has(obj.id)}
                isDraggable={!readOnly && activeTool === 'select'}
                activeTool={activeTool}
                onSelect={handleNodeSelect}
                onDragMove={handleDragMove}
                onDragEnd={handleDragEnd}
                onTransformEnd={(target, rect) => onUpdateObject({ ...target, ...rect })}
                onStartEdit={handleStartEdit}
                onErase={onDeleteObject}
                onConnectorClick={handleConnectorClick}
              />
            ))}

          {drawingObj ? (
            drawingObj.type === 'arrow' ? (
              <Arrow
                x={drawingObj.x}
                y={drawingObj.y}
                points={drawingObj.data.points}
                stroke={drawingObj.data.stroke}
                fill={drawingObj.data.stroke}
                strokeWidth={drawingObj.data.strokeWidth}
                listening={false}
              />
            ) : (
              <Line
                x={drawingObj.x}
                y={drawingObj.y}
                points={drawingObj.data.points}
                stroke={drawingObj.data.stroke}
                strokeWidth={drawingObj.data.strokeWidth}
                tension={drawingObj.type === 'pen' ? 0.35 : 0}
                lineCap="round"
                lineJoin="round"
                listening={false}
              />
            )
          ) : null}

          {selectionBox ? (
            (() => {
              const r = normalizeRect(selectionBox.x1, selectionBox.y1, selectionBox.x2, selectionBox.y2);
              return (
                <Rect
                  x={r.x}
                  y={r.y}
                  width={r.width}
                  height={r.height}
                  fill="rgba(37,99,235,0.08)"
                  stroke="#2563eb"
                  strokeWidth={1 / viewport.zoom}
                  dash={[4 / viewport.zoom, 4 / viewport.zoom]}
                  listening={false}
                />
              );
            })()
          ) : null}

          <Transformer
            ref={trRef}
            rotateEnabled
            boundBoxFunc={(oldBox, newBox) => {
              if (newBox.width < 20 || newBox.height < 20) return oldBox;
              return newBox;
            }}
          />
        </Layer>

        {/* Dedicated live remote cursors layer (isolated from object rendering) */}
        <Layer listening={false}>
          {cursorList.map((c) => (
            <Group key={c.user_id} x={c.x} y={c.y}>
              <Circle radius={4 / viewport.zoom} fill={c.color} />
              <Rect
                x={8 / viewport.zoom}
                y={6 / viewport.zoom}
                width={Math.max(48, c.name.length * 7 + 12) / viewport.zoom}
                height={18 / viewport.zoom}
                fill={c.color}
                cornerRadius={4 / viewport.zoom}
              />
              <Text
                x={14 / viewport.zoom}
                y={9 / viewport.zoom}
                text={c.name}
                fontSize={11 / viewport.zoom}
                fontFamily="DM Sans, sans-serif"
                fill="#ffffff"
              />
            </Group>
          ))}
        </Layer>
      </Stage>

      {/* Inline text editor overlay */}
      {editingObj && editOverlayStyle ? (
        <textarea
          autoFocus
          style={editOverlayStyle}
          value={editDraft}
          onChange={(e) => setEditDraft(e.target.value)}
          onBlur={commitInlineEdit}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditingObj(null);
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || editingObj.type === 'uml_class')) {
              commitInlineEdit();
            }
          }}
          className="absolute z-30 resize-none rounded-md border-2 border-blue-500 bg-white/95 p-2 text-slate-900 shadow-lg focus:outline-none"
        />
      ) : null}

      {activeTool === 'connector' && connectorStartId ? (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 shadow-sm">
          Click a second shape to finish the connector (Esc to cancel)
        </div>
      ) : null}
    </div>
  );
});

export default memo(WhiteboardCanvas);
