import { useEffect } from 'react';
import { ArrowRight, CalendarClock, X } from 'lucide-react';
import { formatDisplayDate } from '../../../utils/taskCalendarHelpers.js';

export default function TaskCalendarRescheduleModal({
  pendingMove,
  submitting = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!pendingMove) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingMove, submitting, onCancel]);

  if (!pendingMove) return null;

  const { task, targetDate } = pendingMove;
  const startsAfterNewDue = Boolean(task.start_date && targetDate < task.start_date);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm due date change"
      onClick={() => !submitting && onCancel?.()}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <CalendarClock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Change Due Date?
              </h3>
              <p className="text-xs font-mono text-slate-500">{task.task_key}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Cancel due date change"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-sm font-medium text-slate-800">{task.title}</p>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
          <span className="rounded-md bg-white px-2 py-1 font-medium text-slate-600 border border-slate-200">
            {formatDisplayDate(task.due_date)}
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className="rounded-md bg-blue-50 px-2 py-1 font-semibold text-blue-700 border border-blue-200">
            {formatDisplayDate(targetDate)}
          </span>
        </div>

        {startsAfterNewDue && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            The task&apos;s start date ({formatDisplayDate(task.start_date)}) is after the new due
            date. Confirming will adjust the start date to match {formatDisplayDate(targetDate)}.
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onConfirm?.({ adjustStartDate: startsAfterNewDue })}
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Updating...' : 'Update Due Date'}
          </button>
        </div>
      </div>
    </div>
  );
}
