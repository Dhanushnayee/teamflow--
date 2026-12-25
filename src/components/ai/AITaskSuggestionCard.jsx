import { Link } from 'react-router-dom';

const PRIO_STYLES = {
  urgent: 'border-rose-200 bg-rose-50 text-rose-700',
  high: 'border-amber-200 bg-amber-50 text-amber-700',
  medium: 'border-blue-200 bg-blue-50 text-blue-700',
  low: 'border-slate-200 bg-slate-50 text-slate-600',
};

export default function AITaskSuggestionCard({ suggestion, onApplyOverride }) {
  const curStyle = PRIO_STYLES[suggestion.current_priority] || PRIO_STYLES.medium;
  const sugStyle = PRIO_STYLES[suggestion.suggested_priority] || PRIO_STYLES.medium;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Link
          to={`/tasks/${suggestion.task_id}`}
          className="text-sm font-semibold text-slate-900 hover:text-blue-700"
        >
          {suggestion.task_key ? `${suggestion.task_key} · ` : ''}
          {suggestion.title}
        </Link>
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase">
          <span className={`rounded border px-2 py-0.5 ${curStyle}`}>
            Now: {suggestion.current_priority}
          </span>
          <span className={`rounded border px-2 py-0.5 ${sugStyle}`}>
            Suggested: {suggestion.suggested_priority}
          </span>
        </div>
      </div>

      <p className="text-xs text-slate-600">{suggestion.reasoning}</p>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
        <span className="tabular-nums">
          Score: {suggestion.score}
          {suggestion.due_date ? ` · Due ${suggestion.due_date}` : ''}
        </span>
        {onApplyOverride && suggestion.suggested_priority !== suggestion.current_priority && (
          <button
            type="button"
            onClick={() => onApplyOverride(suggestion)}
            className="font-medium text-blue-600 hover:underline cursor-pointer"
          >
            Apply Suggestion (Manual Confirm)
          </button>
        )}
      </div>
    </article>
  );
}
