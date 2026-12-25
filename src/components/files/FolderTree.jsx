import { useState } from 'react';
import { ChevronDown, ChevronRight, Folder, FolderOpen, FolderPlus } from 'lucide-react';
import { buildFolderTree } from '../../utils/fileHelpers.js';

function TreeNode({ node, selectedId, onSelect, depth = 0 }) {
  const [open, setOpen] = useState(true);
  const hasChildren = node.children && node.children.length > 0;
  const isActive = Number(selectedId) === Number(node.id);

  return (
    <li>
      <div
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
        className={`flex items-center gap-1 rounded-lg pr-2 py-1.5 text-xs transition-colors ${
          isActive
            ? 'bg-blue-50 font-semibold text-blue-700'
            : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
            className="rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {open ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <button
          type="button"
          onClick={() => onSelect?.(node.id)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
        >
          {isActive ? (
            <FolderOpen className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
          ) : (
            <Folder className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
          )}
          <span className="truncate">{node.name}</span>
          {node.file_count > 0 && (
            <span className="ml-auto shrink-0 text-[10px] text-slate-400 tabular-nums">
              {node.file_count}
            </span>
          )}
        </button>
      </div>
      {hasChildren && open && (
        <ul className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              selectedId={selectedId}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function FolderTree({
  folders = [],
  selectedFolderId = null,
  onSelectFolder,
  onCreateFolder,
}) {
  const tree = buildFolderTree(folders);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Folders
        </h2>
        {onCreateFolder && (
          <button
            type="button"
            onClick={onCreateFolder}
            aria-label="Create new folder"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50 cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
            New
          </button>
        )}
      </div>

      <ul className="space-y-0.5">
        <li>
          <button
            type="button"
            onClick={() => onSelectFolder?.(null)}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
              selectedFolderId === null
                ? 'bg-blue-50 font-semibold text-blue-700'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Folder className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>All Locations</span>
          </button>
        </li>
        {tree.map((node) => (
          <TreeNode
            key={node.id}
            node={node}
            selectedId={selectedFolderId}
            onSelect={onSelectFolder}
          />
        ))}
      </ul>
    </div>
  );
}
