import { AlertCircle, CheckCircle2 } from 'lucide-react';

export default function AIActionPreview({
  validation,
  onConfirm,
  onCancel,
  busy = false,
}) {
  if (!validation) return null;
  const { valid, missing_fields: missing = [], preview = {} } = validation;

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-blue-900">
          Proposed Task Preview (Confirmation Required)
        </h3>
        {valid ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Ready
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
            <AlertCircle className="h-3 w-3" aria-hidden="true" />
            Missing: {missing.join(', ')}
          </span>
        )}
      </div>

      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-[10px] font-semibold uppercase text-slate-400">Title</dt>
          <dd className="font-semibold text-slate-900">{preview.title || '—'}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase text-slate-400">Priority</dt>
          <dd className="uppercase text-slate-800">{preview.priority || 'medium'}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase text-slate-400">Project</dt>
          <dd className="text-slate-800">{preview.project_name || 'Unselected (required)'}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase text-slate-400">Assignee</dt>
          <dd className="text-slate-800">{preview.assignee_name || 'Unassigned'}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase text-slate-400">Team</dt>
          <dd className="text-slate-800">{preview.team_name || 'None'}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase text-slate-400">Due Date</dt>
          <dd className="text-slate-800 tabular-nums">{preview.due_date || 'Not set'}</dd>
        </div>
      </dl>

      {preview.description && (
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
          {preview.description}
        </div>
      )}

      {Array.isArray(preview.subtasks) && preview.subtasks.length > 0 && (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase text-slate-400">Suggested Subtasks</p>
          <ul className="list-disc pl-5 text-xs text-slate-700">
            {preview.subtasks.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!valid || busy}
          onClick={() => onConfirm?.(preview)}
          className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'Creating...' : 'Confirm & Create Task'}
        </button>
      </div>
    </div>
  );
}
