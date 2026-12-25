/**
 * Single source of truth for TeamFlow Phase 2 sidebar navigation,
 * route metadata, and pure lookup/search helpers.
 */

export const PLACEHOLDER_USER = {
  name: 'Alex Rivera',
  role: 'Workspace Lead',
  email: 'alex.rivera@teamflow.local',
  initials: 'AR',
};

export const SIDEBAR_GROUPS = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        path: '/',
        icon: 'LayoutDashboard',
        description:
          'A unified command view for active initiatives, team capacity, and upcoming milestones. Dashboard widgets arrive in Phase 3.',
      },
      {
        id: 'my-workspace',
        label: 'My Workspace',
        path: '/workspace',
        icon: 'Briefcase',
        description:
          'Your personal launchpad bringing together pinned projects, recent updates, and focus items across teams.',
      },
    ],
  },
  {
    id: 'organization',
    label: 'Organization',
    items: [
      {
        id: 'organization-overview',
        label: 'Org Overview',
        path: '/organization',
        icon: 'Building2',
        description:
          'Overview of your organization profile, live member counts, and recent activities.',
      },
      {
        id: 'organization-details',
        label: 'Company Details',
        path: '/organization/details',
        icon: 'Building',
        description:
          'View and update company profile, industry, contact channels, website, and location.',
      },
      {
        id: 'organization-employees',
        label: 'Employees',
        path: '/organization/employees',
        icon: 'UserCog',
        description:
          'Manage the organization employee directory, roles, departments, and status.',
      },
      {
        id: 'organization-settings',
        label: 'Org Settings',
        path: '/organization/settings',
        icon: 'SlidersHorizontal',
        description:
          'Configure general details, company information, timezone, date format, and language.',
      },
    ],
  },
  {
    id: 'project-management',
    label: 'Project Management',
    items: [
      {
        id: 'projects-overview',
        label: 'Projects Overview',
        path: '/projects',
        icon: 'LayoutDashboard',
        description:
          'Dashboard summary for total projects, status distribution, upcoming deadlines, and recent activities.',
      },
      {
        id: 'all-projects',
        label: 'All Projects',
        path: '/projects/directory',
        icon: 'FolderKanban',
        description:
          'Browse, search, filter, and switch between grid and list views for every organization project.',
      },
      {
        id: 'create-project',
        label: 'Create Project',
        path: '/projects/create',
        icon: 'FolderPlus',
        description:
          'Set up new projects with keys, timelines, teams, managers, budgets, and initial members.',
      },
      {
        id: 'project-timeline',
        label: 'Project Timeline',
        path: '/projects/timeline',
        icon: 'GanttChart',
        description:
          'Track project schedules, target dates, and delivery milestones across the organization.',
      },
    ],
  },
  {
    id: 'task-management',
    label: 'Task Management',
    items: [
      {
        id: 'tasks-overview',
        label: 'Tasks Overview',
        path: '/tasks/overview',
        icon: 'LayoutDashboard',
        description:
          'Dashboard metrics for total tasks, status distribution, priority mix, and upcoming deadlines.',
      },
      {
        id: 'my-tasks',
        label: 'My Tasks',
        path: '/tasks/my-tasks',
        icon: 'CheckSquare',
        description:
          'Review tasks assigned directly to the active employee across Today, Upcoming, Overdue, and Completed.',
      },
      {
        id: 'all-tasks',
        label: 'All Tasks',
        path: '/tasks',
        icon: 'ListTodo',
        description:
          'Search, filter, sort, and paginate work items across every organization project.',
      },
      {
        id: 'kanban-board',
        label: 'Kanban Board',
        path: '/tasks/board',
        icon: 'Columns3',
        description:
          'Drag and drop tasks across Backlog, Todo, In Progress, In Review, Done, and Cancelled columns.',
      },
      {
        id: 'create-task',
        label: 'Create Task',
        path: '/tasks/create',
        icon: 'PlusCircle',
        description:
          'Create a new task with project, team, assignee, priority, schedule, estimates, and tags.',
      },
      {
        id: 'task-calendar',
        label: 'Task Calendar',
        path: '/tasks/calendar',
        icon: 'CalendarDays',
        description:
          'Plan weekly sprints and deadlines on an interactive calendar schedule.',
      },
      {
        id: 'task-templates',
        label: 'Task Templates',
        path: '/tasks/templates',
        icon: 'LayoutTemplate',
        description:
          'Manage reusable task blueprints with default checklists, labels, and subtasks.',
      },
      {
        id: 'workflow-settings',
        label: 'Workflow Settings',
        path: '/tasks/workflows',
        icon: 'GitBranch',
        adminOnly: true,
        description:
          'Configure custom Kanban statuses, colors, categories, and allowed transitions.',
      },
      {
        id: 'automation-rules',
        label: 'Automation Rules',
        path: '/tasks/automations',
        icon: 'Zap',
        adminOnly: true,
        description:
          'Build safe declarative triggers and actions for task notifications and escalations.',
      },
    ],
  },
  {
    id: 'team-management',
    label: 'Team Management',
    items: [
      {
        id: 'teams-overview',
        label: 'Teams Overview',
        path: '/teams',
        icon: 'UsersRound',
        description:
          'Dashboard summary for total teams, member coverage, available employees, and recent team activities.',
      },
      {
        id: 'all-teams',
        label: 'All Teams',
        path: '/teams/directory',
        icon: 'FolderKanban',
        description:
          'Browse, search, filter, and switch between grid and list views for every team.',
      },
      {
        id: 'create-team',
        label: 'Create Team',
        path: '/teams/create',
        icon: 'PlusCircle',
        description:
          'Create a new organization team with department, leader, status, and initial members.',
      },
      {
        id: 'team-members',
        label: 'Team Members',
        path: '/teams/members',
        icon: 'UserCheck',
        description:
          'View assignments across teams, transfer members, update roles, and manage leaders.',
      },
    ],
  },
  {
    id: 'communication',
    label: 'Communication',
    items: [
      {
        id: 'messages',
        label: 'Messages',
        path: '/messages',
        icon: 'MessageSquare',
        description:
          'Real-time direct messaging, group conversations, project channels, and team channels powered by WebSockets.',
      },
      {
        id: 'discussions',
        label: 'Discussions',
        path: '/discussions',
        icon: 'MessagesSquare',
        description:
          'Structured threaded conversations for design reviews, decisions, and team updates.',
      },
      {
        id: 'team-discussions',
        label: 'Team Discussions',
        path: '/discussions/teams',
        icon: 'Hash',
        description:
          'Threaded team channels with topic tags, pinned updates, and search.',
      },
      {
        id: 'project-discussions',
        label: 'Project Discussions',
        path: '/discussions/projects',
        icon: 'FolderKanban',
        description:
          'Structured project channels linked to milestones, files, and decisions.',
      },
      {
        id: 'meeting-minutes-dir',
        label: 'Meeting Minutes',
        path: '/meeting-minutes',
        icon: 'FileCheck2',
        description:
          'Browse structured meeting minutes drafts and published summaries.',
      },
      {
        id: 'decision-register',
        label: 'Decision Register',
        path: '/decisions',
        icon: 'Scale',
        description:
          'Track proposed, approved, rejected, and superseded decisions with history.',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        path: '/notifications',
        icon: 'Bell',
        description:
          'Real-time alerts for tasks, projects, teams, chat, calendar events, and meetings.',
      },
      {
        id: 'activity-center',
        label: 'Activity Center',
        path: '/activity',
        icon: 'Activity',
        description:
          'Unified workspace activity feed across organizations, teams, projects, tasks, and meetings.',
      },
    ],
  },
  {
    id: 'calendar',
    label: 'Calendar & Meetings',
    items: [
      {
        id: 'calendar-all',
        label: 'Calendar',
        path: '/calendar',
        icon: 'Calendar',
        description:
          'Unified Month, Week, Day, and Schedule calendar with drag-and-drop rescheduling and linked deadlines.',
      },
      {
        id: 'calendar-my',
        label: 'My Calendar',
        path: '/calendar/my-calendar',
        icon: 'CalendarClock',
        description:
          'Personal events, invited meetings, reminders, and assigned task deadlines.',
      },
      {
        id: 'calendar-team',
        label: 'Team Calendar',
        path: '/calendar/team',
        icon: 'CalendarRange',
        description:
          'Shared team events, recurring syncs, and team-linked deadlines.',
      },
      {
        id: 'calendar-projects',
        label: 'Project Calendar',
        path: '/calendar/projects',
        icon: 'FolderKanban',
        description:
          'Project milestones, task deadlines, and review meetings across projects.',
      },
      {
        id: 'calendar-organization',
        label: 'Org Calendar',
        path: '/calendar/organization',
        icon: 'Building2',
        description:
          'Organization-wide announcements, holidays, and company meetings.',
      },
      {
        id: 'meetings',
        label: 'Meetings',
        path: '/meetings',
        icon: 'Video',
        description:
          'Schedule meetings, manage agendas, invite teams, and track participant RSVPs.',
      },
    ],
  },
  {
    id: 'documents',
    label: 'Documents',
    items: [
      {
        id: 'files-all',
        label: 'All Files',
        path: '/files',
        icon: 'Files',
        description:
          'Central document library for organization, project, team, and folder files.',
      },
      {
        id: 'files-mine',
        label: 'My Files',
        path: '/files/my-files',
        icon: 'FileText',
        description: 'Documents uploaded by you across projects and folders.',
      },
      {
        id: 'files-shared',
        label: 'Shared With Me',
        path: '/files/shared',
        icon: 'Share2',
        description: 'Files shared directly with you by colleagues.',
      },
      {
        id: 'files-recent',
        label: 'Recent Files',
        path: '/files/recent',
        icon: 'Clock',
        description: 'Recently uploaded documents across accessible locations.',
      },
      {
        id: 'files-projects',
        label: 'Project Documents',
        path: '/files/projects',
        icon: 'FolderOpen',
        description: 'Specs, checklists, and artifacts organized by project.',
      },
      {
        id: 'files-teams',
        label: 'Team Documents',
        path: '/files/teams',
        icon: 'UsersRound',
        description: 'Shared team playbooks, guides, and handoff documents.',
      },
    ],
  },
  {
    id: 'whiteboard',
    label: 'Whiteboard',
    items: [
      {
        id: 'whiteboards-all',
        label: 'All Boards',
        path: '/whiteboards',
        icon: 'LayoutGrid',
        description:
          'Browse every accessible infinite whiteboard across your organization, teams, and projects.',
      },
      {
        id: 'whiteboards-mine',
        label: 'My Boards',
        path: '/whiteboards/my-boards',
        icon: 'PenTool',
        description: 'Whiteboards created and owned by you.',
      },
      {
        id: 'whiteboards-shared',
        label: 'Shared With Me',
        path: '/whiteboards/shared',
        icon: 'Share2',
        description: 'Collaborative boards shared with you by colleagues, teams, or projects.',
      },
      {
        id: 'whiteboards-create',
        label: 'Create Board',
        path: '/whiteboards/create',
        icon: 'PlusCircle',
        description: 'Create a blank infinite canvas or launch from a developer diagram template.',
      },
      {
        id: 'whiteboards-templates',
        label: 'Templates',
        path: '/whiteboards/templates',
        icon: 'LayoutTemplate',
        description:
          'Flowcharts, UML class diagrams, sequence, ER, database, system, network, and retro templates.',
      },
    ],
  },
  {
    id: 'insights',
    label: 'Insights',
    items: [
      {
        id: 'reports',
        label: 'Reports',
        path: '/reports',
        icon: 'FileBarChart',
        description:
          'Generate shareable progress summaries, status exports, and sprint delivery reports.',
      },
      {
        id: 'analytics',
        label: 'Analytics',
        path: '/analytics',
        icon: 'BarChart3',
        description:
          'Measure cycle time, workload balance, and project velocity trends over time.',
      },
      {
        id: 'meeting-analytics',
        label: 'Meeting Analytics',
        path: '/analytics/meetings',
        icon: 'TrendingUp',
        description:
          'Track meeting volume, average duration, attendance rate, decisions, and action items.',
      },
    ],
  },
  {
    id: 'ai-assistant',
    label: 'AI Assistant',
    items: [
      {
        id: 'ai-dashboard',
        label: 'AI Assistant',
        path: '/ai',
        icon: 'Sparkles',
        description:
          'Chat with the TeamFlow Assistant powered by server-side Gemini with authorized workspace context.',
      },
      {
        id: 'ai-tasks',
        label: 'Task Assistant',
        path: '/ai/tasks',
        icon: 'CheckSquare',
        description:
          'Parse natural-language task drafts with preview/confirmation and inspect smart prioritization suggestions.',
      },
      {
        id: 'ai-meetings',
        label: 'Meeting Assistant',
        path: '/ai/meetings',
        icon: 'Video',
        description:
          'Summarize meeting minutes, extract draft decisions/action items, and draft structured agendas.',
      },
      {
        id: 'ai-projects',
        label: 'Project Insights',
        path: '/ai/projects',
        icon: 'FolderKanban',
        description:
          'Inspect verified facts, calculated metrics, and AI interpretations across active projects.',
      },
      {
        id: 'ai-documents',
        label: 'Document Assistant',
        path: '/ai/documents',
        icon: 'FileText',
        description:
          'Summarize and ask questions about authorized text documents (.txt, .md, .csv, .json).',
      },
    ],
  },
  {
    id: 'integrations',
    label: 'Integrations',
    items: [
      {
        id: 'integrations-center',
        label: 'Integration Center',
        path: '/integrations',
        icon: 'Plug',
        adminOnly: true,
        description:
          'Connect external calendar, email, communication, developer, and storage services.',
      },
      {
        id: 'integrations-connected',
        label: 'Connected Apps',
        path: '/integrations/connected',
        icon: 'CheckSquare',
        adminOnly: true,
        description:
          'Monitor active external connections, health status, and synchronization state.',
      },
      {
        id: 'integrations-webhooks',
        label: 'Webhooks',
        path: '/integrations/webhooks',
        icon: 'Webhook',
        adminOnly: true,
        description:
          'Manage signed outgoing webhook endpoints, secret rotation, and delivery retries.',
      },
      {
        id: 'integrations-activity',
        label: 'Integration Activity',
        path: '/integrations/activity',
        icon: 'Activity',
        adminOnly: true,
        description:
          'Review sanitized audit logs for OAuth connections, syncs, and webhooks.',
      },
    ],
  },
  {
    id: 'preferences',
    label: 'Preferences',
    items: [
      {
        id: 'my-profile',
        label: 'My Profile',
        path: '/profile',
        icon: 'UserCircle',
        description:
          'Manage your display details, avatar, role information, and activity overview.',
      },
      {
        id: 'settings',
        label: 'Personal Settings',
        path: '/settings/personal',
        icon: 'Settings',
        description:
          'Customize personal theme, layout density, language, timezone, and date/time formats.',
      },
      {
        id: 'notification-settings',
        label: 'Notification Settings',
        path: '/settings/notifications',
        icon: 'Bell',
        description:
          'Manage per-category in-app and email notification preferences.',
      },
      {
        id: 'workspace-settings',
        label: 'Workspace Settings',
        path: '/settings/workspace',
        icon: 'Building2',
        description:
          'Configure organization defaults, working days, hours, and workspace branding.',
      },
      {
        id: 'account-settings',
        label: 'Account Settings',
        path: '/settings/account',
        icon: 'Shield',
        description:
          'View active development identity mode and authentication rollout status.',
      },
    ],
  },
];

