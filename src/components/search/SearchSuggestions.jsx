import { Clock, FolderKanban, ListTodo, MessageSquare, UserCog, UsersRound, Calendar, FileText } from 'lucide-react';

const QUICK_CATEGORIES = [
  { id: 'tasks', label: 'Tasks', path: '/search/tasks', icon: ListTodo },
  { id: 'projects', label: 'Projects', path: '/search/projects', icon: FolderKanban },
  { id: 'employees', label: 'Employees', path: '/search/employees', icon: UserCog },
  { id: 'teams', label: 'Teams', path: '/search?tab=teams', icon: UsersRound },
  { id: 'messages', label: 'Messages', path: '/search?tab=messages', icon: MessageSquare },
  { id: 'meetings', label: 'Meetings', path: '/search?tab=meetings', icon: Calendar },
  { id: 'files', label: 'Files', path: '/search?tab=files', icon: FileText },
];

export default function SearchSuggestions({
  recentSearches = [],
  onSelectRecent,
  onSelectCategory,
}) {
  return (
    <div className="space-y-3 p-3">
      {recentSearches.length > 0 ? (
        <div>
          <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Recent searches
          </p>
          <ul className="space-y-0.5">
            {recentSearches.slice(0, 5).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectRecent?.(item)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{item.query}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Search categories
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory?.(cat.path)}
                className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
