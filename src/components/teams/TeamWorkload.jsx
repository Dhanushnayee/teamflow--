import { CheckCircle2, ClipboardList, Clock, AlertTriangle } from 'lucide-react';
import { getInitials } from '../../utils/organizationHelpers.js';

export default function TeamWorkload({ workload, loading = false }) {
  const summary = workload?.summary || {
    assigned_tasks: 0,
    completed_tasks: 0,
    pending_tasks: 0,
    overdue_tasks: 0,
  };

  const summaryCards = [
    { label: 'Assigned Tasks', value: summary.assigned_tasks, icon: ClipboardList, style: 'bg-blue-50 text-blue-600' },
    { label: 'Completed', value: summary.completed_tasks, icon: CheckCircle2, style: 'bg-emerald-50 text-emerald-600' },
    { label: 'Pending', value: summary.pending_tasks, icon: Clock, style: 'bg-amber-50 text-amber-600' },
    { label: 'Overdue', value: summary.overdue_tasks, icon: AlertTriangle, style: 'bg-rose-50 text-rose-600' },
  ];

  const members = Array.isArray(workload?.members) ? workload.members : [];

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.style}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-semibold text-slate-900 tabular-nums">
                {loading ? '—' : card.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Member Workload</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {workload?.message ||
              'Task workload metrics will populate automatically once the Task Management module is connected.'}
          </p>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            <div className="h-8 animate-pulse rounded bg-slate-100" />
            <div className="h-8 animate-pulse rounded bg-slate-100" />
          </div>
        ) : members.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">No members in this team yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Add team members to track future task assignments and capacity here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Assigned</th>
                  <th className="px-4 py-2.5">Completed</th>
                  <th className="px-4 py-2.5">Pending</th>
                  <th className="px-4 py-2.5">Overdue</th>
                  <th className="px-5 py-2.5">Workload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.membership_id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-semibold text-white">
                          {getInitials(m.full_name)}
                        </span>
                        <div>
                          <p className="font-medium text-slate-900">{m.full_name}</p>
                          <p className="text-xs text-slate-500">{m.role_label}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">0</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">0</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">0</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">0</td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      Awaiting Task module
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