export function flattenNavItems(groups = SIDEBAR_GROUPS) {
  return groups.flatMap((group) =>
    group.items.map((item) => ({
      ...item,
      groupId: group.id,
      groupLabel: group.label,
    }))
  );
}

export function findRouteByPath(pathname, groups = SIDEBAR_GROUPS) {
  const normalized =
    pathname && pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';
  const exact = flattenNavItems(groups).find((item) => item.path === normalized);
  if (exact) {
    return exact;
  }
  if (/^\/organization\/employees\/[^/]+$/.test(normalized)) {
    return {
      id: 'employee-profile',
      label: 'Employee Profile',
      path: normalized,
      groupId: 'organization',
      groupLabel: 'Organization',
      icon: 'UserCog',
    };
  }
  if (/^\/teams\/[^/]+\/settings$/.test(normalized)) {
    return {
      id: 'team-settings',
      label: 'Team Settings',
      path: normalized,
      groupId: 'team-management',
      groupLabel: 'Team Management',
      icon: 'Settings',
    };
  }
  if (/^\/teams\/[^/]+$/.test(normalized)) {
    return {
      id: 'team-details',
      label: 'Team Details',
      path: normalized,
      groupId: 'team-management',
      groupLabel: 'Team Management',
      icon: 'UsersRound',
    };
  }
  const projectSubMatch = normalized.match(
    /^\/projects\/([^/]+)\/(members|milestones|activity|settings)$/
  );
  if (projectSubMatch) {
    const subLabels = {
      members: { label: 'Project Members', icon: 'Users' },
      milestones: { label: 'Project Milestones', icon: 'Flag' },
      activity: { label: 'Project Activity', icon: 'Activity' },
      settings: { label: 'Project Settings', icon: 'Settings' },
    };
    const meta = subLabels[projectSubMatch[2]];
    return {
      id: `project-${projectSubMatch[2]}`,
      label: meta.label,
      path: normalized,
      groupId: 'project-management',
      groupLabel: 'Project Management',
      icon: meta.icon,
    };
  }
  if (/^\/projects\/[^/]+$/.test(normalized)) {
    return {
      id: 'project-details',
      label: 'Project Details',
      path: normalized,
      groupId: 'project-management',
      groupLabel: 'Project Management',
      icon: 'FolderKanban',
    };
  }
  if (/^\/tasks\/[^/]+$/.test(normalized)) {
    return {
      id: 'task-details',
      label: 'Task Details',
      path: normalized,
      groupId: 'task-management',
      groupLabel: 'Task Management',
      icon: 'ListTodo',
    };
  }
  if (/^\/messages\/[^/]+$/.test(normalized)) {
    return {
      id: 'messages-thread',
      label: 'Messages',
      path: normalized,
      groupId: 'communication',
      groupLabel: 'Communication',
      icon: 'MessageSquare',
    };
  }
  if (normalized === '/calendar/upcoming') {
    return {
      id: 'calendar-upcoming',
      label: 'Upcoming Events',
      path: normalized,
      groupId: 'calendar',
      groupLabel: 'Calendar & Meetings',
      icon: 'CalendarDays',
    };
  }
  if (/^\/calendar\/events\/[^/]+$/.test(normalized)) {
    return {
      id: 'calendar-event-details',
      label: 'Event Details',
      path: normalized,
      groupId: 'calendar',
      groupLabel: 'Calendar & Meetings',
      icon: 'Calendar',
    };
  }
  const meetingSubMatch = normalized.match(
    /^\/meetings\/([^/]+)\/(agenda|minutes|action-items|attendance)$/
  );
  if (meetingSubMatch) {
    const meetingLabels = {
      agenda: { label: 'Meeting Agenda', icon: 'ClipboardList' },
      minutes: { label: 'Meeting Minutes', icon: 'FileCheck2' },
      'action-items': { label: 'Action Items', icon: 'CheckSquare' },
      attendance: { label: 'Attendance', icon: 'UsersRound' },
    };
    const meta = meetingLabels[meetingSubMatch[2]];
    return {
      id: `meeting-${meetingSubMatch[2]}`,
      label: meta.label,
      path: normalized,
      groupId: 'calendar',
      groupLabel: 'Calendar & Meetings',
      icon: meta.icon,
    };
  }
  if (/^\/meetings\/[^/]+$/.test(normalized)) {
    return {
      id: 'meeting-details',
      label: 'Meeting Details',
      path: normalized,
      groupId: 'calendar',
      groupLabel: 'Calendar & Meetings',
      icon: 'Video',
    };
  }
  const analyticsSubMatch = normalized.match(
    /^\/analytics\/(projects|tasks|teams|employees|workload|time-tracking|activity)$/
  );
  if (analyticsSubMatch) {
    const analyticsLabels = {
      projects: { label: 'Project Analytics', icon: 'FolderKanban' },
      tasks: { label: 'Task Analytics', icon: 'ListTodo' },
      teams: { label: 'Team Analytics', icon: 'UsersRound' },
      employees: { label: 'Employee Analytics', icon: 'UserCog' },
      workload: { label: 'Workload Analytics', icon: 'Scale' },
      'time-tracking': { label: 'Time & Deadlines', icon: 'Clock' },
      activity: { label: 'Activity Analytics', icon: 'Activity' },
    };
    const meta = analyticsLabels[analyticsSubMatch[1]];
    return {
      id: `analytics-${analyticsSubMatch[1]}`,
      label: meta.label,
      path: normalized,
      groupId: 'insights',
      groupLabel: 'Insights',
      icon: meta.icon,
    };
  }
  if (/^\/reports\/[^/]+$/.test(normalized)) {
    return {
      id: 'report-preview',
      label: 'Report Preview',
      path: normalized,
      groupId: 'insights',
      groupLabel: 'Insights',
      icon: 'FileBarChart',
    };
  }
  const searchRoutes = {
    '/search': { id: 'search-global', label: 'Global Search', icon: 'Search' },
    '/search/tasks': { id: 'search-tasks', label: 'Task Search', icon: 'ListTodo' },
    '/search/projects': { id: 'search-projects', label: 'Project Search', icon: 'FolderKanban' },
    '/search/employees': { id: 'search-employees', label: 'Employee Search', icon: 'UserCog' },
    '/search/saved': { id: 'search-saved', label: 'Saved Searches', icon: 'Bookmark' },
  };
  if (searchRoutes[normalized]) {
    const meta = searchRoutes[normalized];
    return {
      id: meta.id,
      label: meta.label,
      path: normalized,
      groupId: 'workspace',
      groupLabel: 'Workspace',
      icon: meta.icon,
    };
  }
  const preferenceRoutes = {
    '/profile/edit': { id: 'profile-edit', label: 'Edit Profile', icon: 'UserCircle' },
    '/settings': { id: 'settings-root', label: 'Personal Settings', icon: 'Settings' },
    '/settings/appearance': { id: 'settings-appearance', label: 'Appearance', icon: 'Palette' },
    '/settings/branding': { id: 'settings-branding', label: 'Organization Branding', icon: 'Sparkles' },
  };
  if (preferenceRoutes[normalized]) {
    const meta = preferenceRoutes[normalized];
    return {
      id: meta.id,
      label: meta.label,
      path: normalized,
      groupId: 'preferences',
      groupLabel: 'Preferences',
      icon: meta.icon,
    };
  }
  if (/^\/files\/folders\/[^/]+$/.test(normalized)) {
    return {
      id: 'folder-details',
      label: 'Folder Details',
      path: normalized,
      groupId: 'documents',
      groupLabel: 'Documents',
      icon: 'FolderOpen',
    };
  }
  if (/^\/files\/[^/]+\/versions$/.test(normalized)) {
    return {
      id: 'file-versions',
      label: 'Version History',
      path: normalized,
      groupId: 'documents',
      groupLabel: 'Documents',
      icon: 'Clock',
    };
  }
  if (/^\/files\/[^/]+\/sharing$/.test(normalized)) {
    return {
      id: 'file-sharing',
      label: 'Sharing Settings',
      path: normalized,
      groupId: 'documents',
      groupLabel: 'Documents',
      icon: 'Share2',
    };
  }
  if (/^\/files\/[^/]+$/.test(normalized)) {
    return {
      id: 'file-details',
      label: 'File Details',
      path: normalized,
      groupId: 'documents',
      groupLabel: 'Documents',
      icon: 'FileText',
    };
  }
  if (/^\/ai\/conversations\/[^/]+$/.test(normalized)) {
    return {
      id: 'ai-conversation',
      label: 'AI Conversation',
      path: normalized,
      groupId: 'ai-assistant',
      groupLabel: 'AI Assistant',
      icon: 'Sparkles',
    };
  }
  if (normalized === '/ai/workload') {
    return {
      id: 'ai-workload',
      label: 'Workload Insights',
      path: normalized,
      groupId: 'ai-assistant',
      groupLabel: 'AI Assistant',
      icon: 'Scale',
    };
  }
  if (normalized === '/ai/usage') {
    return {
      id: 'ai-usage',
      label: 'AI Usage & Costs',
      path: normalized,
      groupId: 'ai-assistant',
      groupLabel: 'AI Assistant',
      icon: 'BarChart3',
    };
  }
  if (/^\/integrations\/[^/]+$/.test(normalized)) {
    return {
      id: 'integration-details',
      label: 'Integration Details',
      path: normalized,
      groupId: 'integrations',
      groupLabel: 'Integrations',
      icon: 'Plug',
    };
  }
  if (/^\/whiteboards\/\d+$/.test(normalized)) {
    return {
      id: 'whiteboard-editor',
      label: 'Whiteboard Editor',
      path: normalized,
      groupId: 'whiteboard',
      groupLabel: 'Whiteboard',
      icon: 'PenTool',
    };
  }
  return null;
}

