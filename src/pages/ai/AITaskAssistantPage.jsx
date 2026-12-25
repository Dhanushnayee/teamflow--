import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  executeAiTask,
  getAiTaskSuggestions,
  parseAiTask,
  previewAiTask,
} from '../../services/aiService.js';
import { listProjects } from '../../services/projectService.js';
import { updateTask } from '../../services/taskService.js';
import { formatAiErrorMessage } from '../../utils/aiHelpers.js';
import AIAssistantLayout from '../../components/ai/AIAssistantLayout.jsx';
import AIActionPreview from '../../components/ai/AIActionPreview.jsx';
import AIResponseLoader from '../../components/ai/AIResponseLoader.jsx';
import AITaskSuggestionCard from '../../components/ai/AITaskSuggestionCard.jsx';
import AIConfirmationDialog from '../../components/ai/AIConfirmationDialog.jsx';

export default function AITaskAssistantPage() {
  const { activeOrgId, showToast } = useOrganization();
  const [prompt, setPrompt] = useState('');
  const [validation, setValidation] = useState(null);
  const [createdTask, setCreatedTask] = useState(null);
  const [projects, setProjects] = useState([]);
  const [fallbackProject, setFallbackProject] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [pendingOverride, setPendingOverride] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState('');

  const loadSuggestions = useCallback(async () => {
    try {
      const res = await getAiTaskSuggestions();
      setSuggestions(res?.results || []);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    loadSuggestions();
    if (!activeOrgId) return;
    listProjects({ organization: activeOrgId, page_size: 50 })
      .then((res) => setProjects(res?.results || []))
      .catch(() => {});
  }, [activeOrgId, loadSuggestions]);

  async function handleParse(e) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setParsing(true);
    setError('');
    setCreatedTask(null);
    setValidation(null);
    try {
      const res = await parseAiTask(prompt.trim());
      setValidation(res);
    } catch (err) {
      setError(formatAiErrorMessage(err));
    } finally {
      setParsing(false);
    }
  }

  async function handleAttachProject(projectId) {
    setFallbackProject(projectId);
    if (!validation?.preview) return;
    const rechecked = await previewAiTask({ ...validation.preview, project_id: Number(projectId) });
    setValidation(rechecked);
  }

  async function handleConfirmCreate(preview) {
    setExecuting(true);
    setError('');
    try {
      const res = await executeAiTask(preview, true);
      setCreatedTask(res.task);
      setValidation(null);
      setPrompt('');
      setFallbackProject('');
      showToast(`Task created: ${res.task.task_key || res.task.title}`);
      await loadSuggestions();
    } catch (err) {
      setError(formatAiErrorMessage(err));
    } finally {
      setExecuting(false);
    }
  }

  async function handleConfirmPriorityOverride() {
    if (!pendingOverride) return;
    setExecuting(true);
    try {
      await updateTask(pendingOverride.task_id, { priority: pendingOverride.suggested_priority });
      showToast(`Updated ${pendingOverride.task_key || pendingOverride.title} to ${pendingOverride.suggested_priority}.`);
      setPendingOverride(null);
      await loadSuggestions();
    } catch (err) {
      showToast(formatAiErrorMessage(err, 'Unable to update priority.'), 'error');
    } finally {
      setExecuting(false);
    }
  }

  return (
    <AIAssistantLayout
      title="AI Task Assistant"
      subtitle="Describe tasks in plain English, review the validated preview, and confirm before anything is written."
    >
      <form onSubmit={handleParse} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <label htmlFor="ai-task-prompt" className="block text-xs font-semibold text-slate-800">
          Natural-Language Task Request
        </label>
        <textarea
          id="ai-task-prompt"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder='Example: "Create a high-priority task for the mobile redesign API integration due 2026-12-30"'
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-400">
            AI never writes directly to the database — confirmation is always required.
          </p>
          <button
            type="submit"
            disabled={parsing || !prompt.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {parsing ? 'Parsing...' : 'Parse & Preview Task'}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {parsing && <AIResponseLoader label="Extracting task fields and validating organization references..." />}

      {validation && !validation.preview?.project && projects.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <span>Select a project to complete validation:</span>
          <select
            value={fallbackProject}
            onChange={(e) => handleAttachProject(e.target.value)}
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs text-slate-800"
          >
            <option value="">Choose project...</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>{p.name}</option>
            ))}
          </select>
        </div>
      )}

      <AIActionPreview
        validation={validation}
        busy={executing}
        onCancel={() => setValidation(null)}
        onConfirm={handleConfirmCreate}
      />

      {createdTask && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <span>
            Task confirmed and created:{' '}
            <strong>{createdTask.task_key ? `${createdTask.task_key} — ` : ''}{createdTask.title}</strong>
          </span>
          <Link to={`/tasks/${createdTask.id}`} className="font-semibold underline">
            Open Task
          </Link>
        </div>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Smart Task Prioritization</h2>
          <p className="text-xs text-slate-500">
            Computed from real due dates, dependencies, priority, and open assignment counts. Priorities never change automatically.
          </p>
        </div>
        {suggestions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-xs text-slate-400">
            No open tasks available to prioritize.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {suggestions.map((s) => (
              <AITaskSuggestionCard
                key={s.task_id}
                suggestion={s}
                onApplyOverride={setPendingOverride}
              />
            ))}
          </div>
        )}
      </section>

      <AIConfirmationDialog
        open={Boolean(pendingOverride)}
        title="Confirm Priority Update"
        message={
          pendingOverride
            ? `Update "${pendingOverride.title}" from ${pendingOverride.current_priority} to ${pendingOverride.suggested_priority}?`
            : ''
        }
        confirmLabel="Update Priority"
        busy={executing}
        onCancel={() => setPendingOverride(null)}
        onConfirm={handleConfirmPriorityOverride}
      />
    </AIAssistantLayout>
  );
}
