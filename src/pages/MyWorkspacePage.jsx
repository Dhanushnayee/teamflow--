import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CalendarPlus,
  FolderPlus,
  LayoutGrid,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import TaskDetailsPanel from '../components/tasks/TaskDetailsPanel.jsx';
import PinnedProjectsSection from '../components/workspace/PinnedProjectsSection.jsx';
import MyFocusSection from '../components/workspace/MyFocusSection.jsx';
import UpcomingScheduleSection from '../components/workspace/UpcomingScheduleSection.jsx';
import RecentUpdatesSection from '../components/workspace/RecentUpdatesSection.jsx';
import RecentlyViewedSection from '../components/workspace/RecentlyViewedSection.jsx';
import WorkspaceCustomizePanel from '../components/workspace/WorkspaceCustomizePanel.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useOrganization } from '../context/OrganizationContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { listCalendarEvents, listReminders } from '../services/calendarService.js';
import { listFiles } from '../services/fileService.js';
import { listActivityFeed, listNotifications } from '../services/notificationService.js';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../services/organizationService.js';
import {
  getUserWorkspace,
  pinWorkspaceProject,
  recordRecentWorkspaceItem,
  unpinWorkspaceProject,
  updateUserWorkspace,
} from '../services/preferencesService.js';
import { listProjects } from '../services/projectService.js';
import { getMyTasks, listTasks, updateTaskStatus } from '../services/taskService.js';
import { normalizeNavRoleTier } from '../utils/navigationConfig.js';
import {
  DEFAULT_LAYOUT_PREFERENCES,
  buildProductivitySummary,
  categorizeFocusTasks,
  computeProjectProgressMap,
  formatWorkspaceDate,
  getGreetingLabel,
  mergeRecentUpdates,
  reorderPinnedIds,
  resolvePinnedProjects,
  resolveRecentItems,
} from '../utils/workspaceHelpers.js';

