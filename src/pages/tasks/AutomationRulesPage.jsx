import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Lock,
  Pencil,
  Plus,
  Power,
  Trash2,
  Zap,
} from 'lucide-react';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';
import AutomationExecutionHistory from '../../components/tasks/AutomationExecutionHistory.jsx';
import AutomationRuleBuilder from '../../components/tasks/AutomationRuleBuilder.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  createAutomationRule,
  deleteAutomationRule,
  listAutomationExecutions,
  listAutomationRules,
  toggleAutomationRule,
  updateAutomationRule,
} from '../../services/taskAutomationService.js';
import { AUTOMATION_TRIGGER_LABEL } from '../../utils/taskAutomationHelpers.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';

export default function AutomationRulesPage() {
  const { activeOrgId, showToast } = useOrganization();
  const { profile } = usePreferences();
  const isAdmin = !profile || profile.role === 'organization_admin';

  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [saving, setSaving] = useState(false);

  const [expandedRuleId, setExpandedRuleId] = useState(null);
  const [executionsByRule, setExecutionsByRule] = useState({});
  const [loadingExecId, setLoadingExecId] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadRules = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const res = await listAutomationRules(activeOrgId, signal);
        if (signal?.aborted) return;
        setRules(res?.results || []);
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load automation rules.'));
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [activeOrgId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRules(controller.signal);
    return () => controller.abort();
  }, [loadRules]);

  async function handleSave(payload) {
    setSaving(true);
    try {
      if (editingRule) {
        await updateAutomationRule(editingRule.id, payload, DEMO_ACTOR_ID);
        showToast('Automation rule updated.');
      } else {
        await createAutomationRule(
          { ...payload, organization: activeOrgId },
          DEMO_ACTOR_ID
        );
        showToast('Automation rule created.');
      }
      setBuilderOpen(false);
      setEditingRule(null);
      await loadRules();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to save automation rule.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(rule) {
    try {
      const updated = await toggleAutomationRule(rule.id, DEMO_ACTOR_ID);
      showToast(
        `${updated.is_enabled ? 'Enabled' : 'Paused'} "${updated.name}".`
      );
      await loadRules();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to toggle rule.'), 'error');
    }
  }

  async function handleExpandExecutions(ruleId) {
    if (expandedRuleId === ruleId) {
      setExpandedRuleId(null);
      return;
    }
    setExpandedRuleId(ruleId);
    setLoadingExecId(ruleId);
    try {
      const res = await listAutomationExecutions(ruleId);
      setExecutionsByRule((prev) => ({ ...prev, [ruleId]: res?.results || [] }));
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to load execution logs.'), 'error');
    } finally {
      setLoadingExecId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAutomationRule(deleteTarget.id, DEMO_ACTOR_ID);
      showToast(`Deleted rule "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadRules();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete rule.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <Lock className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">
          Administrator Access Required
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Only organization administrators can create, enable, or modify workflow automation rules.
        </p>
        <Link
          to="/tasks"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Back to All Tasks
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Automation Rules
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Declarative, loop-guarded triggers that automate notifications, reminders, and task updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingRule(null);
            setBuilderOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Rule
        </button>
      </header>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      {builderOpen && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-900">
            {editingRule ? 'Edit Automation Rule' : 'Create Automation Rule'}
          </h2>
          <AutomationRuleBuilder
            key={editingRule?.id || 'new'}
            initialValues={editingRule || {}}
            submitting={saving}
            onSubmit={handleSave}
            onCancel={() => {
              setBuilderOpen(false);
              setEditingRule(null);
            }}
          />
        </section>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-24 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : rules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Zap className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No automation rules yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Add a rule to automatically notify assignees, record activity, or escalate overdue work.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => {
            const expanded = expandedRuleId === rule.id;
            return (
              <article
                key={rule.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Zap
                        className={`h-4 w-4 shrink-0 ${
                          rule.is_enabled ? 'text-blue-600' : 'text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold text-slate-900">
                        {rule.name}
                      </h3>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          rule.is_enabled
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-50 text-slate-500'
                        }`}
                      >
                        {rule.is_enabled ? 'Enabled' : 'Paused'}
                      </span>
                    </div>
                    {rule.description && (
                      <p className="mt-1 text-xs text-slate-600">{rule.description}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        <strong className="font-medium text-slate-700">Trigger:</strong>{' '}
                        {AUTOMATION_TRIGGER_LABEL[rule.trigger] || rule.trigger}
                      </span>
                      <span>
                        {(rule.conditions || []).length} condition(s) ·{' '}
                        {(rule.actions || []).length} action(s)
                      </span>
                      <span className="tabular-nums">
                        {rule.execution_count || 0} execution(s)
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggle(rule)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        rule.is_enabled
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      {rule.is_enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRule(rule);
                        setBuilderOpen(true);
                      }}
                      aria-label={`Edit ${rule.name}`}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rule)}
                      aria-label={`Delete ${rule.name}`}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() => handleExpandExecutions(rule.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Execution History
                  </button>
                  {expanded && (
                    <div className="mt-2.5">
                      <AutomationExecutionHistory
                        executions={executionsByRule[rule.id] || []}
                        loading={loadingExecId === rule.id}
                      />
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete automation rule"
        description={`Delete "${deleteTarget?.name || ''}" and its execution history?`}
        confirmLabel="Delete Rule"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
