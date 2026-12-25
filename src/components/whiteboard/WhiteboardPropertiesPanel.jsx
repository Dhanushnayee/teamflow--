import { memo } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  Group,
  Lock,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react';
import {
  SHAPE_PALETTE,
  STICKY_COLORS,
  STROKE_PALETTE,
} from '../../utils/whiteboardHelpers.js';

function WhiteboardPropertiesPanel({
  selectedObjects,
  readOnly = false,
  onUpdateSelected,
  onDeleteSelected,
  onDuplicateSelected,
  onBringToFront,
  onSendToBack,
  onGroupSelected,
  onUngroupSelected,
}) {
  if (!selectedObjects || selectedObjects.length === 0) {
    return (
      <aside
        aria-label="Object properties"
        className="hidden xl:flex w-60 shrink-0 flex-col border-l border-slate-200 bg-white p-4"
      >
        <p className="text-xs font-semibold text-slate-900">Properties</p>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Select any shape, sticky note, text box, connector, or drawing on the canvas to edit colors, typography, alignment, and layering.
        </p>
        <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
          <p className="font-semibold text-slate-700">Shortcuts</p>
          <div className="flex justify-between"><span>Select / Pan</span><span className="font-mono">V / H</span></div>
          <div className="flex justify-between"><span>Pen / Eraser</span><span className="font-mono">P / E</span></div>
          <div className="flex justify-between"><span>Rect / Sticky / Text</span><span className="font-mono">R / N / T</span></div>
          <div className="flex justify-between"><span>Undo / Redo</span><span className="font-mono">Ctrl+Z</span></div>
          <div className="flex justify-between"><span>Duplicate</span><span className="font-mono">Ctrl+D</span></div>
          <div className="flex justify-between"><span>Fit to screen</span><span className="font-mono">Shift+1</span></div>
          <div className="flex justify-between"><span>Wheel zoom</span><span className="font-mono">Scroll</span></div>
          <div className="flex justify-between"><span>Temp pan</span><span className="font-mono">Space+Drag</span></div>
        </div>
      </aside>
    );
  }

  const primary = selectedObjects[0];
  const d = primary.data || {};
  const isMulti = selectedObjects.length > 1;
  const hasGroup = selectedObjects.some((o) => o.groupId);
  const isSticky = primary.type === 'sticky';
  const isText = primary.type === 'text';
  const isUml = primary.type === 'uml_class';
  const isLineLike = primary.type === 'line' || primary.type === 'arrow' || primary.type === 'pen' || primary.type === 'connector';

  const patchData = (partial) => {
    if (readOnly) return;
    onUpdateSelected((obj) => ({
      ...obj,
      data: { ...(obj.data || {}), ...partial },
    }));
  };

  const patchRoot = (partial) => {
    if (readOnly) return;
    onUpdateSelected((obj) => ({ ...obj, ...partial }));
  };

  return (
    <aside
      aria-label="Object properties"
      className="flex w-60 shrink-0 flex-col gap-4 overflow-y-auto border-l border-slate-200 bg-white p-4"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-900">
          {isMulti ? `${selectedObjects.length} selected` : primary.type.replace('_', ' ')}
        </p>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => patchRoot({ locked: !primary.locked })}
          aria-label={primary.locked ? 'Unlock' : 'Lock'}
          title={primary.locked ? 'Unlock object' : 'Lock object'}
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer disabled:opacity-40"
        >
          {primary.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Fill / Sticky Color */}
      {!isLineLike ? (
        <div>
          <label className="mb-1.5 block text-[11px] font-medium text-slate-600">
            {isSticky ? 'Note Color' : isText ? 'Text Color' : 'Fill'}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(isSticky ? STICKY_COLORS.map((c) => c.fill) : SHAPE_PALETTE).map((color) => (
              <button
                key={color}
                type="button"
                disabled={readOnly}
                aria-label={`Set color ${color}`}
                onClick={() => {
                  if (isSticky) {
                    const match = STICKY_COLORS.find((c) => c.fill === color);
                    patchData({ fill: color, stroke: match?.stroke || '#eab308' });
                  } else {
                    patchData({ fill: color });
                  }
                }}
                style={{ backgroundColor: color }}
                className={`h-6 w-6 rounded-md border cursor-pointer disabled:opacity-40 ${
                  d.fill === color ? 'border-blue-600 ring-2 ring-blue-200' : 'border-slate-300'
                }`}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* Stroke Color */}
      {!isText && !isSticky ? (
        <div>
          <label className="mb-1.5 block text-[11px] font-medium text-slate-600">Stroke</label>
          <div className="flex flex-wrap gap-1.5">
            {STROKE_PALETTE.map((color) => (
              <button
                key={color}
                type="button"
                disabled={readOnly}
                aria-label={`Set stroke ${color}`}
                onClick={() => patchData({ stroke: color })}
                style={{ backgroundColor: color }}
                className={`h-6 w-6 rounded-md border cursor-pointer disabled:opacity-40 ${
                  d.stroke === color ? 'border-blue-600 ring-2 ring-blue-200' : 'border-slate-200'
                }`}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* Stroke Width & Opacity */}
      <div className="grid grid-cols-2 gap-3">
        {!isText && !isSticky ? (
          <div>
            <label htmlFor="wb-stroke-w" className="mb-1 block text-[11px] font-medium text-slate-600">
              Width
            </label>
            <input
              id="wb-stroke-w"
              type="number"
              min={1}
              max={12}
              disabled={readOnly}
              value={Number(d.strokeWidth ?? 2)}
              onChange={(e) => patchData({ strokeWidth: Math.min(12, Math.max(1, Number(e.target.value) || 2)) })}
              className="w-full rounded-md border border-slate-200 px-2 py-1 font-mono text-xs text-slate-900"
            />
          </div>
        ) : null}
        <div>
          <label htmlFor="wb-opacity" className="mb-1 block text-[11px] font-medium text-slate-600">
            Opacity
          </label>
          <input
            id="wb-opacity"
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            disabled={readOnly}
            value={Number(d.opacity ?? 1)}
            onChange={(e) => patchData({ opacity: Number(e.target.value) })}
            className="mt-1.5 w-full accent-blue-600"
          />
        </div>
      </div>

      {/* Text / Typography controls */}
      {!isLineLike && !isMulti && primary.type !== 'image' ? (
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          {isUml ? (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Class / Table Name</label>
                <input
                  type="text"
                  disabled={readOnly}
                  value={d.title || ''}
                  onChange={(e) => patchData({ title: e.target.value })}
                  className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Attributes / Columns</label>
                <textarea
                  rows={3}
                  disabled={readOnly}
                  value={d.attributes || ''}
                  onChange={(e) => patchData({ attributes: e.target.value })}
                  className="w-full rounded-md border border-slate-200 px-2 py-1 font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Methods / Indexes</label>
                <textarea
                  rows={2}
                  disabled={readOnly}
                  value={d.methods || ''}
                  onChange={(e) => patchData({ methods: e.target.value })}
                  className="w-full rounded-md border border-slate-200 px-2 py-1 font-mono text-[11px]"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Text</label>
              <textarea
                rows={3}
                disabled={readOnly}
                value={d.text || ''}
                onChange={(e) => patchData({ text: e.target.value })}
                className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div>
              <label htmlFor="wb-fs" className="mb-1 block text-[11px] font-medium text-slate-600">
                Font Size
              </label>
              <input
                id="wb-fs"
                type="number"
                min={10}
                max={56}
                disabled={readOnly}
                value={Number(d.fontSize ?? (isText ? 18 : 14))}
                onChange={(e) => patchData({ fontSize: Math.min(56, Math.max(10, Number(e.target.value) || 14)) })}
                className="w-16 rounded-md border border-slate-200 px-2 py-1 font-mono text-xs"
              />
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-600">Align</span>
              <div className="flex rounded-md border border-slate-200 p-0.5">
                {[
                  { id: 'left', icon: AlignLeft },
                  { id: 'center', icon: AlignCenter },
                  { id: 'right', icon: AlignRight },
                ].map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    disabled={readOnly}
                    aria-label={`Align ${id}`}
                    onClick={() => patchData({ align: id })}
                    className={`rounded p-1 cursor-pointer ${
                      (d.align || 'center') === id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Connector / Arrow Label */}
      {(primary.type === 'connector' || primary.type === 'arrow') && !isMulti ? (
        <div className="border-t border-slate-100 pt-3">
          <label className="mb-1 block text-[11px] font-medium text-slate-600">Connector Label</label>
          <input
            type="text"
            disabled={readOnly}
            value={d.label || ''}
            placeholder="e.g. 1 : N, HTTPS"
            onChange={(e) => patchData({ label: e.target.value })}
            className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
          />
        </div>
      ) : null}

      {/* Rotation */}
      {!isLineLike && !isMulti ? (
        <div className="border-t border-slate-100 pt-3">
          <label htmlFor="wb-rot" className="mb-1 flex justify-between text-[11px] font-medium text-slate-600">
            <span>Rotation</span>
            <span className="font-mono tabular-nums">{Math.round(primary.rotation || 0)}°</span>
          </label>
          <input
            id="wb-rot"
            type="range"
            min={-180}
            max={180}
            step={5}
            disabled={readOnly}
            value={Number(primary.rotation || 0)}
            onChange={(e) => patchRoot({ rotation: Number(e.target.value) })}
            className="w-full accent-blue-600"
          />
        </div>
      ) : null}

      {/* Actions: Layering, Group, Duplicate, Delete */}
      <div className="space-y-1.5 border-t border-slate-100 pt-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={readOnly}
            onClick={onBringToFront}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
          >
            <ArrowUp className="h-3.5 w-3.5" /> Front
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={onSendToBack}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
          >
            <ArrowDown className="h-3.5 w-3.5" /> Back
          </button>
        </div>

        {(isMulti || hasGroup) ? (
          <div className="grid grid-cols-2 gap-1.5">
            {isMulti ? (
              <button
                type="button"
                disabled={readOnly}
                onClick={onGroupSelected}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
              >
                <Group className="h-3.5 w-3.5" /> Group
              </button>
            ) : null}
            {hasGroup ? (
              <button
                type="button"
                disabled={readOnly}
                onClick={onUngroupSelected}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
              >
                <Ungroup className="h-3.5 w-3.5" /> Ungroup
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            disabled={readOnly}
            onClick={onDuplicateSelected}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
          >
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={onDeleteSelected}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-2 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      </div>
    </aside>
  );
}

export default memo(WhiteboardPropertiesPanel);
