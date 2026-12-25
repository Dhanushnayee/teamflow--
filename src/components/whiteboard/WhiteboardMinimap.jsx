import { memo, useCallback, useMemo, useRef } from 'react';
import { getObjectsBounds } from '../../utils/whiteboardHelpers.js';

const MAP_W = 168;
const MAP_H = 108;

function WhiteboardMinimap({ objects, viewport, canvasSize, onPanToWorld }) {
  const svgRef = useRef(null);

  const layout = useMemo(() => {
    const rawBounds = getObjectsBounds(objects);
    const pad = 120;
    const minX = Math.min(rawBounds.minX - pad, -viewport.x / viewport.zoom - pad);
    const minY = Math.min(rawBounds.minY - pad, -viewport.y / viewport.zoom - pad);
    const maxX = Math.max(
      rawBounds.maxX + pad,
      (-viewport.x + canvasSize.width) / viewport.zoom + pad
    );
    const maxY = Math.max(
      rawBounds.maxY + pad,
      (-viewport.y + canvasSize.height) / viewport.zoom + pad
    );
    const worldW = Math.max(maxX - minX, 400);
    const worldH = Math.max(maxY - minY, 300);
    const scale = Math.min(MAP_W / worldW, MAP_H / worldH);
    return { minX, minY, worldW, worldH, scale };
  }, [objects, viewport, canvasSize]);

  const handlePointer = useCallback(
    (event) => {
      if (!svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const worldX = layout.minX + px / layout.scale;
      const worldY = layout.minY + py / layout.scale;
      onPanToWorld(worldX, worldY);
    },
    [layout, onPanToWorld]
  );

  const vpX = (-viewport.x / viewport.zoom - layout.minX) * layout.scale;
  const vpY = (-viewport.y / viewport.zoom - layout.minY) * layout.scale;
  const vpW = (canvasSize.width / viewport.zoom) * layout.scale;
  const vpH = (canvasSize.height / viewport.zoom) * layout.scale;

  return (
    <div
      className="hidden sm:block rounded-lg border border-slate-200/90 bg-white/95 p-1.5 shadow-sm backdrop-blur-sm"
      aria-label="Board minimap"
    >
      <svg
        ref={svgRef}
        width={MAP_W}
        height={MAP_H}
        onClick={handlePointer}
        className="block cursor-crosshair rounded bg-slate-50"
        role="img"
        aria-label="Interactive whiteboard minimap"
      >
        {objects
          .filter((o) => o && o.type !== 'connector' && o.type !== 'pen')
          .slice(0, 300)
          .map((o) => (
            <rect
              key={o.id}
              x={(Number(o.x) - layout.minX) * layout.scale}
              y={(Number(o.y) - layout.minY) * layout.scale}
              width={Math.max((Number(o.width) || 40) * layout.scale, 3)}
              height={Math.max((Number(o.height) || 24) * layout.scale, 2)}
              rx={1}
              fill={o.data?.fill && o.data.fill !== '#ffffff' ? o.data.fill : '#cbd5e1'}
              stroke={o.data?.stroke || '#64748b'}
              strokeWidth={0.5}
              opacity={0.85}
            />
          ))}
        <rect
          x={vpX}
          y={vpY}
          width={Math.max(vpW, 8)}
          height={Math.max(vpH, 6)}
          fill="rgba(37, 99, 235, 0.12)"
          stroke="#2563eb"
          strokeWidth={1.25}
          rx={2}
        />
      </svg>
    </div>
  );
}

export default memo(WhiteboardMinimap);