export function getGroupIdForPath(pathname, groups = SIDEBAR_GROUPS) {
  const match = findRouteByPath(pathname, groups);
  return match ? match.groupId : null;
}

export function searchNavItems(query, groups = SIDEBAR_GROUPS) {
  const trimmed = String(query || '').trim().toLowerCase();
  if (!trimmed) {
    return [];
  }

  return flattenNavItems(groups).filter((item) => {
    const haystack = `${item.label} ${item.groupLabel} ${item.path}`.toLowerCase();
    return haystack.includes(trimmed);
  });
}

export function getDefaultOpenGroups(groups = SIDEBAR_GROUPS) {
  return groups.reduce((acc, group) => {
    acc[group.id] = true;
    return acc;
  }, {});
}

/**
 * Role-based navigation policy (single source of truth for Sidebar, Topbar, and Route Guards).
 * Tiers:
 *   - 'admin'    -> super_admin, organization_owner, organization_admin
 *   - 'manager'  -> project_manager, manager, team_leader
 *   - 'employee' -> employee, guest
 */
export const ROLE_NAV_POLICIES = {
  // Workspace
  overview: { allowedTiers: ['admin', 'manager'] },
  'my-workspace': { allowedTiers: ['admin', 'manager', 'employee'] },

  // Organization
  'organization-overview': { allowedTiers: ['admin', 'manager'] },
  'organization-details': { allowedTiers: ['admin'], requiredPermission: 'organization.details.manage' },
  'organization-employees': { allowedTiers: ['admin', 'manager'], requiredPermission: 'employee.view' },
  'organization-settings': { allowedTiers: ['admin'], requiredPermission: 'organization.settings.manage' },

  // Project Management
  'projects-overview': { allowedTiers: ['admin', 'manager'], requiredPermission: 'project.overview.view' },
  'all-projects': {
    allowedTiers: ['admin', 'manager', 'employee'],
    requiredPermission: 'project.view',
    roleLabels: {
      admin: 'All Projects',
      manager: 'All Assigned Projects',
      employee: 'My Projects',
    },
  },
  'create-project': { allowedTiers: ['admin', 'manager'], requiredPermission: 'project.create' },
  'project-timeline': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'project.view' },

  // Task Management
  'tasks-overview': { allowedTiers: ['admin', 'manager'], requiredPermission: 'task.overview.view' },
  'my-tasks': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'task.view' },
  'all-tasks': {
    allowedTiers: ['admin', 'manager'],
    requiredPermission: 'task.all.view',
    roleLabels: {
      admin: 'All Tasks',
      manager: 'Team Tasks',
    },
  },
  'kanban-board': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'task.view' },
  'create-task': { allowedTiers: ['admin', 'manager'], requiredPermission: 'task.create' },
  'task-calendar': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'task.view' },
  'task-templates': { allowedTiers: ['admin', 'manager'], requiredPermission: 'task.templates.view' },
  'workflow-settings': { allowedTiers: ['admin'], requiredPermission: 'workflows.manage' },
  'automation-rules': { allowedTiers: ['admin'], requiredPermission: 'automations.manage' },

  // Team Management
  'teams-overview': { allowedTiers: ['admin', 'manager'], requiredPermission: 'team.overview.view' },
  'all-teams': {
    allowedTiers: ['admin', 'manager', 'employee'],
    requiredPermission: 'team.view',
    roleLabels: {
      admin: 'All Teams',
      manager: 'My Teams',
      employee: 'My Teams',
    },
  },
  'create-team': { allowedTiers: ['admin'], requiredPermission: 'team.create' },
  'team-members': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'team.view' },

  // Communication
  messages: { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'chat.view' },
  discussions: { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'chat.view' },
  'team-discussions': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'chat.view' },
  'project-discussions': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'chat.view' },
  'meeting-minutes-dir': { allowedTiers: ['admin', 'manager'], requiredPermission: 'meeting_minutes.view' },
  'decision-register': { allowedTiers: ['admin', 'manager'], requiredPermission: 'decision_register.view' },
  notifications: { allowedTiers: ['admin', 'manager', 'employee'] },
  'activity-center': { allowedTiers: ['admin', 'manager', 'employee'] },

  // Calendar & Meetings
  'calendar-all': { allowedTiers: ['admin', 'manager'], requiredPermission: 'calendar.all.view' },
  'calendar-my': { allowedTiers: ['admin', 'manager', 'employee'] },
  'calendar-team': { allowedTiers: ['admin', 'manager', 'employee'] },
  'calendar-projects': { allowedTiers: ['admin', 'manager'], requiredPermission: 'calendar.project.view' },
  'calendar-organization': { allowedTiers: ['admin'], requiredPermission: 'calendar.org.view' },
  meetings: { allowedTiers: ['admin', 'manager', 'employee'] },

  // Documents
  'files-all': { allowedTiers: ['admin'], requiredPermission: 'files.all.view' },
  'files-mine': { allowedTiers: ['admin', 'manager', 'employee'] },
  'files-shared': { allowedTiers: ['admin', 'manager', 'employee'] },
  'files-recent': { allowedTiers: ['admin', 'manager', 'employee'] },
  'files-projects': { allowedTiers: ['admin', 'manager', 'employee'] },
  'files-teams': { allowedTiers: ['admin', 'manager', 'employee'] },

  // Whiteboard
  'whiteboards-all': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'whiteboard.view' },
  'whiteboards-mine': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'whiteboard.view' },
  'whiteboards-shared': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'whiteboard.view' },
  'whiteboards-create': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'whiteboard.create' },
  'whiteboards-templates': { allowedTiers: ['admin', 'manager', 'employee'], requiredPermission: 'whiteboard.view' },

  // Insights
  reports: { allowedTiers: ['admin', 'manager'], requiredPermission: 'reports.view' },
  analytics: { allowedTiers: ['admin', 'manager'], requiredPermission: 'analytics.view' },
  'meeting-analytics': { allowedTiers: ['admin', 'manager'], requiredPermission: 'analytics.view' },

  // AI Assistant
  'ai-dashboard': { allowedTiers: ['admin', 'manager', 'employee'] },
  'ai-tasks': { allowedTiers: ['admin', 'manager', 'employee'] },
  'ai-meetings': { allowedTiers: ['admin', 'manager', 'employee'] },
  'ai-projects': { allowedTiers: ['admin', 'manager'], requiredPermission: 'ai.project_insights' },
  'ai-documents': { allowedTiers: ['admin', 'manager', 'employee'] },

  // Integrations (Admin only)
  'integrations-center': { allowedTiers: ['admin'], requiredPermission: 'integrations.manage' },
  'integrations-connected': { allowedTiers: ['admin'], requiredPermission: 'integrations.manage' },
  'integrations-webhooks': { allowedTiers: ['admin'], requiredPermission: 'integrations.manage' },
  'integrations-activity': { allowedTiers: ['admin'], requiredPermission: 'integrations.manage' },

  // Preferences
  'my-profile': { allowedTiers: ['admin', 'manager', 'employee'] },
  settings: { allowedTiers: ['admin', 'manager', 'employee'] },
  'notification-settings': { allowedTiers: ['admin', 'manager', 'employee'] },
  'workspace-settings': { allowedTiers: ['admin', 'manager'], requiredPermission: 'workspace.settings.manage' },
  'account-settings': { allowedTiers: ['admin', 'manager', 'employee'] },
};

