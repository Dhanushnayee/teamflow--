import { useEffect } from 'react';
import { CalendarDays, Plus, X } from 'lucide-react';
import { formatDisplayDate } from '../../../utils/taskCalendarHelpers.js';
import TaskCalendarCard from './TaskCalendarCard.jsx';

export default function TaskDayOverflowModal({
  dateKey,
  tasks = [],
  canCreate = false,
  selectedTaskId = null,
  onClose,
  onSelectTask,
  onStatusChange,
  onAddTask,
}) {
  useEffect(() => {
    if (!dateKey) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dateKey, onClose]);

  if (!dateKey) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Tasks due on ${formatDisplayDate(dateKey)}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-slate-900">
                {formatDisplayDate(dateKey)}
              </h3>
              <p className="text-xs text-slate-500">
                {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} scheduled
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onAddTask?.(dateKey);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Task
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close day tasks modal"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[65vh] space-y-2.5 overflow-y-auto p-5">
          {tasks.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No tasks scheduled for this date.
            </p>
          ) : (
            tasks.map((task) => (
              <TaskCalendarCard
                key={task.id}
                task={task}
                variant="detailed"
                isSelected={selectedTaskId === task.id}
                onSelect={(selected) => {
                  onClose?.();
                  onSelectTask?.(selected);
                }}
                onStatusChange={onStatusChange}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
