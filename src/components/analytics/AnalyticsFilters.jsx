import { RotateCcw } from 'lucide-react';

export default function AnalyticsFilters({
  filters,
  onChange,
  onReset,
  teams = [],
  projects = [],
  employees = [],
  showStatus = false,
  showPriority = false,
  showGranularity = false,
  showEmployee = true,
  showProject = true,
  showTeam = true,
}) {
  const inputCls =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15';

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
        From
        <input
          type="date"
          value={filters.start_date || ''}
          onChange={(e) => onChange({ start_date: e.target.value })}
          className={inputCls}
        />
      </label>

      <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
        To
        <input
          type="date"
          value={filters.end_date || ''}
          onChange={(e) => onChange({ end_date: e.target.value })}
          className={inputCls}
        />
      </label>

      {showTeam ? (
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Team
          <select
            value={filters.team || 'all'}
            onChange={(e) => onChange({ team: e.target.value })}
            className={inputCls}
          >
            <option value="all">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {showProject ? (
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Project
          <select
            value={filters.project || 'all'}
            onChange={(e) => onChange({ project: e.target.value })}
            className={inputCls}
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_key ? `${p.project_key} — ${p.name}` : p.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {showEmployee ? (
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Employee
          <select
            value={filters.employee || 'all'}
            onChange={(e) => onChange({ employee: e.target.value })}
            className={inputCls}
          >
            <option value="all">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.full_name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {showStatus ? (
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Task Status
          <select
            value={filters.status || 'all'}
            onChange={(e) => onChange({ status: e.target.value })}
            className={inputCls}
          >
            <option value="all">All Statuses</option>
            <option value="backlog">Backlog</option>
            <option value="todo">Todo</option>
            <option value="in_progress">In Progress</option>
            <option value="in_review">In Review</option>
            <option value="done">Done</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
      ) : null}

      {showPriority ? (
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Priority
          <select
            value={filters.priority || 'all'}
            onChange={(e) => onChange({ priority: e.target.value })}
            className={inputCls}
          >
            <option value="all">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </label>
      ) : null}

      {showGranularity ? (
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Granularity
          <select
            value={filters.granularity || 'weekly'}
            onChange={(e) => onChange({ granularity: e.target.value })}
            className={inputCls}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
      ) : null}

      <button
        type="button"
        onClick={onReset}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Reset
      </button>
    </div>
  );
}
