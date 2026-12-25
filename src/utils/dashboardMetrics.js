/**
 * Pure dashboard filtering and aggregation functions.
 * Tested independently with node:test and reusable with future API payloads.
 */

export function parseDateRangeDays(rangeId = '30d') {
  if (rangeId === '7d') return 7;
  if (rangeId === '90d') return 90;
  return 30;
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTaskStatusLabel(status) {
  const labels = {
    todo: 'Todo',
    in_progress: 'In Progress',
    in_review: 'In Review',
    completed: 'Completed',
  };
  return labels[status] || status;
}

export function buildDashboardViewModel(dataset, filters = {}) {
  const dateRange = filters.dateRange || '30d';
  const projectId = filters.projectId || 'all';
  const status = filters.status || 'all';
  const maxDays = parseDateRangeDays(dateRange);

  const membersById = new Map(
    (dataset.members || []).map((member) => [member.id, member])
  );
  const projectsById = new Map(
    (dataset.projects || []).map((project) => [project.id, project])
  );

  // Filter projects by selection and timeframe
  const visibleProjects = (dataset.projects || []).filter((project) => {
    const matchesProject = projectId === 'all' || project.id === projectId;
    const matchesRange = projectId !== 'all' || project.rangeDays <= maxDays;
    return matchesProject && matchesRange;
  });

  // Filter tasks by project, date range, and status
  const rangeScopedTasks = (dataset.tasks || []).filter((task) => {
    const matchesProject = projectId === 'all' || task.projectId === projectId;
    const matchesRange = task.daysAgo <= maxDays;
    return matchesProject && matchesRange;
  });

  const filteredTasks = rangeScopedTasks.filter((task) => {
    if (status === 'all') return true;
    return task.status === status;
  });

  // Project progress counts
  const projectProgress = [
    {
      name: 'Completed',
      key: 'completed',
      value: visibleProjects.filter((p) => p.status === 'completed').length,
      fill: '#10b981',
    },
    {
      name: 'In Progress',
      key: 'in_progress',
      value: visibleProjects.filter((p) => p.status === 'in_progress').length,
      fill: '#2563eb',
    },
    {
      name: 'Not Started',
      key: 'not_started',
      value: visibleProjects.filter((p) => p.status === 'not_started').length,
      fill: '#94a3b8',
    },
  ];

  // Task status distribution (respects selected project/date range & highlights selected status)
  const taskStatusSeries = [
    {
      name: 'Todo',
      key: 'todo',
      count: filteredTasks.filter((t) => t.status === 'todo').length,
      fill: '#64748b',
    },
    {
      name: 'In Progress',
      key: 'in_progress',
      count: filteredTasks.filter((t) => t.status === 'in_progress').length,
      fill: '#2563eb',
    },
    {
      name: 'In Review',
      key: 'in_review',
      count: filteredTasks.filter((t) => t.status === 'in_review').length,
      fill: '#6366f1',
    },
    {
      name: 'Completed',
      key: 'completed',
      count: filteredTasks.filter((t) => t.status === 'completed').length,
      fill: '#10b981',
    },
  ];

  const completedTasksCount = filteredTasks.filter((t) => t.status === 'completed').length;
  const pendingTasksCount = filteredTasks.filter((t) => t.status !== 'completed').length;
  const overdueTasksCount = filteredTasks.filter(
    (t) => t.isOverdue && t.status !== 'completed'
  ).length;

  const activeMembersSet = new Set(filteredTasks.map((t) => t.assigneeId));
  const teamMembersCount =
    projectId === 'all' && status === 'all'
      ? (dataset.members || []).length
      : activeMembersSet.size;

  const deltas = (dataset.rangeDeltas && dataset.rangeDeltas[dateRange]) || {};

  const kpiCards = [
    {
      id: 'total-projects',
      label: 'Total Projects',
      value: visibleProjects.length,
      change: deltas.totalProjects || '+0%',
      trend: 'positive',
      description: 'Projects within active filter window',
      icon: 'FolderKanban',
    },
    {
      id: 'active-projects',
      label: 'Active Projects',
      value: projectProgress[1].value,
      change: deltas.activeProjects || '+0%',
      trend: 'positive',
      description: 'Currently in active delivery',
      icon: 'Rocket',
    },
    {
      id: 'completed-projects',
      label: 'Completed Projects',
      value: projectProgress[0].value,
      change: deltas.completedProjects || '+0%',
      trend: 'positive',
      description: 'Delivered and signed off',
      icon: 'CheckCircle2',
    },
    {
      id: 'total-tasks',
      label: 'Total Tasks',
      value: filteredTasks.length,
      change: deltas.totalTasks || '+0%',
      trend: 'positive',
      description: 'Across selected scope',
      icon: 'ListTodo',
    },
    {
      id: 'pending-tasks',
      label: 'Pending Tasks',
      value: pendingTasksCount,
      change: deltas.pendingTasks || '0%',
      trend: 'positive',
      description: 'Todo, in progress, or in review',
      icon: 'Clock',
    },
    {
      id: 'completed-tasks',
      label: 'Completed Tasks',
      value: completedTasksCount,
      change: deltas.completedTasks || '+0%',
      trend: 'positive',
      description: 'Marked done in selected range',
      icon: 'CheckCheck',
    },
    {
      id: 'overdue-tasks',
      label: 'Overdue Tasks',
      value: overdueTasksCount,
      change: deltas.overdueTasks || '0%',
      trend: overdueTasksCount > 0 ? 'attention' : 'positive',
      description: 'Past due date requiring action',
      icon: 'AlertTriangle',
    },
    {
      id: 'team-members',
      label: 'Team Members',
      value: teamMembersCount,
      change: `${deltas.teamMembers || '0'} this period`,
      trend: 'positive',
      description: 'Contributors assigned to scope',
      icon: 'UsersRound',
    },
  ];

  // Weekly productivity series scaled gently when filtering to a single project
  const baseProductivity =
    (dataset.productivityByRange && dataset.productivityByRange[dateRange]) || [];
  const scaleFactor =
    projectId === 'all'
      ? 1
      : Math.max(0.2, visibleProjects.length > 0 ? 0.35 : 0.25);

  const productivitySeries = baseProductivity.map((point) => ({
    period: point.period,
    created: Math.max(1, Math.round(point.created * scaleFactor)),
    completed: Math.max(0, Math.round(point.completed * scaleFactor)),
  }));

  // Team performance series from filtered tasks
  const teamPerformanceSeries = (dataset.members || [])
    .map((member) => {
      const assigned = filteredTasks.filter((t) => t.assigneeId === member.id);
      const completed = assigned.filter((t) => t.status === 'completed');
      return {
        name: member.name.split(' ')[0],
        fullName: member.name,
        assigned: assigned.length,
        completed: completed.length,
      };
    })
    .filter((entry) => projectId === 'all' && status === 'all' ? true : entry.assigned > 0);

  // Recent activities filtered by project and timeframe
  const recentActivities = (dataset.activities || [])
    .filter((activity) => {
      const matchesProject = projectId === 'all' || activity.projectId === projectId;
      const matchesRange = activity.daysAgo <= maxDays;
      return matchesProject && matchesRange;
    })
    .map((activity) => {
      const actor = membersById.get(activity.actorId);
      const project = projectsById.get(activity.projectId);
      return {
        ...activity,
        actorName: actor?.name || 'Team member',
        actorInitials: actor?.initials || 'TM',
        projectName: project?.name || 'Workspace',
      };
    });

  // Upcoming deadlines sorted with overdue tasks first, then due date ascending
  const upcomingDeadlines = filteredTasks
    .filter((task) => task.status !== 'completed' || status === 'completed')
    .map((task) => {
      const assignee = membersById.get(task.assigneeId);
      const project = projectsById.get(task.projectId);
      return {
        ...task,
        assigneeName: assignee?.name || 'Unassigned',
        assigneeInitials: assignee?.initials || '--',
        projectName: project?.name || 'Workspace',
        dueLabel: formatShortDate(task.dueDate),
        statusLabel: formatTaskStatusLabel(task.status),
      };
    })
    .sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      return String(a.dueDate).localeCompare(String(b.dueDate));
    })
    .slice(0, 7);

  // My tasks widget
  const myTasksAll = filteredTasks.filter((task) => task.isMine);
  const myTasksSummary = {
    pending: myTasksAll.filter((t) => t.status === 'todo').length,
    inProgress: myTasksAll.filter(
      (t) => t.status === 'in_progress' || t.status === 'in_review'
    ).length,
    completed: myTasksAll.filter((t) => t.status === 'completed').length,
    items: myTasksAll.slice(0, 5).map((task) => ({
      ...task,
      projectName: projectsById.get(task.projectId)?.name || 'Workspace',
      dueLabel: formatShortDate(task.dueDate),
      statusLabel: formatTaskStatusLabel(task.status),
    })),
  };

  return {
    kpiCards,
    projectProgress,
    totalVisibleProjects: visibleProjects.length,
    taskStatusSeries,
    productivitySeries,
    teamPerformanceSeries,
    recentActivities,
    upcomingDeadlines,
    myTasksSummary,
  };
}