export default function MyWorkspacePage() {
  const { user, activeRole, hasPermission } = useAuth();
  const { activeOrgId, showToast } = useOrganization();
  const { profile } = usePreferences();

  const roleTier = normalizeNavRoleTier(activeRole || user?.role);
  const canCreateProject = roleTier !== 'employee' && hasPermission('project.create');
  const canCreateTask = roleTier !== 'employee' && hasPermission('task.create');

  const actorId = user?.membership_id || profile?.id || 1;
  const displayName = user?.full_name || profile?.full_name || 'there';
  const firstName = displayName.split(' ')[0] || displayName;

  const [workspacePref, setWorkspacePref] = useState({
    pinned_project_ids: [],
    recent_projects: [],
    recent_tasks: [],
    layout_preferences: { ...DEFAULT_LAYOUT_PREFERENCES },
  });
  const [projects, setProjects] = useState([]);
  const [allOrgTasks, setAllOrgTasks] = useState([]);
  const [myTasks, setMyTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [events, setEvents] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [activities, setActivities] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [recentFiles, setRecentFiles] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyProjectId, setBusyProjectId] = useState(null);
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [focusTab, setFocusTab] = useState('all');
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const loadWorkspace = useCallback(
    async ({ silent = false, signal } = {}) => {
      if (!activeOrgId) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');

      const now = new Date();
      const rangeEnd = new Date(now.getTime() + 30 * 86400000);

      try {
        const settled = await Promise.allSettled([
          getUserWorkspace(actorId, signal),
          listProjects({ organization: activeOrgId, page_size: 100 }, signal),
          listTasks({ organization: activeOrgId, page_size: 100 }, signal),
          getMyTasks({ organization: activeOrgId, assignee: actorId, tab: 'all' }, signal),
          listCalendarEvents(
            {
              organization: activeOrgId,
              start: now.toISOString(),
              end: rangeEnd.toISOString(),
            },
            actorId,
            signal
          ),
          listReminders(actorId, signal),
          listActivityFeed({ organization: activeOrgId, page_size: 12 }, actorId, signal),
          listNotifications({ organization: activeOrgId, page_size: 10 }, actorId, signal),
          listFiles({ organization: activeOrgId, sort: 'newest', page_size: 6 }, signal, actorId),
          listOrganizationEmployees(activeOrgId, { page_size: 100 }, signal),
        ]);

        if (signal?.aborted) return;

        const [
          wsRes,
          projRes,
          allTasksRes,
          myTasksRes,
          eventsRes,
          remindersRes,
          activityRes,
          notifRes,
          filesRes,
          empRes,
        ] = settled;

        if (wsRes.status === 'fulfilled' && wsRes.value) {
          const nextLayout = {
            ...DEFAULT_LAYOUT_PREFERENCES,
            ...(wsRes.value.layout_preferences || {}),
          };
          setWorkspacePref({
            pinned_project_ids: Array.isArray(wsRes.value.pinned_project_ids)
              ? wsRes.value.pinned_project_ids
              : [],
            recent_projects: Array.isArray(wsRes.value.recent_projects)
              ? wsRes.value.recent_projects
              : [],
            recent_tasks: Array.isArray(wsRes.value.recent_tasks)
              ? wsRes.value.recent_tasks
              : [],
            layout_preferences: nextLayout,
          });
          if (!silent && nextLayout.focus_default_tab) {
            setFocusTab(nextLayout.focus_default_tab);
          }
        }

        if (projRes.status === 'fulfilled') {
          setProjects(Array.isArray(projRes.value?.results) ? projRes.value.results : []);
        }
        if (allTasksRes.status === 'fulfilled') {
          setAllOrgTasks(Array.isArray(allTasksRes.value?.results) ? allTasksRes.value.results : []);
        }
        if (myTasksRes.status === 'fulfilled') {
          setMyTasks(Array.isArray(myTasksRes.value?.results) ? myTasksRes.value.results : []);
        }
        if (eventsRes.status === 'fulfilled') {
          setEvents(Array.isArray(eventsRes.value?.results) ? eventsRes.value.results : []);
        }
        if (remindersRes.status === 'fulfilled') {
          setReminders(
            Array.isArray(remindersRes.value?.results)
              ? remindersRes.value.results
              : Array.isArray(remindersRes.value)
                ? remindersRes.value
                : []
          );
        }
        if (activityRes.status === 'fulfilled') {
          setActivities(Array.isArray(activityRes.value?.results) ? activityRes.value.results : []);
        }
        if (notifRes.status === 'fulfilled') {
          setNotifications(Array.isArray(notifRes.value?.results) ? notifRes.value.results : []);
        }
        if (filesRes.status === 'fulfilled') {
          setRecentFiles(Array.isArray(filesRes.value?.results) ? filesRes.value.results : []);
        }
        if (empRes.status === 'fulfilled') {
          setEmployees(Array.isArray(empRes.value?.results) ? empRes.value.results : []);
        }

        const criticalFailed =
          wsRes.status === 'rejected' &&
          projRes.status === 'rejected' &&
          myTasksRes.status === 'rejected';
        if (criticalFailed) {
          setError(
            extractApiErrorMessage(
              wsRes.reason || projRes.reason || myTasksRes.reason,
              'Unable to load your workspace right now.'
            )
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [activeOrgId, actorId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadWorkspace({ signal: controller.signal });
    return () => controller.abort();
  }, [loadWorkspace]);

  const progressMap = useMemo(
    () => computeProjectProgressMap(projects, allOrgTasks),
    [projects, allOrgTasks]
  );

  const pinnedProjects = useMemo(
    () => resolvePinnedProjects(workspacePref.pinned_project_ids, projects, progressMap),
    [workspacePref.pinned_project_ids, projects, progressMap]
  );

  const focusBuckets = useMemo(() => categorizeFocusTasks(myTasks), [myTasks]);

  const recentUpdates = useMemo(
    () => mergeRecentUpdates({ activities, notifications, files: recentFiles }, 10),
    [activities, notifications, recentFiles]
  );

  const recentProjects = useMemo(
    () => resolveRecentItems(workspacePref.recent_projects, projects),
    [workspacePref.recent_projects, projects]
  );

  const recentTasks = useMemo(
    () => resolveRecentItems(workspacePref.recent_tasks, allOrgTasks.length > 0 ? allOrgTasks : myTasks),
    [workspacePref.recent_tasks, allOrgTasks, myTasks]
  );

  const upcomingCount = useMemo(
    () => events.filter((ev) => ev.status !== 'CANCELLED').length,
    [events]
  );

  const productivitySummary = useMemo(
    () => buildProductivitySummary(focusBuckets, upcomingCount),
    [focusBuckets, upcomingCount]
  );

  const layout = workspacePref.layout_preferences || DEFAULT_LAYOUT_PREFERENCES;
  const compact = Boolean(layout.compact_cards);

  const handlePinProject = useCallback(
    async (projectId) => {
      setBusyProjectId(projectId);
      try {
        const updated = await pinWorkspaceProject(projectId, actorId);
        setWorkspacePref((prev) => ({
          ...prev,
          pinned_project_ids: updated.pinned_project_ids || prev.pinned_project_ids,
        }));
        showToast('Project pinned to your workspace.');
      } catch (err) {
        showToast(extractApiErrorMessage(err, 'Could not pin project.'), 'error');
      } finally {
        setBusyProjectId(null);
      }
    },
    [actorId, showToast]
  );

  const handleUnpinProject = useCallback(
    async (projectId) => {
      setBusyProjectId(projectId);
      try {
        const updated = await unpinWorkspaceProject(projectId, actorId);
        setWorkspacePref((prev) => ({
          ...prev,
          pinned_project_ids: updated.pinned_project_ids || [],
        }));
        showToast('Project unpinned from your workspace.');
      } catch (err) {
        showToast(extractApiErrorMessage(err, 'Could not unpin project.'), 'error');
      } finally {
        setBusyProjectId(null);
      }
    },
    [actorId, showToast]
  );

  const handleMovePinned = useCallback(
    async (fromIndex, toIndex) => {
      const previous = workspacePref.pinned_project_ids;
      const reordered = reorderPinnedIds(previous, fromIndex, toIndex);
      if (reordered === previous) return;
      setWorkspacePref((prev) => ({ ...prev, pinned_project_ids: reordered }));
      try {
        const updated = await updateUserWorkspace({ pinned_project_ids: reordered }, actorId);
        setWorkspacePref((prev) => ({
          ...prev,
          pinned_project_ids: updated.pinned_project_ids || reordered,
        }));
      } catch (err) {
        setWorkspacePref((prev) => ({ ...prev, pinned_project_ids: previous }));
        showToast(extractApiErrorMessage(err, 'Could not reorder pinned projects.'), 'error');
      }
    },
    [actorId, showToast, workspacePref.pinned_project_ids]
  );

  const handleUpdateLayout = useCallback(
    async (patch) => {
      const previous = workspacePref.layout_preferences;
      const next = { ...previous, ...patch };
      setWorkspacePref((prev) => ({ ...prev, layout_preferences: next }));
      if (patch.focus_default_tab) {
        setFocusTab(patch.focus_default_tab);
      }
      setSavingLayout(true);
      try {
        const updated = await updateUserWorkspace({ layout_preferences: next }, actorId);
        setWorkspacePref((prev) => ({
          ...prev,
          layout_preferences: updated.layout_preferences || next,
        }));
      } catch (err) {
        setWorkspacePref((prev) => ({ ...prev, layout_preferences: previous }));
        showToast(extractApiErrorMessage(err, 'Could not save workspace preferences.'), 'error');
      } finally {
        setSavingLayout(false);
      }
    },
    [actorId, showToast, workspacePref.layout_preferences]
  );

  const handleTaskStatusChange = useCallback(
    async (task, nextStatus) => {
      if (task.status === nextStatus) return;
      setUpdatingTaskId(task.id);
      try {
        const updated = await updateTaskStatus(task.id, { status: nextStatus }, actorId);
        showToast(`Moved ${updated.task_key || task.task_key} to ${updated.status_label || nextStatus}.`);
        await loadWorkspace({ silent: true });
      } catch (err) {
        showToast(extractApiErrorMessage(err, 'Could not update task status.'), 'error');
      } finally {
        setUpdatingTaskId(null);
      }
    },
    [actorId, loadWorkspace, showToast]
  );

  const handleOpenTask = useCallback(
    (taskId) => {
      setSelectedTaskId(taskId);
      recordRecentWorkspaceItem('task', taskId, actorId)
        .then((updated) => {
          if (updated?.recent_tasks) {
            setWorkspacePref((prev) => ({ ...prev, recent_tasks: updated.recent_tasks }));
          }
        })
        .catch(() => {});
    },
    [actorId]
  );

  const greeting = getGreetingLabel();
  const formattedDate = formatWorkspaceDate();

  const hasHiddenAll =
    layout.show_pinned_projects === false &&
    layout.show_focus === false &&
    layout.show_schedule === false &&
    layout.show_recent_updates === false &&
    layout.show_recent_items === false;

  return (
    <div className="space-y-6 pb-8">
      {/* Welcome header */}
      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-900">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formattedDate}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {greeting}, {firstName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {loading ? 'Loading your personal launchpad…' : productivitySummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canCreateTask && (
            <Link
              to="/tasks/create"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New task
            </Link>
          )}
          {canCreateProject && (
            <Link
              to="/projects/create"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              New project
            </Link>
          )}
          <Link
            to="/calendar/my-calendar"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Schedule
          </Link>
          <button
            type="button"
            onClick={() => setCustomizeOpen((prev) => !prev)}
            aria-expanded={customizeOpen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Customize
          </button>
          <button
            type="button"
            onClick={() => loadWorkspace({ silent: true })}
            disabled={refreshing}
            aria-label="Refresh workspace"
            title="Refresh workspace"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Compact live summary strip */}
      <section
        aria-label="Personal productivity metrics"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active assigned</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {loading ? '—' : focusBuckets.activeCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overdue</p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              focusBuckets.overdue.length > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {loading ? '—' : focusBuckets.overdue.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {loading ? '—' : focusBuckets.completedCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Upcoming events</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {loading ? '—' : upcomingCount}
          </p>
        </div>
      </section>

      <WorkspaceCustomizePanel
        open={customizeOpen}
        layout={layout}
        saving={savingLayout}
        onClose={() => setCustomizeOpen(false)}
        onUpdateLayout={handleUpdateLayout}
      />

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-300"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      {hasHiddenAll ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <LayoutGrid className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
            All workspace sections are hidden
          </p>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Customize Workspace
          </button>
        </div>
      ) : null}

      {layout.show_pinned_projects !== false ? (
        <PinnedProjectsSection
          pinnedProjects={pinnedProjects}
          allProjects={projects}
          loading={loading}
          busyProjectId={busyProjectId}
          compact={compact}
          onPin={handlePinProject}
          onUnpin={handleUnpinProject}
          onMove={handleMovePinned}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {layout.show_focus !== false ? (
            <MyFocusSection
              focusBuckets={focusBuckets}
              activeTab={focusTab}
              onTabChange={setFocusTab}
              loading={loading}
              updatingTaskId={updatingTaskId}
              compact={compact}
              onStatusChange={handleTaskStatusChange}
              onOpenTask={handleOpenTask}
            />
          ) : null}

          {layout.show_recent_updates !== false ? (
            <RecentUpdatesSection
              updates={recentUpdates}
              loading={loading}
              compact={compact}
            />
          ) : null}
        </div>

        <div className="xl:col-span-4 space-y-5 min-w-0">
          {layout.show_schedule !== false ? (
            <UpcomingScheduleSection
              events={events}
              reminders={reminders}
              loading={loading}
              compact={compact}
            />
          ) : null}

          {layout.show_recent_items !== false ? (
            <RecentlyViewedSection
              recentProjects={recentProjects}
              recentTasks={recentTasks}
              onOpenTask={handleOpenTask}
            />
          ) : null}
        </div>
      </div>

      <TaskDetailsPanel
        taskId={selectedTaskId}
        employees={employees}
        actorId={actorId}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={() => loadWorkspace({ silent: true })}
        onToast={showToast}
      />
    </div>
  );
}
