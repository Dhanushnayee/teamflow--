import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, LayoutTemplate } from 'lucide-react';
import TaskForm from '../../components/tasks/TaskForm.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { createTask } from '../../services/taskService.js';
import {
  createTaskFromTemplate,
  listTaskTemplates,
} from '../../services/taskAutomationService.js';
import { listTeams } from '../../services/teamService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';

export default function CreateTask() {
  const { activeOrgId, showToast } = useOrganization();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [serverErrors, setServerErrors] = useState({});

  const presetStatus = searchParams.get('status') || 'todo';
  const presetProject = searchParams.get('project') || '';
  const presetTemplate = searchParams.get('template') || '';

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      listProjects({ organization: activeOrgId, page_size: 50 }, controller.signal),
      listTeams({ organization: activeOrgId, page_size: 50 }, controller.signal),
      listOrganizationEmployees(activeOrgId, { page_size: 100 }, controller.signal),
      listTaskTemplates(activeOrgId, controller.signal).catch(() => ({ results: [] })),
    ])
      .then(([projRes, teamRes, empRes, tplRes]) => {
        if (controller.signal.aborted) return;
        setProjects(projRes?.results || []);
        setTeams(teamRes?.results || []);
        setEmployees(empRes?.results || []);
        const list = tplRes?.results || [];
        setTemplates(list);
        if (presetTemplate && list.some((t) => String(t.id) === presetTemplate)) {
          setSelectedTemplateId(presetTemplate);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          showToast(
            extractApiErrorMessage(err, 'Failed to load form options.'),
            'error'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [activeOrgId, presetTemplate, showToast]);

  const selectedTemplate = templates.find(
    (t) => String(t.id) === String(selectedTemplateId)
  );

  const initialValues = selectedTemplate
    ? {
        title: selectedTemplate.name,
        description: selectedTemplate.description || '',
        priority: selectedTemplate.default_priority || 'medium',
        status: selectedTemplate.default_status || presetStatus,
        estimated_hours: selectedTemplate.estimated_hours ?? '',
        project: presetProject,
        tag_names: selectedTemplate.default_labels || [],
      }
    : { status: presetStatus, project: presetProject };

  async function handleSubmit(payload) {
    setSubmitting(true);
    setServerErrors({});
    try {
      const created = selectedTemplate
        ? await createTaskFromTemplate(selectedTemplate.id, payload, DEMO_ACTOR_ID)
        : await createTask(
            { ...payload, organization: activeOrgId },
            DEMO_ACTOR_ID
          );
      showToast(`Created task ${created.task_key}.`);
      navigate(`/tasks/${created.id}`);
    } catch (err) {
      setServerErrors(extractApiFieldErrors(err));
      showToast(extractApiErrorMessage(err, 'Failed to create task.'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Link
          to="/tasks"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to All Tasks
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Create Task
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Add a new task to a project and assign ownership, dates, and priority.
        </p>
      </div>

      {templates.length > 0 && !loading && (
        <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Start from a Task Template
              </p>
              <p className="text-[11px] text-slate-500">
                Prefills defaults and automatically attaches checklist items &amp; subtasks on save.
              </p>
            </div>
          </div>
          <select
            aria-label="Choose task template"
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none sm:w-64"
          >
            <option value="">Blank task (no template)</option>
            {templates.map((tpl) => (
              <option key={tpl.id} value={String(tpl.id)}>
                {tpl.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        {loading ? (
          <div className="space-y-4">
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          </div>
        ) : (
          <TaskForm
            key={selectedTemplateId || 'blank'}
            initialValues={initialValues}
            projects={projects}
            teams={teams}
            employees={employees}
            submitLabel={selectedTemplate ? 'Create from Template' : 'Create Task'}
            submitting={submitting}
            serverErrors={serverErrors}
            onSubmit={handleSubmit}
            onCancel={() => navigate(-1)}
          />
        )}
      </div>
    </div>
  );
}
