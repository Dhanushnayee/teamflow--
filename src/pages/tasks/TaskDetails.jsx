import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Clock,
  FolderKanban,
  LayoutTemplate,
  Pencil,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';
import RecurrenceSettings from '../../components/tasks/RecurrenceSettings.jsx';
import RelatedTasksPanel from '../../components/tasks/RelatedTasksPanel.jsx';
import SLADetails from '../../components/tasks/SLADetails.jsx';
import SubtaskList from '../../components/tasks/SubtaskList.jsx';
import TaskActivity from '../../components/tasks/TaskActivity.jsx';
import TaskAttachments from '../../components/tasks/TaskAttachments.jsx';
import TaskChecklist from '../../components/tasks/TaskChecklist.jsx';
import TaskComments from '../../components/tasks/TaskComments.jsx';
import TaskDependencyPanel from '../../components/tasks/TaskDependencyPanel.jsx';
import TaskForm from '../../components/tasks/TaskForm.jsx';
import TaskReminderSettings from '../../components/tasks/TaskReminderSettings.jsx';
import TaskTimeEntries from '../../components/tasks/TaskTimeEntries.jsx';
import TaskTimeTracker from '../../components/tasks/TaskTimeTracker.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { recordRecentWorkspaceItem } from '../../services/preferencesService.js';
import { listProjects } from '../../services/projectService.js';
import {
  deleteTask,
  getTask,
  listTaskActivities,
  listTaskAttachments,
  listTaskComments,
  listTasks,
  updateTask,
  updateTaskStatus,
} from '../../services/taskService.js';
import {
  createTaskTemplate,
  getTaskSLA,
  listChecklist,
  listDependencies,
  listRelatedTasks,
  listSubtasks,
  listTaskRecurrences,
  listTimeEntries,
  listWorkflows,
} from '../../services/taskAutomationService.js';
import { listTeams } from '../../services/teamService.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';
import { formatShortDate } from '../../utils/projectHelpers.js';
import {
  DEMO_ACTOR_ID,
  TASK_PRIORITY_DOT,
  TASK_PRIORITY_OPTIONS,
  TASK_PRIORITY_TEXT,
  TASK_STATUS_DOT,
  TASK_STATUS_OPTIONS,
  TASK_STATUS_TEXT,
} from '../../utils/taskHelpers.js';

