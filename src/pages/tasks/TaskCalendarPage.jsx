import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronUp,
  Plus,
  X,
} from 'lucide-react';
import TaskDetailsPanel from '../../components/tasks/TaskDetailsPanel.jsx';
import TaskForm from '../../components/tasks/TaskForm.jsx';
import TaskCalendarCard from '../../components/tasks/calendar/TaskCalendarCard.jsx';
import TaskCalendarFilters from '../../components/tasks/calendar/TaskCalendarFilters.jsx';
import TaskCalendarRescheduleModal from '../../components/tasks/calendar/TaskCalendarRescheduleModal.jsx';
import TaskCalendarToolbar from '../../components/tasks/calendar/TaskCalendarToolbar.jsx';
import TaskDayOverflowModal from '../../components/tasks/calendar/TaskDayOverflowModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import {
  createTask,
  getTaskCalendar,
  updateTask,
  updateTaskStatus,
} from '../../services/taskService.js';
import { normalizeNavRoleTier } from '../../utils/navigationConfig.js';
import {
  MONTH_VISIBLE_TASKS_LIMIT,
  WEEKDAY_LABELS,
  formatDisplayDate,
  getCalendarHeading,
  getMonthGridDays,
  getTodayKey,
  getVisibleDateRange,
  getWeekDays,
  groupTasksByDueDate,
  isTaskOverdueLocal,
  shiftCalendarDate,
  sortCalendarTasks,
} from '../../utils/taskCalendarHelpers.js';

const EMPTY_FILTERS = {
  search: '',
  team: 'all',
  project: 'all',
  assignee: 'all',
  status: 'all',
  priority: 'all',
  quickFilter: '',
};

const ROLE_HEADER_COPY = {
  admin: {
    title: 'Task Calendar',
    subtitle: 'Organization-wide task schedule, team deadlines, and overdue priorities.',
    badge: 'Organization View',
  },
  manager: {
    title: 'Task Calendar',
    subtitle: 'Track due dates and deliverables across your authorized teams and projects.',
    badge: 'Team & Project View',
  },
  employee: {
    title: 'Task Calendar',
    subtitle: 'Stay on top of your assigned tasks, created items, and project deadlines.',
    badge: 'Personal View',
  },
};