export function normalizeNavRoleTier(role) {
  const cleaned = String(role || '').trim().toLowerCase();
  if (
    cleaned === 'super_admin' ||
    cleaned === 'organization_owner' ||
    cleaned === 'organization_admin'
  ) {
    return 'admin';
  }
  if (
    cleaned === 'manager' ||
    cleaned === 'project_manager' ||
    cleaned === 'team_leader'
  ) {
    return 'manager';
  }
  return 'employee';
}

export function getNavTierBadgeLabel(role) {
  const tier = normalizeNavRoleTier(role);
  if (tier === 'admin') return 'Admin';
  if (tier === 'manager') return 'Manager';
  return 'Employee';
}

export function isNavItemAllowed(item, role, permissions = []) {
  const tier = normalizeNavRoleTier(role);
  const policy = ROLE_NAV_POLICIES[item.id];

  if (item.adminOnly && tier !== 'admin') {
    return false;
  }

  if (!policy) {
    return true;
  }

  if (Array.isArray(policy.allowedTiers) && !policy.allowedTiers.includes(tier)) {
    return false;
  }

  if (
    policy.requiredPermission &&
    Array.isArray(permissions) &&
    permissions.length > 0 &&
    !permissions.includes(policy.requiredPermission)
  ) {
    return false;
  }

  return true;
}

