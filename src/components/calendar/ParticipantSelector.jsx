import { useMemo, useState } from 'react';
import { Search, Users, X } from 'lucide-react';

export default function ParticipantSelector({
  employees = [],
  teams = [],
  selectedIds = [],
  onChange,
  inviteTeamId = '',
  onTeamChange,
  excludeId = null,
}) {
  const [query, setQuery] = useState('');

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((emp) => {
      if (excludeId && Number(emp.id) === Number(excludeId)) return false;
      if (!q) return true;
      const label = `${emp.full_name || emp.name || ''} ${emp.email || ''} ${emp.role || ''}`.toLowerCase();
      return label.includes(q);
    });
  }, [employees, excludeId, query]);

  const toggle = (id) => {
    const numId = Number(id);
    if (selectedIds.includes(numId)) {
      onChange(selectedIds.filter((item) => item !== numId));
    } else {
      onChange([...selectedIds, numId]);
    }
  };

  return (
    <div className="space-y-2.5">
      {onTeamChange && teams.length > 0 && (
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            Invite entire team (optional)
          </label>
          <select
            value={inviteTeamId}
            onChange={(e) => onTeamChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            <option value="">No team bulk invite</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-slate-700">Invite people</span>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {selectedIds.length} selected
          </span>
        </div>

        {selectedIds.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {selectedIds.map((id) => {
              const emp = employees.find((e) => Number(e.id) === Number(id));
              const name = emp?.full_name || emp?.name || `Member #${id}`;
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700"
                >
                  {name}
                  <button
                    type="button"
                    onClick={() => toggle(id)}
                    aria-label={`Remove ${name}`}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <div className="relative mb-1.5">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter organization members..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
        </div>

        <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 bg-white">
          {available.length === 0 ? (
            <p className="px-3 py-2 text-xs text-slate-500">No matching members found.</p>
          ) : (
            available.map((emp) => {
              const checked = selectedIds.includes(Number(emp.id));
              const name = emp.full_name || emp.name || emp.email;
              return (
                <label
                  key={emp.id}
                  className="flex items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(emp.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
                    {name}
                  </span>
                  <span className="text-[11px] text-slate-400 truncate max-w-[140px]">
                    {emp.role_display || emp.role || emp.department || ''}
                  </span>
                </label>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
