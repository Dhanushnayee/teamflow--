import { memo, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Blocks,
  Circle,
  Diamond,
  Eraser,
  Grid3x3,
  Hand,
  ImagePlus,
  Link2,
  Minus,
  MousePointer2,
  Pen,
  Square,
  StickyNote,
  Type,
  Triangle,
  Database,
  Table2,
} from 'lucide-react';
import { DIAGRAM_STENCILS } from '../../utils/whiteboardHelpers.js';

const SHAPE_TOOLS = [
  { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: Square },
  { id: 'circle', label: 'Circle / Ellipse', shortcut: 'O', icon: Circle },
  { id: 'diamond', label: 'Diamond', shortcut: 'D', icon: Diamond },
  { id: 'triangle', label: 'Triangle', shortcut: '', icon: Triangle },
  { id: 'cylinder', label: 'Database Cylinder', shortcut: '', icon: Database },
  { id: 'uml_class', label: 'UML Class / Entity', shortcut: '', icon: Table2 },
];

function ToolBtn({ active, disabled, label, shortcut, onClick, icon: Icon }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      className={[
        'flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
        active
          ? 'bg-blue-600 text-white shadow-sm'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
      ].join(' ')}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
  );
}

function WhiteboardToolbar({
  activeTool,
  onSelectTool,
  background,
  onCycleBackground,
  onUploadImage,
  onInsertStencil,
  readOnly = false,
}) {
  const [shapesOpen, setShapesOpen] = useState(false);
  const [stencilsOpen, setStencilsOpen] = useState(false);
  const fileInputRef = useRef(null);
  const toolbarRef = useRef(null);

  useEffect(() => {
    if (!shapesOpen && !stencilsOpen) return undefined;
    const onOutside = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setShapesOpen(false);
        setStencilsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [shapesOpen, stencilsOpen]);

  const isShapeActive = SHAPE_TOOLS.some((s) => s.id === activeTool);

  return (
    <aside
      ref={toolbarRef}
      aria-label="Drawing toolbar"
      className="relative z-20 flex w-12 shrink-0 flex-col items-center gap-1 border-r border-slate-200 bg-white py-2.5 px-1.5"
    >
      <ToolBtn
        active={activeTool === 'select'}
        label="Select"
        shortcut="V"
        icon={MousePointer2}
        onClick={() => {
          onSelectTool('select');
          setShapesOpen(false);
          setStencilsOpen(false);
        }}
      />
      <ToolBtn
        active={activeTool === 'pan'}
        label="Pan canvas"
        shortcut="H"
        icon={Hand}
        onClick={() => {
          onSelectTool('pan');
          setShapesOpen(false);
          setStencilsOpen(false);
        }}
      />

      <div className="my-1 h-px w-6 bg-slate-200" aria-hidden="true" />

      <ToolBtn
        active={activeTool === 'pen'}
        disabled={readOnly}
        label="Freehand pen"
        shortcut="P"
        icon={Pen}
        onClick={() => onSelectTool('pen')}
      />
      <ToolBtn
        active={activeTool === 'eraser'}
        disabled={readOnly}
        label="Eraser"
        shortcut="E"
        icon={Eraser}
        onClick={() => onSelectTool('eraser')}
      />
      <ToolBtn
        active={activeTool === 'text'}
        disabled={readOnly}
        label="Text"
        shortcut="T"
        icon={Type}
        onClick={() => onSelectTool('text')}
      />
      <ToolBtn
        active={activeTool === 'sticky'}
        disabled={readOnly}
        label="Sticky note"
        shortcut="N"
        icon={StickyNote}
        onClick={() => onSelectTool('sticky')}
      />

      <div className="relative">
        <ToolBtn
          active={isShapeActive || shapesOpen}
          disabled={readOnly}
          label="Shapes"
          shortcut="R"
          icon={Square}
          onClick={() => {
            setShapesOpen((prev) => !prev);
            setStencilsOpen(false);
          }}
        />
        {shapesOpen && !readOnly ? (
          <div
            role="menu"
            aria-label="Shape tools"
            className="absolute left-12 top-0 z-30 grid w-44 grid-cols-1 gap-0.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
          >
            {SHAPE_TOOLS.map((shape) => {
              const Icon = shape.icon;
              return (
                <button
                  key={shape.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectTool(shape.id);
                    setShapesOpen(false);
                  }}
                  className={[
                    'flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors',
                    activeTool === shape.id
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-100',
                  ].join(' ')}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{shape.label}</span>
                  </span>
                  {shape.shortcut ? (
                    <span className="font-mono text-[10px] text-slate-400">{shape.shortcut}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <ToolBtn
        active={activeTool === 'line'}
        disabled={readOnly}
        label="Line"
        shortcut="L"
        icon={Minus}
        onClick={() => onSelectTool('line')}
      />
      <ToolBtn
        active={activeTool === 'arrow'}
        disabled={readOnly}
        label="Arrow"
        shortcut="A"
        icon={ArrowUpRight}
        onClick={() => onSelectTool('arrow')}
      />
      <ToolBtn
        active={activeTool === 'connector'}
        disabled={readOnly}
        label="Smart connector"
        shortcut="C"
        icon={Link2}
        onClick={() => onSelectTool('connector')}
      />

      <div className="my-1 h-px w-6 bg-slate-200" aria-hidden="true" />

      <ToolBtn
        active={false}
        disabled={readOnly}
        label="Insert image"
        icon={ImagePlus}
        onClick={() => fileInputRef.current?.click()}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUploadImage(file);
          e.target.value = '';
        }}
      />

      <div className="relative">
        <ToolBtn
          active={stencilsOpen}
          disabled={readOnly}
          label="Developer diagram stencils"
          icon={Blocks}
          onClick={() => {
            setStencilsOpen((prev) => !prev);
            setShapesOpen(false);
          }}
        />
        {stencilsOpen && !readOnly ? (
          <div
            role="menu"
            aria-label="Developer diagram stencils"
            className="absolute left-12 top-0 z-30 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
          >
            <p className="px-2 pb-1.5 text-xs font-semibold text-slate-900">Developer Stencils</p>
            <div className="grid max-h-72 grid-cols-2 gap-1.5 overflow-y-auto px-0.5">
              {DIAGRAM_STENCILS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    onInsertStencil(st);
                    setStencilsOpen(false);
                  }}
                  className="flex flex-col items-start rounded-lg border border-slate-200 px-2.5 py-2 text-left hover:border-blue-400 hover:bg-blue-50/50 cursor-pointer transition-colors"
                >
                  <span className="text-[11px] font-medium text-slate-800 leading-tight">
                    {st.label}
                  </span>
                  <span className="mt-0.5 text-[10px] text-slate-500">{st.category}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-auto">
        <ToolBtn
          active={background !== 'blank'}
          label={`Canvas background: ${background}`}
          icon={Grid3x3}
          onClick={onCycleBackground}
        />
      </div>
    </aside>
  );
}

export default memo(WhiteboardToolbar);