export default function TaskCalendarPage() {
  const { user, activeRole, activeMembership, hasPermission } = useAuth();
  const { activeOrgId, showToast } = useOrganization();
  const actorId = activeMembership?.id || user?.membership_id || 1;
  const roleTier = normalizeNavRoleTier(activeRole || user?.role);
  const headerCopy = ROLE_HEADER_COPY[roleTier] || ROLE_HEADER_COPY.employee;

  const [activeView, setActiveView] = useState('month');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(() => getTodayKey());
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    scheduled: 0,
    unscheduled: 0,
    overdue: 0,
    upcoming: 0,
    completed: 0,
  });
  const [scopeMeta, setScopeMeta] = useState({
    role_tier: roleTier,
    can_create: roleTier !== 'employee' && hasPermission('task.create'),
    can_filter_team: roleTier !== 'employee',
    can_filter_assignee: roleTier !== 'employee',
    can_filter_project: true,
  });
  const [filterOptions, setFilterOptions] = useState({
    teams: [],
    projects: [],
    assignees: [],
  });

  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [overflowDateKey, setOverflowDateKey] = useState(null);
  const [showUnscheduled, setShowUnscheduled] = useState(false);

  const [createModalDate, setCreateModalDate] = useState(null);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createServerErrors, setCreateServerErrors] = useState({});

  const [draggedTask, setDraggedTask] = useState(null);
  const [dropTargetDate, setDropTargetDate] = useState(null);
  const [pendingMove, setPendingMove] = useState(null);
  const [moveSubmitting, setMoveSubmitting] = useState(false);

  const todayKey = useMemo(() => getTodayKey(), []);
  const heading = useMemo(
    () => getCalendarHeading(activeView, anchorDate),
    [activeView, anchorDate]
  );
  const visibleRange = useMemo(
    () => getVisibleDateRange(activeView, anchorDate),
    [activeView, anchorDate]
  );

  // Load org employee directory for TaskDetailsPanel & Create Task assignment when permitted
  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    listOrganizationEmployees(activeOrgId, { page_size: 100 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setEmployees(Array.isArray(res?.results) ? res.results : []);
        }
      })
      .catch(() => {
        // Scoped roles fall back cleanly to filter_options.assignees
      });
    return () => controller.abort();
  }, [activeOrgId]);

  const fetchCalendar = useCallback(
    async (opts = {}) => {
      if (!activeOrgId) return;
      const silent = Boolean(opts.silent);
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');

      try {
        const effectiveStatus =
          filters.quickFilter === 'completed'
            ? 'done'
            : filters.status !== 'all'
              ? filters.status
              : undefined;
        const effectiveDue =
          filters.quickFilter === 'overdue' ||
          filters.quickFilter === 'upcoming' ||
          filters.quickFilter === 'today'
            ? filters.quickFilter
            : undefined;

        const data = await getTaskCalendar(
          {
            organization: activeOrgId,
            team: filters.team !== 'all' ? filters.team : undefined,
            project: filters.project !== 'all' ? filters.project : undefined,
            assignee: filters.assignee !== 'all' ? filters.assignee : undefined,
            status: effectiveStatus,
            priority: filters.priority !== 'all' ? filters.priority : undefined,
            due_date: effectiveDue,
            search: filters.search.trim() || undefined,
          },
          actorId,
          opts.signal
        );

        if (opts.signal?.aborted) return;
        setTasks(Array.isArray(data?.results) ? data.results : []);
        if (data?.summary) setSummary(data.summary);
        if (data?.scope) setScopeMeta(data.scope);
        if (data?.filter_options) setFilterOptions(data.filter_options);
      } catch (err) {
        if (!opts.signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load task calendar.'));
        }
      } finally {
        if (!opts.signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [activeOrgId, actorId, filters]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchCalendar({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchCalendar]);

  const canCreate = Boolean(scopeMeta?.can_create && hasPermission('task.create'));

  const tasksByDate = useMemo(() => groupTasksByDueDate(tasks), [tasks]);
  const unscheduledTasks = useMemo(
    () => sortCalendarTasks(tasks.filter((t) => !t.due_date)),
    [tasks]
  );

  const monthDays = useMemo(
    () => getMonthGridDays(anchorDate, todayKey),
    [anchorDate, todayKey]
  );
  const weekDays = useMemo(
    () => getWeekDays(anchorDate, todayKey),
    [anchorDate, todayKey]
  );

  const agendaDateGroups = useMemo(() => {
    const groups = [];
    for (const [dateKey, dayTasks] of tasksByDate.entries()) {
      if (dateKey >= visibleRange.start && dateKey <= visibleRange.end) {
        groups.push({ dateKey, tasks: dayTasks });
      }
    }
    groups.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    return groups;
  }, [tasksByDate, visibleRange.end, visibleRange.start]);

  const handleFilterChange = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleResetFilters = () => {
    setFilters(EMPTY_FILTERS);
  };

  const handlePrev = () => setAnchorDate((prev) => shiftCalendarDate(activeView, prev, -1));
  const handleNext = () => setAnchorDate((prev) => shiftCalendarDate(activeView, prev, 1));
  const handleToday = () => {
    const now = new Date();
    setAnchorDate(now);
    setSelectedDateKey(todayKey);
  };

  const handleQuickKpi = (quickFilter) => {
    setFilters((prev) => ({
      ...prev,
      quickFilter: prev.quickFilter === quickFilter ? '' : quickFilter,
      status: quickFilter === 'completed' ? 'all' : prev.status,
    }));
  };

  const handleOpenTask = useCallback((task) => {
    setSelectedTaskId(task.id);
  }, []);

  const handleInlineStatusChange = useCallback(
    async (task, nextStatus) => {
      if (!task || task.status === nextStatus) return;
      try {
        await updateTaskStatus(task.id, { status: nextStatus }, actorId);
        showToast(`Updated ${task.task_key} status.`);
        fetchCalendar({ silent: true });
      } catch (err) {
        showToast(extractApiErrorMessage(err, 'Unable to update task status.'), 'error');
      }
    },
    [actorId, fetchCalendar, showToast]
  );

  const handleDragOverDate = (e, dateKey) => {
    if (!draggedTask || !draggedTask.can_reschedule) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetDate !== dateKey) setDropTargetDate(dateKey);
  };

  const handleDropOnDate = (e, dateKey) => {
    e.preventDefault();
    setDropTargetDate(null);
    const taskId = Number(e.dataTransfer.getData('text/plain') || draggedTask?.id);
    const task = tasks.find((t) => Number(t.id) === taskId) || draggedTask;
    setDraggedTask(null);
    if (!task) return;
    if (!task.can_reschedule) {
      showToast('You do not have permission to reschedule this task.', 'error');
      return;
    }
    if (task.due_date === dateKey) return;
    setPendingMove({ task, targetDate: dateKey });
  };

  const handleConfirmReschedule = async ({ adjustStartDate }) => {
    if (!pendingMove) return;
    setMoveSubmitting(true);
    try {
      const payload = { due_date: pendingMove.targetDate };
      if (adjustStartDate) {
        payload.start_date = pendingMove.targetDate;
      }
      await updateTask(pendingMove.task.id, payload, actorId);
      showToast(
        `Moved ${pendingMove.task.task_key} to ${formatDisplayDate(pendingMove.targetDate)}.`
      );
      setPendingMove(null);
      fetchCalendar({ silent: true });
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to reschedule task.'), 'error');
    } finally {
      setMoveSubmitting(false);
    }
  };

  const handleOpenCreateOnDate = (dateKey) => {
    if (!canCreate) return;
    setCreateServerErrors({});
    setCreateModalDate(dateKey || selectedDateKey || todayKey);
  };

  const handleCreateSubmit = async (payload) => {
    setCreateSubmitting(true);
    setCreateServerErrors({});
    try {
      const created = await createTask(
        { ...payload, organization: activeOrgId },
        actorId
      );
      showToast(`Created task ${created.task_key}.`);
      setCreateModalDate(null);
      fetchCalendar({ silent: true });
    } catch (err) {
      setCreateServerErrors(extractApiFieldErrors(err));
      showToast(extractApiErrorMessage(err, 'Failed to create task.'), 'error');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const selectedDayTasks = tasksByDate.get(selectedDateKey) || [];
  const overflowTasks = overflowDateKey ? tasksByDate.get(overflowDateKey) || [] : [];

  const createAssignees = useMemo(() => {
    if (employees.length > 0) return employees;
    return filterOptions.assignees || [];
  }, [employees, filterOptions.assignees]);

  const kpis = [
    { key: '', label: 'Visible Scope', value: summary.total, tone: 'text-slate-900' },
    { key: 'overdue', label: 'Overdue', value: summary.overdue, tone: 'text-rose-600' },
    { key: 'upcoming', label: 'Due Soon (14d)', value: summary.upcoming, tone: 'text-amber-600' },
    { key: 'completed', label: 'Completed', value: summary.completed, tone: 'text-emerald-600' },
  ];

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {headerCopy.title}
            </h1>
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              {headerCopy.badge}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">{headerCopy.subtitle}</p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
          {kpis.map((item) => {
            const active =
              item.key !== '' && filters.quickFilter === item.key;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleQuickKpi(item.key)}
                className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-300 bg-blue-50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="text-[10.5px] font-medium text-slate-500">{item.label}</p>
                <p className={`text-lg font-bold leading-tight tabular-nums ${item.tone}`}>
                  {item.value}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchCalendar()}
            className="rounded-md border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Calendar Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <TaskCalendarToolbar
          heading={heading}
          activeView={activeView}
          onViewChange={setActiveView}
          onPrev={handlePrev}
          onNext={handleNext}
          onToday={handleToday}
          onRefresh={() => fetchCalendar({ silent: true })}
          onCreateTask={() => handleOpenCreateOnDate(selectedDateKey)}
          canCreate={canCreate}
          refreshing={refreshing}
        />

        <TaskCalendarFilters
          filters={filters}
          filterOptions={filterOptions}
          scopeMeta={scopeMeta}
          onChange={handleFilterChange}
          onReset={handleResetFilters}
        />

        {loading ? (
          <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading task calendar">
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-6 animate-pulse rounded bg-slate-100" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
              {Array.from({ length: 14 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          </div>
        ) : activeView === 'month' ? (
          <div>
            {/* Desktop/tablet Month grid */}
            <div className="hidden md:block">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
                {WEEKDAY_LABELS.map((day) => (
                  <div
                    key={day}
                    className="px-3 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day, index) => {
                  const dayTasks = tasksByDate.get(day.key) || [];
                  const visibleTasks = dayTasks.slice(0, MONTH_VISIBLE_TASKS_LIMIT);
                  const hiddenCount = dayTasks.length - visibleTasks.length;
                  const isDropTarget = dropTargetDate === day.key;
                  const isSelected = selectedDateKey === day.key;
                  const isLastCol = (index + 1) % 7 === 0;

                  return (
                    <div
                      key={day.key}
                      onClick={() => setSelectedDateKey(day.key)}
                      onDragOver={(e) => handleDragOverDate(e, day.key)}
                      onDragLeave={() => {
                        if (dropTargetDate === day.key) setDropTargetDate(null);
                      }}
                      onDrop={(e) => handleDropOnDate(e, day.key)}
                      className={`tcal-day-cell group/cell min-h-[146px] border-b border-slate-200 p-2 transition-colors ${
                        isLastCol ? '' : 'border-r'
                      } ${!day.inCurrentMonth ? 'tcal-day-cell--muted' : ''} ${
                        isDropTarget ? 'tcal-day-cell--drop' : ''
                      } ${isSelected ? 'tcal-day-cell--selected' : ''}`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums ${
                            day.isToday
                              ? 'bg-blue-600 text-white'
                              : day.inCurrentMonth
                                ? 'text-slate-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {day.dayNumber}
                        </span>

                        {canCreate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenCreateOnDate(day.key);
                            }}
                            aria-label={`Create task due ${formatDisplayDate(day.key)}`}
                            title="Add task on this date"
                            className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-all hover:bg-blue-50 hover:text-blue-600 group-hover/cell:opacity-100 focus:opacity-100 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {visibleTasks.map((task) => (
                          <TaskCalendarCard
                            key={task.id}
                            task={task}
                            variant="compact"
                            isSelected={selectedTaskId === task.id}
                            onSelect={handleOpenTask}
                            onDragStart={setDraggedTask}
                            onDragEnd={() => {
                              setDraggedTask(null);
                              setDropTargetDate(null);
                            }}
                          />
                        ))}

                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOverflowDateKey(day.key);
                            }}
                            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1 text-center text-[11px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 cursor-pointer"
                          >
                            Show {hiddenCount} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mobile compact Month grid + selected day detail */}
            <div className="md:hidden">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
                {WEEKDAY_LABELS.map((day) => (
                  <div
                    key={day}
                    className="py-2 text-center text-[10px] font-semibold uppercase text-slate-500"
                  >
                    {day.slice(0, 1)}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const count = (tasksByDate.get(day.key) || []).length;
                  const hasOverdue = (tasksByDate.get(day.key) || []).some((t) =>
                    isTaskOverdueLocal(t, todayKey)
                  );
                  const isSelected = selectedDateKey === day.key;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => setSelectedDateKey(day.key)}
                      className={`flex min-h-[52px] flex-col items-center justify-start gap-1 border-b border-r border-slate-100 py-1.5 text-xs transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/80' : ''
                      } ${!day.inCurrentMonth ? 'opacity-45' : ''}`}
                    >
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-semibold tabular-nums ${
                          day.isToday
                            ? 'bg-blue-600 text-white'
                            : isSelected
                              ? 'text-blue-700'
                              : 'text-slate-700'
                        }`}
                      >
                        {day.dayNumber}
                      </span>
                      {count > 0 && (
                        <span
                          className={`rounded px-1 text-[9px] font-bold tabular-nums ${
                            hasOverdue
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 border-t border-slate-200 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {formatDisplayDate(selectedDateKey)}
                  </h3>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => handleOpenCreateOnDate(selectedDateKey)}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add
                    </button>
                  )}
                </div>
                {selectedDayTasks.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    No tasks due on this date.
                  </p>
                ) : (
                  selectedDayTasks.map((task) => (
                    <TaskCalendarCard
                      key={task.id}
                      task={task}
                      variant="detailed"
                      isSelected={selectedTaskId === task.id}
                      onSelect={handleOpenTask}
                      onStatusChange={handleInlineStatusChange}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        ) : activeView === 'week' ? (
          <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-7 md:divide-x md:divide-y-0">
            {weekDays.map((day) => {
              const dayTasks = tasksByDate.get(day.key) || [];
              const isDropTarget = dropTargetDate === day.key;
              return (
                <div
                  key={day.key}
                  onClick={() => setSelectedDateKey(day.key)}
                  onDragOver={(e) => handleDragOverDate(e, day.key)}
                  onDragLeave={() => {
                    if (dropTargetDate === day.key) setDropTargetDate(null);
                  }}
                  onDrop={(e) => handleDropOnDate(e, day.key)}
                  className={`tcal-day-cell flex min-h-[260px] flex-col p-3 transition-colors ${
                    isDropTarget ? 'tcal-day-cell--drop' : ''
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-1 border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums ${
                          day.isToday
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {day.dayNumber}
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-slate-500">
                          {WEEKDAY_LABELS[day.date.getDay()]}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'}
                        </p>
                      </div>
                    </div>
                    {canCreate && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenCreateOnDate(day.key);
                        }}
                        aria-label={`Add task due ${formatDisplayDate(day.key)}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {dayTasks.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-slate-400">
                        No tasks due
                      </p>
                    ) : (
                      dayTasks.map((task) => (
                        <TaskCalendarCard
                          key={task.id}
                          task={task}
                          variant="compact"
                          isSelected={selectedTaskId === task.id}
                          onSelect={handleOpenTask}
                          onDragStart={setDraggedTask}
                          onDragEnd={() => {
                            setDraggedTask(null);
                            setDropTargetDate(null);
                          }}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : activeView === 'day' ? (
          <div
            className={`p-5 ${
              dropTargetDate === visibleRange.start ? 'tcal-day-cell--drop' : ''
            }`}
            onDragOver={(e) => handleDragOverDate(e, visibleRange.start)}
            onDrop={(e) => handleDropOnDate(e, visibleRange.start)}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-500">
                {(tasksByDate.get(visibleRange.start) || []).length} tasks scheduled for{' '}
                <span className="font-semibold text-slate-800">
                  {formatDisplayDate(visibleRange.start)}
                </span>
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => handleOpenCreateOnDate(visibleRange.start)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Task for This Day
                </button>
              )}
            </div>

            {(tasksByDate.get(visibleRange.start) || []).length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center">
                <CalendarIcon className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  Nothing due on this day
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Pick another date, adjust filters, or schedule a new task deadline.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {(tasksByDate.get(visibleRange.start) || []).map((task) => (
                  <TaskCalendarCard
                    key={task.id}
                    task={task}
                    variant="detailed"
                    isSelected={selectedTaskId === task.id}
                    onSelect={handleOpenTask}
                    onStatusChange={handleInlineStatusChange}
                    onDragStart={setDraggedTask}
                    onDragEnd={() => {
                      setDraggedTask(null);
                      setDropTargetDate(null);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Agenda / List View */
          <div className="divide-y divide-slate-200">
            {agendaDateGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <CalendarIcon className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  No tasks match this month &amp; filter selection
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try clearing filters or moving to another month.
                </p>
              </div>
            ) : (
              agendaDateGroups.map(({ dateKey, tasks: dayTasks }) => {
                const isToday = dateKey === todayKey;
                const isPast = dateKey < todayKey;
                return (
                  <section
                    key={dateKey}
                    aria-label={formatDisplayDate(dateKey)}
                    className="p-4 sm:p-5"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {formatDisplayDate(dateKey)}
                        </h3>
                        {isToday && (
                          <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            Today
                          </span>
                        )}
                        {!isToday && isPast && dayTasks.some((t) => isTaskOverdueLocal(t, todayKey)) && (
                          <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                            Overdue
                          </span>
                        )}
                        <span className="text-xs text-slate-500">
                          ({dayTasks.length})
                        </span>
                      </div>
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => handleOpenCreateOnDate(dateKey)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          Add Task
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {dayTasks.map((task) => (
                        <TaskCalendarCard
                          key={task.id}
                          task={task}
                          variant="detailed"
                          isSelected={selectedTaskId === task.id}
                          onSelect={handleOpenTask}
                          onStatusChange={handleInlineStatusChange}
                          onDragStart={setDraggedTask}
                          onDragEnd={() => {
                            setDraggedTask(null);
                            setDropTargetDate(null);
                          }}
                        />
                      ))}
                    </div>
                  </section>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Unscheduled tasks tray */}
      {unscheduledTasks.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setShowUnscheduled((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Unscheduled Tasks ({unscheduledTasks.length})
              </h3>
              <p className="text-xs text-slate-500">
                Tasks without a due date yet. Click to view details
                {canCreate ? ' or drag onto a calendar date to schedule.' : '.'}
              </p>
            </div>
            {showUnscheduled ? (
              <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
            )}
          </button>

          {showUnscheduled && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {unscheduledTasks.map((task) => (
                <TaskCalendarCard
                  key={task.id}
                  task={task}
                  variant="detailed"
                  isSelected={selectedTaskId === task.id}
                  onSelect={handleOpenTask}
                  onStatusChange={handleInlineStatusChange}
                  onDragStart={setDraggedTask}
                  onDragEnd={() => {
                    setDraggedTask(null);
                    setDropTargetDate(null);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Day overflow ("Show More") modal */}
      <TaskDayOverflowModal
        dateKey={overflowDateKey}
        tasks={overflowTasks}
        canCreate={canCreate}
        selectedTaskId={selectedTaskId}
        onClose={() => setOverflowDateKey(null)}
        onSelectTask={handleOpenTask}
        onStatusChange={handleInlineStatusChange}
        onAddTask={handleOpenCreateOnDate}
      />

      {/* Drag-and-drop reschedule confirmation modal */}
      <TaskCalendarRescheduleModal
        pendingMove={pendingMove}
        submitting={moveSubmitting}
        onConfirm={handleConfirmReschedule}
        onCancel={() => setPendingMove(null)}
      />

      {/* Create Task modal reusing existing TaskForm */}
      {createModalDate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Create task"
          onClick={() => !createSubmitting && setCreateModalDate(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Create Task</h2>
                <p className="text-xs text-slate-500">
                  Pre-filled with due date {formatDisplayDate(createModalDate)}.
                </p>
              </div>
              <button
                type="button"
                disabled={createSubmitting}
                onClick={() => setCreateModalDate(null)}
                aria-label="Close create task modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <TaskForm
              initialValues={{ due_date: createModalDate, status: 'todo' }}
              projects={filterOptions.projects}
              teams={filterOptions.teams}
              employees={createAssignees}
              submitLabel="Create Task"
              submitting={createSubmitting}
              serverErrors={createServerErrors}
              onSubmit={handleCreateSubmit}
              onCancel={() => setCreateModalDate(null)}
            />
          </div>
        </div>
      )}

      {/* Existing Task Details drawer reused directly */}
      <TaskDetailsPanel
        taskId={selectedTaskId}
        employees={createAssignees}
        actorId={actorId}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={() => fetchCalendar({ silent: true })}
        onToast={showToast}
      />
    </div>
  );
}
