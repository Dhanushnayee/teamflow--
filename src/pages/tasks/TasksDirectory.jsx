import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, Columns3, Plus, RefreshCw } from 'lucide-react';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';
import TaskDetailsPanel from '../../components/tasks/TaskDetailsPanel.jsx';
import TaskFilters from '../../components/tasks/TaskFilters.jsx';
import TaskTable from '../../components/tasks/TaskTable.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { deleteTask, listTasks } from '../../services/taskService.js';
import { listTeams } from '../../services/teamService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';

export default function TasksDirectory() {
  const { activeOrgId, showToast } = useOrganization();
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState({
    search: '',
    project: searchParams.get('project') || 'all',
    team: searchParams.get('team') || 'all',
    assignee: 'all',
    status: searchParams.get('status') || 'all',
    priority: 'all',
    due_date: searchParams.get('due_date') || '',
    sort: '-updated_at',
  });
  const [page, setPage] = useState(1);
  const [tasksData, setTasksData] = useState({
    count: 0,
    page: 1,
    total_pages: 1,
    results: [],
  });
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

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

  const loadTasks = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const params = {
          organization: activeOrgId,
          page,
          page_size: 10,
          sort: filters.sort,
        };
        if (filters.search.trim()) params.search = filters.search.trim();
        if (filters.project !== 'all') params.project = filters.project;
        if (filters.team !== 'all') params.team = filters.team;
        if (filters.assignee !== 'all') params.assignee = filters.assignee;
        if (filters.status !== 'all') params.status = filters.status;
        if (filters.priority !== 'all') params.priority = filters.priority;
        if (filters.due_date) params.due_date = filters.due_date;

        const data = await listTasks(params, signal);
        if (signal?.aborted) return;
        setTasksData(data);
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load tasks.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeOrgId, filters, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRefs(controller.signal);
    return () => controller.abort();
  }, [loadRefs]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      loadTasks(controller.signal);
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadTasks]);

  function handleFilterChange(patch) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }

  function handleReset() {
    setFilters({
      search: '',
      project: 'all',
      team: 'all',
      assignee: 'all',
      status: 'all',
      priority: 'all',
      due_date: '',
      sort: '-updated_at',
    });
    setPage(1);
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteTask(pendingDelete.id);
      showToast(`Deleted task ${pendingDelete.task_key}.`);
      if (selectedTaskId === pendingDelete.id) setSelectedTaskId(null);
      setPendingDelete(null);
      await loadTasks();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete task.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            All Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, sort, and manage tasks across projects ({tasksData.count} total).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/tasks/board"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Columns3 className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Kanban Board
          </Link>
          <Link
            to="/tasks/create"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Task
          </Link>
        </div>
      </header>

      <TaskFilters
        filters={filters}
        projects={projects}
        teams={teams}
        employees={employees}
        onChange={handleFilterChange}
        onReset={handleReset}
      />

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadTasks()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      <TaskTable
        tasks={tasksData.results || []}
        loading={loading}
        page={tasksData.page || page}
        totalPages={tasksData.total_pages || 1}
        totalCount={tasksData.count || 0}
        onPageChange={setPage}
        onSelectTask={(task) => setSelectedTaskId(task.id)}
        onDeleteTask={(task) => setPendingDelete(task)}
      />

      <TaskDetailsPanel
        taskId={selectedTaskId}
        employees={employees}
        actorId={DEMO_ACTOR_ID}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={() => loadTasks()}
        onToast={showToast}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete task"
        description={
          pendingDelete
            ? `Permanently delete ${pendingDelete.task_key} ("${pendingDelete.title}") along with its comments and attachments?`
            : ''
        }
        confirmLabel="Delete Task"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setPendingDelete(null)}
      />
    </div>
  );
}
