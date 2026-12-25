import { useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import {
  AUTOMATION_ACTION_TYPES,
  AUTOMATION_CONDITION_FIELDS,
  AUTOMATION_CONDITION_OPS,
  AUTOMATION_TRIGGER_OPTIONS,
} from '../../utils/taskAutomationHelpers.js';

export default function AutomationRuleBuilder({
  initialValues = {},
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const [name, setName] = useState(initialValues.name || '');
  const [description, setDescription] = useState(initialValues.description || '');
  const [trigger, setTrigger] = useState(initialValues.trigger || 'status_changed');
  const [isEnabled, setIsEnabled] = useState(initialValues.is_enabled !== false);
  const [conditions, setConditions] = useState(
    Array.isArray(initialValues.conditions)
      ? initialValues.conditions.map((c) => ({
          field: c.field || 'status',
          operator: c.operator || 'eq',
          value: Array.isArray(c.value) ? c.value.join(', ') : String(c.value ?? ''),
        }))
      : []
  );
  const [actions, setActions] = useState(
    Array.isArray(initialValues.actions) && initialValues.actions.length > 0
      ? initialValues.actions.map((a) => ({
          type: a.type || 'record_activity',
          message: a.message || '',
          value: a.value || 'high',
        }))
      : [{ type: 'record_activity', message: '', value: 'high' }]
  );
  const [error, setError] = useState('');

  function addCondition() {
    setConditions((prev) => [
      ...prev,
      { field: 'status', operator: 'eq', value: 'done' },
    ]);
  }

  function updateCondition(idx, patch) {
    setConditions((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, ...patch } : c))
    );
  }

  function removeCondition(idx) {
    setConditions((prev) => prev.filter((_, i) => i !== idx));
  }

  function addAction() {
    setActions((prev) => [
      ...prev,
      { type: 'notify_assignee', message: '', value: 'high' },
    ]);
  }

  function updateAction(idx, patch) {
    setActions((prev) =>
      prev.map((a, i) => (i === idx ? { ...a, ...patch } : a))
    );
  }

  function removeAction(idx) {
    setActions((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Rule name must be at least 2 characters.');
      return;
    }
    if (actions.length === 0) {
      setError('Add at least one automation action.');
      return;
    }
    setError('');

    const normalizedConditions = conditions.map((c) => {
      if (c.operator === 'exists') {
        return { field: c.field, operator: 'exists', value: true };
      }
      if (c.operator === 'in') {
        return {
          field: c.field,
          operator: 'in',
          value: String(c.value)
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
        };
      }
      return { field: c.field, operator: c.operator, value: c.value.trim() };
    });

    const normalizedActions = actions.map((a) => {
      const base = { type: a.type };
      if (a.type === 'set_priority') {
        base.value = a.value || 'high';
      }
      if (a.message.trim()) {
        base.message = a.message.trim();
      }
      return base;
    });

    onSubmit?.({
      name: trimmed,
      description: description.trim(),
      trigger,
      conditions: normalizedConditions,
      actions: normalizedActions,
      is_enabled: isEnabled,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Rule Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g., Notify PM when Critical task enters In Review"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Trigger Event
          </label>
          <select
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            {AUTOMATION_TRIGGER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Description
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief explanation of what this rule automates..."
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
        />
      </div>

      {/* Conditions */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800">
            Conditions (all must match; leave empty for always)
          </span>
          <button
            type="button"
            onClick={addCondition}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add Condition
          </button>
        </div>

        {conditions.map((cond, idx) => (
          <div
            key={idx}
            className="grid grid-cols-1 gap-2 sm:grid-cols-[140px_180px_1fr_auto]"
          >
            <select
              value={cond.field}
              onChange={(e) => updateCondition(idx, { field: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
            >
              {AUTOMATION_CONDITION_FIELDS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>

            <select
              value={cond.operator}
              onChange={(e) => updateCondition(idx, { operator: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
            >
              {AUTOMATION_CONDITION_OPS.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>

            {cond.operator !== 'exists' ? (
              <input
                type="text"
                value={cond.value}
                onChange={(e) => updateCondition(idx, { value: e.target.value })}
                placeholder={cond.operator === 'in' ? 'high, critical' : 'e.g., done'}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            ) : (
              <span className="self-center text-xs text-slate-500">
                Value exists
              </span>
            )}

            <button
              type="button"
              onClick={() => removeCondition(idx)}
              aria-label="Remove condition"
              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800">
            Actions (safe declarative allowlist)
          </span>
          <button
            type="button"
            onClick={addAction}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add Action
          </button>
        </div>

        {actions.map((act, idx) => (
          <div
            key={idx}
            className="grid grid-cols-1 gap-2 sm:grid-cols-[210px_1fr_auto]"
          >
            <select
              value={act.type}
              onChange={(e) => updateAction(idx, { type: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
            >
              {AUTOMATION_ACTION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            {act.type === 'set_priority' ? (
              <select
                value={act.value}
                onChange={(e) => updateAction(idx, { value: e.target.value })}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            ) : (
              <input
                type="text"
                value={act.message}
                onChange={(e) => updateAction(idx, { message: e.target.value })}
                placeholder="Optional custom notification/activity message..."
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            )}

            <button
              type="button"
              disabled={actions.length === 1}
              onClick={() => removeAction(idx)}
              aria-label="Remove action"
              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(e) => setIsEnabled(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
        />
        Enable rule immediately after saving
      </label>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Saving...' : 'Save Rule'}
        </button>
      </div>
    </form>
  );
}
