import { Link, useLocation } from 'react-router-dom';
import { BarChart3, CheckSquare, FileText, FolderKanban, Sparkles, Users, Video } from 'lucide-react';

const TABS = [
  { to: '/ai', label: 'Assistant', icon: Sparkles },
  { to: '/ai/tasks', label: 'Task Assistant', icon: CheckSquare },
  { to: '/ai/meetings', label: 'Meeting Assistant', icon: Video },
  { to: '/ai/projects', label: 'Project Insights', icon: FolderKanban },
  { to: '/ai/workload', label: 'Workload', icon: Users },
  { to: '/ai/documents', label: 'Documents', icon: FileText },
  { to: '/ai/usage', label: 'Usage', icon: BarChart3 },
];

export default function AIAssistantLayout({ title, subtitle, actions, children }) {
  const location = useLocation();

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <nav
        aria-label="AI Workspace navigation"
        className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3"
      >
        {TABS.map(({ to, label, icon: Icon }) => {
          const active =
            to === '/ai'
              ? location.pathname === '/ai' || location.pathname.startsWith('/ai/conversations/')
              : location.pathname === to;
          return (
            <Link
              key={to}
              to={to}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
