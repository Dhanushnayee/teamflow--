import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, GitBranch, List, Plus, RefreshCw, X } from 'lucide-react';
import KanbanBoardWidget from '../../components/tasks/KanbanBoard.jsx';
import TaskDetailsPanel from '../../components/tasks/TaskDetailsPanel.jsx';
import TaskFilters from '../../components/tasks/TaskFilters.jsx';
import TaskForm from '../../components/tasks/TaskForm.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import {
  createTask,
  getKanbanBoard,
  updateTaskStatus,
} from '../../services/taskService.js';
import { listTeams } from '../../services/teamService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';

export default function KanbanBoardPage() {
  const { activeOrgId, showToast } = useOrganization();
  const { profile } = usePreferences();
  const isAdmin = !profile || profile.role === 'organization_admin';
  const [filters, setFilters] = useState({
    search: '',
    project: 'all',
    team: 'all',
    assignee: 'all',
    priority: 'all',
  });
  const [columns, setColumns] = useState([]);
  const [totalTasks, setTotalTasks] = useState(0);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const [quickCreateStatus, setQuickCreateStatus] = useState(null);
  const [creating, setCreating] = useState(false);
  const [createErrors, setCreateErrors] = useState({});

  const loadRefs = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      try {
        const [projRes, teamRes, empRes] = await Promise.all([
          listProjects({ organization: activeOrgId, page_size: 50 }, signal),
          listTeams({ organization: activeOrgId, page_size: 50 }, signal),
          listOrganizationEmployees(activeOrgId, { page_size: 100 }, signal),
        ]);
        if (signal?.aborted) return;
        setProjects(projRes?.results || []);
        setTeams(teamRes?.results || []);
        setEmployees(empRes?.results || []);
      } catch {
        // Non-blocking reference dropdown load
      }
    },
    [activeOrgId]
  );

  const loadBoard = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const params = { organization: activeOrgId };
        if (filters.search.trim()) params.search = filters.search.trim();
        if (filters.project !== 'all') params.project = filters.project;
        if (filters.team !== 'all') params.team = filters.team;
        if (filters.assignee !== 'all') params.assignee = filters.assignee;
        if (filters.priority !== 'all') params.priority = filters.priority;

        const data = await getKanbanBoard(params, signal);
        if (signal?.aborted) return;
        setColumns(data?.columns || []);
        setTotalTasks(data?.total_tasks ?? 0);
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load Kanban board.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeOrgId, filters]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRefs(controller.signal);
    return () => controller.abort();
  }, [loadRefs]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      loadBoard(controller.signal);
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadBoard]);

  const handleOpenQuickCreate = useCallback((status) => {
    setCreateErrors({});
    setQuickCreateStatus(status);
  }, []);

  const handleSelectTask = useCallback((task) => {
    setSelectedTaskId(task.id);
  }, []);

  const handleMoveTask = useCallback(
    async ({
      task,
      nextStatus,
      nextPosition,
      optimisticColumns,
      previousColumns,
    }) => {
      setColumns(optimisticColumns);
      try {
        const updated = await updateTaskStatus(
          task.id,
          { status: nextStatus, position: nextPosition },
          DEMO_ACTOR_ID
        );
        if (task.status !== nextStatus) {
          showToast(`Moved ${updated.task_key} to ${updated.status_label}.`);
        }
        setColumns((current) =>
          current.map((col) => ({
            ...col,
            tasks: col.tasks.map((item) => (item.id === updated.id ? updated : item)),
          }))
        );
      } catch (err) {
        setColumns(previousColumns);
        showToast(
          extractApiErrorMessage(err, 'Could not move task. Changes were reverted.'),
          'error'
        );
      }
    },
    [showToast]
  );

  async function handleQuickCreate(payload) {
    setCreating(true);
    setCreateErrors({});
    try {
      const created = await createTask(
        { ...payload, organization: activeOrgId },
        DEMO_ACTOR_ID
      );
      showToast(`Created ${created.task_key}.`);
      setQuickCreateStatus(null);
      await loadBoard();
    } catch (err) {
      setCreateErrors(extractApiFieldErrors(err));
      showToast(extractApiErrorMessage(err, 'Failed to create task.'), 'error');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="kanban-page min-w-0 space-y-5 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Kanban Board
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Drag tasks across workflow stages ({totalTasks} tasks shown).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Link
              to="/tasks/workflows"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <GitBranch className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Workflow
            </Link>
          )}
          <Link
            to="/tasks"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <List className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Table View
          </Link>
          <button
            type="button"
            onClick={() => handleOpenQuickCreate('todo')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Task
          </button>
        </div>
      </header>

      <TaskFilters
        filters={filters}
        projects={projects}
        teams={teams}
        employees={employees}
        showStatus={false}
        showDueDate={false}
        showSort={false}
        onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onReset={() =>
          setFilters({
            search: '',
            project: 'all',
            team: 'all',
            assignee: 'all',
            priority: 'all',
          })
        }
      />

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadBoard()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {loading && columns.length === 0 ? (
        <div className="kanban-no-scrollbar flex gap-4 overflow-x-auto pb-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-[460px] w-[308px] shrink-0 animate-pulse rounded-2xl border border-slate-200 bg-slate-100"
            />
          ))}
        </div>
      ) : (
        <KanbanBoardWidget
          columns={columns}
          selectedTaskId={selectedTaskId}
          onMoveTask={handleMoveTask}
          onAddTask={handleOpenQuickCreate}
          onSelectTask={handleSelectTask}
        />
      )}

      <TaskDetailsPanel
        taskId={selectedTaskId}
        employees={employees}
        actorId={DEMO_ACTOR_ID}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={() => loadBoard()}
        onToast={showToast}
      />

      {quickCreateStatus && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creating) {
              setQuickCreateStatus(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick create task"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-lg font-semibold text-slate-900">Create Task</h2>
              <button
                type="button"
                disabled={creating}
                onClick={() => setQuickCreateStatus(null)}
                aria-label="Close create task modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <TaskForm
              initialValues={{
                status: quickCreateStatus,
                project: filters.project !== 'all' ? filters.project : '',
                team: filters.team !== 'all' ? filters.team : '',
                assignee: filters.assignee !== 'all' ? filters.assignee : '',
                priority: filters.priority !== 'all' ? filters.priority : 'medium',
              }}
              projects={projects}
              teams={teams}
              employees={employees}
              submitting={creating}
              serverErrors={createErrors}
              onSubmit={handleQuickCreate}
              onCancel={() => !creating && setQuickCreateStatus(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
