import { ShieldAlert, ShieldCheck, Timer } from 'lucide-react';
import {
  SLA_STATUS_STYLE,
  formatSlaRemaining,
} from '../../utils/taskAutomationHelpers.js';

export default function SLADetails({ sla = null, taskStatus = '' }) {
  if (!sla?.configured) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-500">
        No SLA target configured for this task. Use settings below to add a wall-clock SLA target.
      </div>
    );
  }

  const isCompleted = taskStatus === 'done' || taskStatus === 'cancelled';
  const statusKey = isCompleted
    ? 'met'
    : sla.is_breached
      ? 'breached'
      : sla.is_warning
        ? 'at_risk'
        : 'on_track';
  const style = SLA_STATUS_STYLE[statusKey] || SLA_STATUS_STYLE.none;

  const Icon =
    statusKey === 'breached' || statusKey === 'at_risk'
      ? ShieldAlert
      : ShieldCheck;

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${style.badgeClass}`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {style.label}
        </span>
        <span className="text-[11px] text-slate-500">
          Basis: <strong className="font-medium text-slate-700">Wall-clock hours</strong>
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-[11px] text-slate-500">Target</dt>
          <dd className="font-semibold text-slate-900 tabular-nums">
            {sla.target_hours}h
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500">Reminder Lead</dt>
          <dd className="font-semibold text-slate-900 tabular-nums">
            {sla.reminder_hours_before}h before
          </dd>
        </div>
      </dl>

      <div className="flex items-center gap-1.5 border-t border-slate-200/80 pt-2 text-xs">
        <Timer className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        <span
          className={`font-semibold tabular-nums ${
            statusKey === 'breached'
              ? 'text-rose-600'
              : statusKey === 'at_risk'
                ? 'text-amber-700'
                : 'text-slate-700'
          }`}
        >
          {isCompleted ? 'Task closed' : formatSlaRemaining(sla.remaining_minutes)}
        </span>
      </div>

      {sla.due_at && (
        <p className="text-[11px] text-slate-500 tabular-nums">
          SLA Deadline: {new Date(sla.due_at).toLocaleString()}
        </p>
      )}
    </div>
  );
}
