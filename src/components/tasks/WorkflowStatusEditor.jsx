import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  STATUS_COLOR_SWATCHES,
  WORKFLOW_CATEGORY_OPTIONS,
} from '../../utils/taskAutomationHelpers.js';

export default function WorkflowStatusEditor({
  statuses = [],
  busy = false,
  onAdd,
  onUpdate,
  onDelete,
}) {
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('in_progress');
  const [color, setColor] = useState('#6366F1');
  const [isTerminal, setIsTerminal] = useState(false);
  const [migrateMap, setMigrateMap] = useState({});
  const [formError, setFormError] = useState('');

  async function handleAdd(e) {
    e.preventDefault();
    const trimmed = label.trim();
    if (trimmed.length < 2) {
      setFormError('Status label must be at least 2 characters.');
      return;
    }
    setFormError('');
    const ok = await onAdd?.({
      label: trimmed,
      category,
      color,
      is_terminal: isTerminal,
    });
    if (ok !== false) {
      setLabel('');
      setCategory('in_progress');
      setColor('#6366F1');
      setIsTerminal(false);
    }
  }

  async function handleReorder(index, direction) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= statuses.length) return;
    const current = statuses[index];
    const swapWith = statuses[targetIdx];
    await Promise.all([
      onUpdate?.(current.id, { position: swapWith.position ?? targetIdx }),
      onUpdate?.(swapWith.id, { position: current.position ?? index }),
    ]);
  }

  async function handleToggleTransition(statusObj, targetSlug) {
    const existing = Array.isArray(statusObj.allowed_transitions)
      ? statusObj.allowed_transitions
      : [];
    const next = existing.includes(targetSlug)
      ? existing.filter((s) => s !== targetSlug)
      : [...existing, targetSlug];
    await onUpdate?.(statusObj.id, { allowed_transitions: next });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {statuses.map((st, idx) => {
          const otherStatuses = statuses.filter((o) => o.id !== st.id);
          const migrateTo = migrateMap[st.id] || '';
          const inUse = Number(st.task_count || 0) > 0;

          return (
            <div
              key={st.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-slate-100"
                    style={{ backgroundColor: st.color || '#64748B' }}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    defaultValue={st.label}
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next.length >= 2 && next !== st.label) {
                        onUpdate?.(st.id, { label: next });
                      }
                    }}
                    className="w-44 rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                  <span className="font-mono text-[11px] text-slate-400">
                    {st.slug}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    {st.task_count || 0} tasks
                  </span>
                  {st.is_default && (
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
                      Default
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label={`Category for ${st.label}`}
                    value={st.category}
                    disabled={busy}
                    onChange={(e) => onUpdate?.(st.id, { category: e.target.value })}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                  >
                    {WORKFLOW_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(st.is_terminal)}
                      disabled={busy}
                      onChange={(e) =>
                        onUpdate?.(st.id, { is_terminal: e.target.checked })
                      }
                      className="h-3 w-3 rounded border-slate-300 text-blue-600"
                    />
                    Terminal
                  </label>

                  <button
                    type="button"
                    disabled={busy || idx === 0}
                    onClick={() => handleReorder(idx, -1)}
                    aria-label={`Move ${st.label} up`}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={busy || idx === statuses.length - 1}
                    onClick={() => handleReorder(idx, 1)}
                    aria-label={`Move ${st.label} down`}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  {!st.is_default && (
                    <div className="flex items-center gap-1">
                      {inUse && (
                        <select
                          aria-label={`Migrate tasks from ${st.label} to`}
                          value={migrateTo}
                          onChange={(e) =>
                            setMigrateMap((prev) => ({
                              ...prev,
                              [st.id]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-900"
                        >
                          <option value="">Migrate to...</option>
                          {otherStatuses.map((o) => (
                            <option key={o.slug} value={o.slug}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        disabled={busy || (inUse && !migrateTo)}
                        onClick={() => onDelete?.(st.id, migrateTo)}
                        aria-label={`Delete status ${st.label}`}
                        title={
                          inUse && !migrateTo
                            ? 'Select a target status to migrate existing tasks first'
                            : 'Delete custom status'
                        }
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                <span className="mr-1 text-[11px] font-medium text-slate-500">
                  Color:
                </span>
                {STATUS_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdate?.(st.id, { color: hex })}
                    aria-label={`Set color ${hex}`}
                    className={`h-4 w-4 rounded-full border cursor-pointer ${
                      st.color === hex
                        ? 'scale-110 border-slate-900 ring-2 ring-slate-200'
                        : 'border-white'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>

              <div className="border-t border-slate-100 pt-2.5">
                <p className="mb-1.5 text-[11px] font-medium text-slate-500">
                  Allowed transitions from {st.label}:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {otherStatuses.map((target) => {
                    const allowed =
                      !Array.isArray(st.allowed_transitions) ||
                      st.allowed_transitions.length === 0 ||
                      st.allowed_transitions.includes(target.slug);
                    return (
                      <button
                        key={target.slug}
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleTransition(st, target.slug)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          allowed
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-400 line-through'
                        }`}
                      >
                        {target.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-3"
      >
        <h3 className="text-sm font-semibold text-slate-900">
          Add Custom Status
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px_auto]">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Status Label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="e.g., QA Ready"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
            {formError && <p className="mt-1 text-xs text-rose-600">{formError}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              {WORKFLOW_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Status
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500">Color:</span>
            {STATUS_COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                aria-label={`Choose color ${hex}`}
                className={`h-4 w-4 rounded-full border cursor-pointer ${
                  color === hex
                    ? 'scale-110 border-slate-900 ring-2 ring-slate-200'
                    : 'border-white'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isTerminal}
              onChange={(e) => setIsTerminal(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
            />
            Terminal status (marks work complete/closed)
          </label>
        </div>
      </form>
    </div>
  );
}