export default function TaskDetails() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { activeOrgId, showToast } = useOrganization();
  const { profile } = usePreferences();
  const isAdmin = !profile || profile.role === 'organization_admin';

  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [activities, setActivities] = useState([]);

  // Phase 14 state
  const [subtaskData, setSubtaskData] = useState({
    parent_task: null,
    completed_count: 0,
    total_count: 0,
    results: [],
  });
  const [checklistData, setChecklistData] = useState({
    completed_count: 0,
    total_count: 0,
    results: [],
  });
  const [depData, setDepData] = useState({
    has_unfinished_blocker: false,
    blocked_by: [],
    blocking: [],
  });
  const [relatedTasks, setRelatedTasks] = useState([]);
  const [projectTasks, setProjectTasks] = useState([]);
  const [timeData, setTimeData] = useState({
    total_minutes: 0,
    total_hours: 0,
    estimated_hours: null,
    active_timer: null,
    results: [],
  });
  const [sla, setSla] = useState({ configured: false });
  const [recurrence, setRecurrence] = useState(null);
  const [workflowStatuses, setWorkflowStatuses] = useState([]);

  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTaskBundle = useCallback(
    async (signal) => {
      if (!taskId) return;
      setLoading(true);
      setError('');
      try {
        const [
          taskData,
          commentsRes,
          attachmentsRes,
          activitiesRes,
          subRes,
          checkRes,
          depRes,
          relRes,
          timeRes,
          slaRes,
        ] = await Promise.all([
          getTask(taskId, signal),
          listTaskComments(taskId, signal),
          listTaskAttachments(taskId, signal),
          listTaskActivities(taskId, signal),
          listSubtasks(taskId, signal).catch(() => ({
            parent_task: null,
            completed_count: 0,
            total_count: 0,
            results: [],
          })),
          listChecklist(taskId, signal).catch(() => ({
            completed_count: 0,
            total_count: 0,
            results: [],
          })),
          listDependencies(taskId, signal).catch(() => ({
            has_unfinished_blocker: false,
            blocked_by: [],
            blocking: [],
          })),
          listRelatedTasks(taskId, signal).catch(() => ({ results: [] })),
          listTimeEntries(taskId, signal).catch(() => ({
            total_minutes: 0,
            total_hours: 0,
            estimated_hours: null,
            active_timer: null,
            results: [],
          })),
          getTaskSLA(taskId, signal).catch(() => ({ configured: false })),
        ]);
        if (signal?.aborted) return;
        setTask(taskData);
        if (taskData?.id) {
          recordRecentWorkspaceItem('task', taskData.id).catch(() => {});
        }
        setComments(commentsRes?.results || []);
        setAttachments(attachmentsRes?.results || []);
        setActivities(activitiesRes?.results || []);
        setSubtaskData(subRes);
        setChecklistData(checkRes);
        setDepData(depRes);
        setRelatedTasks(relRes?.results || []);
        setTimeData(timeRes);
        setSla(slaRes);

        if (taskData?.project && taskData?.organization) {
          Promise.all([
            listTasks(
              { organization: taskData.organization, project: taskData.project, page_size: 50 },
              signal
            ).catch(() => ({ results: [] })),
            listTaskRecurrences(taskData.organization, signal).catch(() => ({ results: [] })),
            listWorkflows(taskData.organization, signal).catch(() => ({ results: [] })),
          ]).then(([projTasksRes, recRes, wfRes]) => {
            if (signal?.aborted) return;
            setProjectTasks(projTasksRes?.results || []);
            const matchRec = (recRes?.results || []).find(
              (r) => Number(r.template_task) === Number(taskData.id) && r.status !== 'cancelled'
            );
            setRecurrence(matchRec || null);
            const defaultWf =
              (wfRes?.results || []).find((w) => w.is_default) ||
              (wfRes?.results || [])[0];
            setWorkflowStatuses(defaultWf?.statuses || []);
          });
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Task not found.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [taskId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadTaskBundle(controller.signal);
    return () => controller.abort();
  }, [loadTaskBundle]);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    Promise.all([
      listProjects({ organization: activeOrgId, page_size: 50 }, controller.signal),
      listTeams({ organization: activeOrgId, page_size: 50 }, controller.signal),
      listOrganizationEmployees(activeOrgId, { page_size: 100 }, controller.signal),
    ])
      .then(([projRes, teamRes, empRes]) => {
        if (controller.signal.aborted) return;
        setProjects(projRes?.results || []);
        setTeams(teamRes?.results || []);
        setEmployees(empRes?.results || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [activeOrgId]);

  const statusOptions =
    workflowStatuses.length > 0
      ? workflowStatuses.map((s) => ({ value: s.slug, label: s.label }))
      : TASK_STATUS_OPTIONS;

  async function handleSaveEdit(payload) {
    setSaving(true);
    setServerErrors({});
    try {
      await updateTask(taskId, payload, DEMO_ACTOR_ID);
      setEditing(false);
      showToast('Task updated.');
      await loadTaskBundle();
    } catch (err) {
      setServerErrors(extractApiFieldErrors(err));
      showToast(extractApiErrorMessage(err, 'Failed to save changes.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(nextStatus) {
    if (!task || task.status === nextStatus) return;
    setSaving(true);
    try {
      const updated = await updateTaskStatus(task.id, { status: nextStatus }, DEMO_ACTOR_ID);
      showToast(`Moved ${updated.task_key} to ${updated.status_label}.`);
      await loadTaskBundle();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to update status.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickField(field, value) {
    if (!task) return;
    setSaving(true);
    try {
      const payload =
        field === 'assignee' ? { assignee: value ? Number(value) : null } : { [field]: value };
      await updateTask(task.id, payload, DEMO_ACTOR_ID);
      showToast('Task updated.');
      await loadTaskBundle();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to update task.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAsTemplate() {
    if (!task) return;
    setSavingTemplate(true);
    try {
      const tpl = await createTaskTemplate(
        {
          organization: task.organization,
          name: `${task.title} Template`,
          description: task.description || '',
          default_priority: task.priority || 'medium',
          default_status: task.status || 'todo',
          estimated_hours: task.estimated_hours ?? null,
          default_labels: Array.isArray(task.tags)
            ? task.tags.map((t) => t.name || t).filter(Boolean)
            : [],
          checklist_items: (checklistData.results || []).map((c) => c.title),
          subtasks: (subtaskData.results || []).map((s) => s.title),
        },
        DEMO_ACTOR_ID
      );
      showToast(`Saved template "${tpl.name}".`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to save task as template.'), 'error');
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await deleteTask(task.id);
      showToast(`Deleted task ${task.task_key}.`);
      navigate('/tasks');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete task.'), 'error');
      setDeleting(false);
    }
  }

  if (loading && !task) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-100" />
        <div className="h-10 w-2/3 animate-pulse rounded bg-slate-100" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="h-72 animate-pulse rounded-xl bg-slate-100 lg:col-span-2" />
          <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-rose-500" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">Task Not Found</h1>
        <p className="mt-1 text-sm text-slate-500">
          {error || 'This task may have been removed.'}
        </p>
        <Link
          to="/tasks"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to All Tasks
        </Link>
      </div>
    );
  }

  const activeStatusMeta = workflowStatuses.find((s) => s.slug === task.status);
  const displayStatusLabel = activeStatusMeta?.label || task.status_label;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 font-medium hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All Tasks
            </Link>
            <span>/</span>
            <span className="font-mono font-semibold text-slate-700">
              {task.task_key}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {task.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                TASK_STATUS_TEXT[task.status] || 'text-slate-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeStatusMeta?.color ? '' : TASK_STATUS_DOT[task.status] || 'bg-slate-400'
                }`}
                style={
                  activeStatusMeta?.color
                    ? { backgroundColor: activeStatusMeta.color }
                    : undefined
                }
                aria-hidden="true"
              />
              {displayStatusLabel}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                TASK_PRIORITY_TEXT[task.priority] || 'text-slate-600'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  TASK_PRIORITY_DOT[task.priority] || 'bg-slate-400'
                }`}
                aria-hidden="true"
              />
              {task.priority_label} Priority
            </span>
            {task.is_overdue && (
              <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Overdue
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingTemplate}
            onClick={handleSaveAsTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <LayoutTemplate className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Save as Template
          </button>
          <button
            type="button"
            onClick={() => {
              setServerErrors({});
              setEditing((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
          >
            {editing ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel Edit
              </>
            ) : (
              <>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit Task
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>

      {depData.has_unfinished_blocker && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">This task has unfinished blocking dependencies.</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Complete or cancel upstream blocker tasks before moving this item to Done.
            </p>
          </div>
        </div>
      )}

      {editing ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-900">Edit Task</h2>
          <TaskForm
            initialValues={task}
            projects={projects}
            teams={teams}
            employees={employees}
            submitLabel="Save Changes"
            submitting={saving}
            serverErrors={serverErrors}
            onSubmit={handleSaveEdit}
            onCancel={() => setEditing(false)}
          />
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Description & Labels */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Description</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {task.description || 'No description added for this task yet.'}
              </p>

              {Array.isArray(task.tags) && task.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
                  {task.tags.map((tag) => (
                    <span
                      key={tag.id || tag.name}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: tag.color || '#64748B' }}
                        aria-hidden="true"
                      />
                      {tag.name}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Subtasks */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <SubtaskList
                taskId={task.id}
                subtasks={subtaskData.results || []}
                parentTask={subtaskData.parent_task}
                completedCount={subtaskData.completed_count || 0}
                totalCount={subtaskData.total_count || 0}
                employees={employees}
                statuses={workflowStatuses}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>

            {/* Checklist */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <TaskChecklist
                taskId={task.id}
                items={checklistData.results || []}
                completedCount={checklistData.completed_count || 0}
                totalCount={checklistData.total_count || 0}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>

            {/* Dependencies & Graph */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <TaskDependencyPanel
                task={task}
                blockedBy={depData.blocked_by || []}
                blocking={depData.blocking || []}
                hasUnfinishedBlocker={Boolean(depData.has_unfinished_blocker)}
                candidateTasks={projectTasks}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>

            {/* Attachments */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">
                Attachments ({attachments.length})
              </h2>
              <TaskAttachments
                taskId={task.id}
                attachments={attachments}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>

            {/* Comments */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">
                Comments ({comments.length})
              </h2>
              <TaskComments
                taskId={task.id}
                comments={comments}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>
          </div>

          <aside className="space-y-6">
            {/* Overview & Assignees */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Task Overview</h2>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-500">Status</label>
                  <select
                    disabled={saving}
                    value={task.status}
                    onChange={(e) => handleQuickStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {statusOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-500">Priority</label>
                  <select
                    disabled={saving}
                    value={task.priority}
                    onChange={(e) => handleQuickField('priority', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {TASK_PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-500">Assignee</label>
                  <select
                    disabled={saving}
                    value={task.assignee ? String(task.assignee) : ''}
                    onChange={(e) => handleQuickField('assignee', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 border-t border-slate-100 pt-2 text-xs">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                    Project
                  </dt>
                  <dd>
                    <Link
                      to={`/projects/${task.project}`}
                      className="font-medium text-blue-600 hover:text-blue-700"
                    >
                      {task.project_name}
                    </Link>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Team
                  </dt>
                  <dd className="font-medium text-slate-800">
                    {task.team_name || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    Created By
                  </dt>
                  <dd className="font-medium text-slate-800">
                    {task.created_by_details?.full_name || 'System'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    Start / Due
                  </dt>
                  <dd className="font-medium text-slate-800 tabular-nums">
                    {formatShortDate(task.start_date)} → {formatShortDate(task.due_date)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Hours
                  </dt>
                  <dd className="font-medium text-slate-800 tabular-nums">
                    {timeData.total_hours ?? task.actual_hours ?? 0}h / {task.estimated_hours ?? '—'}h
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-slate-500">Updated</dt>
                  <dd className="text-slate-600 tabular-nums">
                    {formatRelativeTimestamp(task.updated_at)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Time Tracking */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Time Tracking</h2>
              <TaskTimeTracker
                taskId={task.id}
                activeTimer={timeData.active_timer}
                totalMinutes={timeData.total_minutes || 0}
                estimatedHours={task.estimated_hours}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
              <TaskTimeEntries
                entries={timeData.results || []}
                actorId={DEMO_ACTOR_ID}
                isAdmin={isAdmin}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>

            {/* SLA & Reminders */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">SLA &amp; Reminders</h2>
              <SLADetails sla={sla} taskStatus={task.status} />
              <TaskReminderSettings
                taskId={task.id}
                sla={sla}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>

            {/* Recurrence */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Recurrence</h2>
              <RecurrenceSettings
                task={task}
                recurrence={recurrence}
                actorId={DEMO_ACTOR_ID}
                onChange={() => loadTaskBundle()}
                onToast={showToast}
              />
            </section>

            {/* Related Tasks */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Related Tasks ({relatedTasks.length})
              </h2>
              <RelatedTasksPanel tasks={relatedTasks} />
            </section>

            {/* Activity History */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">
                Activity History
              </h2>
              <TaskActivity activities={activities} />
            </section>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete task"
        description={`Permanently delete ${task.task_key} ("${task.title}") along with its comments, attachments, and activity log?`}
        confirmLabel="Delete Task"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