/**
 * Builds the dynamic sidebar navigation tree for the active authenticated user's
 * role and permissions, applying role-specific labels and hiding empty groups.
 */
export function buildRoleNavigation(userContext = {}, groups = SIDEBAR_GROUPS) {
  const role = userContext?.role || 'employee';
  const permissions = Array.isArray(userContext?.permissions) ? userContext.permissions : [];
  const tier = normalizeNavRoleTier(role);

  return groups
    .map((group) => {
      const visibleItems = group.items
        .filter((item) => isNavItemAllowed(item, role, permissions))
        .map((item) => {
          const policy = ROLE_NAV_POLICIES[item.id];
          const label = policy?.roleLabels?.[tier] || item.label;
          return {
            ...item,
            label,
            requiredPermission: policy?.requiredPermission || null,
          };
        });

      if (visibleItems.length === 0) {
        return null;
      }

      return {
        ...group,
        items: visibleItems,
      };
    })
    .filter(Boolean);
}

/**
 * Returns the route access policy for direct URL guards.
 */
export function getRouteAccessPolicy(pathname) {
  const normalized =
    pathname && pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';
  const match = findRouteByPath(normalized);
  if (!match) return null;
  const policy = ROLE_NAV_POLICIES[match.id];
  if (!policy) return null;
  return {
    allowedTiers: policy.allowedTiers || null,
    requiredPermission: policy.requiredPermission || null,
    adminOnly: Boolean(match.adminOnly),
  };
}

