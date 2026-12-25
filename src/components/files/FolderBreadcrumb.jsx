import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

export default function FolderBreadcrumb({
  breadcrumb = [],
  rootLabel = 'All Files',
  rootPath = '/files',
  onSelectFolder = null,
}) {
  return (
    <nav aria-label="Folder breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
      {onSelectFolder ? (
        <button
          type="button"
          onClick={() => onSelectFolder(null)}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          {rootLabel}
        </button>
      ) : (
        <Link
          to={rootPath}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-slate-100 hover:text-slate-900"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          {rootLabel}
        </Link>
      )}

      {breadcrumb.map((item, idx) => {
        const isLast = idx === breadcrumb.length - 1;
        return (
          <span key={item.id} className="inline-flex items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {isLast ? (
              <span className="px-1.5 py-0.5 font-semibold text-slate-900">
                {item.name}
              </span>
            ) : onSelectFolder ? (
              <button
                type="button"
                onClick={() => onSelectFolder(item.id)}
                className="rounded px-1.5 py-0.5 font-medium hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                {item.name}
              </button>
            ) : (
              <Link
                to={`/files/folders/${item.id}`}
                className="rounded px-1.5 py-0.5 font-medium hover:bg-slate-100 hover:text-slate-900"
              >
                {item.name}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
