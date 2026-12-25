import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ErrorBoundary from '../components/common/ErrorBoundary.jsx';
import AppLayout from '../components/layout/AppLayout.jsx';
import ProtectedRoute from '../components/auth/ProtectedRoute.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { OrganizationProvider } from '../context/OrganizationContext.jsx';
import { NotificationProvider } from '../context/NotificationContext.jsx';
import { PreferencesProvider } from '../context/PreferencesContext.jsx';
import Dashboard from '../pages/Dashboard.jsx';
import PlaceholderPage from '../pages/PlaceholderPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import {
  flattenNavItems,
  getRouteAccessPolicy,
  normalizeNavRoleTier,
} from '../utils/navigationConfig.js';

// Public authentication & authorization pages (lazy-loaded outside AppLayout)
const LoginPage = lazy(() => import('../pages/auth/LoginPage.jsx'));
const SignupPage = lazy(() => import('../pages/auth/SignupPage.jsx'));
const VerifyEmailPage = lazy(() => import('../pages/auth/VerifyEmailPage.jsx'));
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage.jsx'));
const UnauthorizedPage = lazy(() => import('../pages/auth/UnauthorizedPage.jsx'));
const ForbiddenPage = lazy(() => import('../pages/auth/ForbiddenPage.jsx'));

// Route-based lazy loading for all secondary pages to optimize initial bundle size
const MyWorkspacePage = lazy(() => import('../pages/MyWorkspacePage.jsx'));
const OrganizationOverview = lazy(() => import('../pages/organization/OrganizationOverview.jsx'));
const OrganizationDetails = lazy(() => import('../pages/organization/OrganizationDetails.jsx'));
const OrganizationEmployees = lazy(() => import('../pages/organization/OrganizationEmployees.jsx'));
const OrganizationSettings = lazy(() => import('../pages/organization/OrganizationSettings.jsx'));
const EmployeeProfile = lazy(() => import('../pages/organization/EmployeeProfile.jsx'));
const TeamsOverview = lazy(() => import('../pages/teams/TeamsOverview.jsx'));
const TeamsDirectory = lazy(() => import('../pages/teams/TeamsDirectory.jsx'));
const CreateTeam = lazy(() => import('../pages/teams/CreateTeam.jsx'));
const TeamDetails = lazy(() => import('../pages/teams/TeamDetails.jsx'));
const TeamMembers = lazy(() => import('../pages/teams/TeamMembers.jsx'));
const TeamSettings = lazy(() => import('../pages/teams/TeamSettings.jsx'));
const ProjectsOverview = lazy(() => import('../pages/projects/ProjectsOverview.jsx'));
const ProjectsDirectory = lazy(() => import('../pages/projects/ProjectsDirectory.jsx'));
const CreateProject = lazy(() => import('../pages/projects/CreateProject.jsx'));
const ProjectTimeline = lazy(() => import('../pages/projects/ProjectTimeline.jsx'));
const ProjectDetails = lazy(() => import('../pages/projects/ProjectDetails.jsx'));
const ProjectOverview = lazy(() => import('../pages/projects/ProjectOverview.jsx'));
const ProjectMembers = lazy(() => import('../pages/projects/ProjectMembers.jsx'));
const ProjectMilestones = lazy(() => import('../pages/projects/ProjectMilestones.jsx'));
const ProjectActivity = lazy(() => import('../pages/projects/ProjectActivity.jsx'));
const ProjectSettings = lazy(() => import('../pages/projects/ProjectSettings.jsx'));
const TasksOverview = lazy(() => import('../pages/tasks/TasksOverview.jsx'));
const TasksDirectory = lazy(() => import('../pages/tasks/TasksDirectory.jsx'));
const MyTasks = lazy(() => import('../pages/tasks/MyTasks.jsx'));
const KanbanBoardPage = lazy(() => import('../pages/tasks/KanbanBoard.jsx'));
const TaskCalendarPage = lazy(() => import('../pages/tasks/TaskCalendarPage.jsx'));
const CreateTask = lazy(() => import('../pages/tasks/CreateTask.jsx'));
const TaskDetails = lazy(() => import('../pages/tasks/TaskDetails.jsx'));
const MessagesPage = lazy(() => import('../pages/chat/MessagesPage.jsx'));
const CalendarPage = lazy(() => import('../pages/calendar/CalendarPage.jsx'));
const MyCalendar = lazy(() => import('../pages/calendar/MyCalendar.jsx'));
const TeamCalendar = lazy(() => import('../pages/calendar/TeamCalendar.jsx'));
const ProjectCalendar = lazy(() => import('../pages/calendar/ProjectCalendar.jsx'));
const OrganizationCalendar = lazy(() => import('../pages/calendar/OrganizationCalendar.jsx'));
const MeetingsPage = lazy(() => import('../pages/calendar/MeetingsPage.jsx'));
const UpcomingEvents = lazy(() => import('../pages/calendar/UpcomingEvents.jsx'));
const EventDetailsPage = lazy(() => import('../pages/calendar/EventDetailsPage.jsx'));
const NotificationsPage = lazy(() => import('../pages/notifications/NotificationsPage.jsx'));
const ActivityCenterPage = lazy(() => import('../pages/notifications/ActivityCenterPage.jsx'));
const AnalyticsDashboard = lazy(() => import('../pages/analytics/AnalyticsDashboard.jsx'));
const ProjectAnalytics = lazy(() => import('../pages/analytics/ProjectAnalytics.jsx'));
const TaskAnalytics = lazy(() => import('../pages/analytics/TaskAnalytics.jsx'));
const TeamAnalytics = lazy(() => import('../pages/analytics/TeamAnalytics.jsx'));
const EmployeeAnalytics = lazy(() => import('../pages/analytics/EmployeeAnalytics.jsx'));
const WorkloadAnalytics = lazy(() => import('../pages/analytics/WorkloadAnalytics.jsx'));
const TimeTrackingAnalytics = lazy(() => import('../pages/analytics/TimeTrackingAnalytics.jsx'));
const ActivityAnalytics = lazy(() => import('../pages/analytics/ActivityAnalytics.jsx'));
const ReportsPage = lazy(() => import('../pages/analytics/ReportsPage.jsx'));
const ReportPreview = lazy(() => import('../pages/analytics/ReportPreview.jsx'));
const GlobalSearchPage = lazy(() => import('../pages/search/GlobalSearchPage.jsx'));
const AdvancedTaskSearch = lazy(() => import('../pages/search/AdvancedTaskSearch.jsx'));
const AdvancedProjectSearch = lazy(() => import('../pages/search/AdvancedProjectSearch.jsx'));
const AdvancedEmployeeSearch = lazy(() => import('../pages/search/AdvancedEmployeeSearch.jsx'));
const SavedSearchesPage = lazy(() => import('../pages/search/SavedSearchesPage.jsx'));
const MyProfilePage = lazy(() => import('../pages/preferences/MyProfilePage.jsx'));
const EditProfilePage = lazy(() => import('../pages/preferences/EditProfilePage.jsx'));
const PersonalPreferencesPage = lazy(() => import('../pages/preferences/PersonalPreferencesPage.jsx'));
const AppearanceSettingsPage = lazy(() => import('../pages/preferences/AppearanceSettingsPage.jsx'));
const NotificationPreferencesPage = lazy(() => import('../pages/preferences/NotificationPreferencesPage.jsx'));
const WorkspaceSettingsPage = lazy(() => import('../pages/preferences/WorkspaceSettingsPage.jsx'));
const OrganizationBrandingPage = lazy(() => import('../pages/preferences/OrganizationBrandingPage.jsx'));
const AccountSettingsPage = lazy(() => import('../pages/preferences/AccountSettingsPage.jsx'));
const TaskTemplateLibrary = lazy(() => import('../pages/tasks/TaskTemplateLibrary.jsx'));
const WorkflowSettings = lazy(() => import('../pages/tasks/WorkflowSettings.jsx'));
const AutomationRulesPage = lazy(() => import('../pages/tasks/AutomationRulesPage.jsx'));
const AllFilesPage = lazy(() => import('../pages/files/AllFilesPage.jsx'));
const MyFilesPage = lazy(() => import('../pages/files/MyFilesPage.jsx'));
const SharedFilesPage = lazy(() => import('../pages/files/SharedFilesPage.jsx'));
const RecentFilesPage = lazy(() => import('../pages/files/RecentFilesPage.jsx'));
const ProjectDocumentsPage = lazy(() => import('../pages/files/ProjectDocumentsPage.jsx'));
const TeamDocumentsPage = lazy(() => import('../pages/files/TeamDocumentsPage.jsx'));
const FolderDetailsPage = lazy(() => import('../pages/files/FolderDetailsPage.jsx'));
const FileDetailsPage = lazy(() => import('../pages/files/FileDetailsPage.jsx'));
const FileVersionHistoryPage = lazy(() => import('../pages/files/FileVersionHistoryPage.jsx'));
const FileSharingPage = lazy(() => import('../pages/files/FileSharingPage.jsx'));
const MeetingDetailsPage = lazy(() => import('../pages/meetings/MeetingDetailsPage.jsx'));
const MeetingAgendaPage = lazy(() => import('../pages/meetings/MeetingAgendaPage.jsx'));
const MeetingMinutesPage = lazy(() => import('../pages/meetings/MeetingMinutesPage.jsx'));
const MinutesDirectoryPage = lazy(() => import('../pages/meetings/MinutesDirectoryPage.jsx'));
const DecisionRegisterPage = lazy(() => import('../pages/meetings/DecisionRegisterPage.jsx'));
const MeetingActionItemsPage = lazy(() => import('../pages/meetings/MeetingActionItemsPage.jsx'));
const MeetingAttendancePage = lazy(() => import('../pages/meetings/MeetingAttendancePage.jsx'));
const TeamDiscussionsPage = lazy(() => import('../pages/meetings/TeamDiscussionsPage.jsx'));
const ProjectDiscussionsPage = lazy(() => import('../pages/meetings/ProjectDiscussionsPage.jsx'));
const MeetingAnalyticsPage = lazy(() => import('../pages/meetings/MeetingAnalyticsPage.jsx'));
const AIAssistantDashboardPage = lazy(() => import('../pages/ai/AIAssistantDashboardPage.jsx'));
const AITaskAssistantPage = lazy(() => import('../pages/ai/AITaskAssistantPage.jsx'));
const AIMeetingAssistantPage = lazy(() => import('../pages/ai/AIMeetingAssistantPage.jsx'));
const AIProjectInsightsPage = lazy(() => import('../pages/ai/AIProjectInsightsPage.jsx'));
const AIWorkloadInsightsPage = lazy(() => import('../pages/ai/AIWorkloadInsightsPage.jsx'));
const AIDocumentAssistantPage = lazy(() => import('../pages/ai/AIDocumentAssistantPage.jsx'));
const AIUsageDashboardPage = lazy(() => import('../pages/ai/AIUsageDashboardPage.jsx'));
const IntegrationCenterPage = lazy(() => import('../pages/integrations/IntegrationCenterPage.jsx'));
const ConnectedAppsPage = lazy(() => import('../pages/integrations/ConnectedAppsPage.jsx'));
const IntegrationDetailsPage = lazy(() => import('../pages/integrations/IntegrationDetailsPage.jsx'));
const WebhooksPage = lazy(() => import('../pages/integrations/WebhooksPage.jsx'));
const IntegrationActivityPage = lazy(() => import('../pages/integrations/IntegrationActivityPage.jsx'));
const WhiteboardsLibraryPage = lazy(() => import('../pages/whiteboard/WhiteboardsLibraryPage.jsx'));
const CreateBoardPage = lazy(() => import('../pages/whiteboard/CreateBoardPage.jsx'));
const WhiteboardTemplatesPage = lazy(() => import('../pages/whiteboard/WhiteboardTemplatesPage.jsx'));
const WhiteboardEditorPage = lazy(() => import('../pages/whiteboard/WhiteboardEditorPage.jsx'));

const ALL_NAV_ROUTES = flattenNavItems();

function RouteFallback() {
  return (
    <div className="space-y-4 py-6" aria-busy="true" aria-label="Loading page">
      <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200/80" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-24 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="h-24 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="h-24 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="h-24 animate-pulse rounded-xl bg-slate-200/70" />
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
    </div>
  );
}

function withSuspense(node) {
  return (
    <ErrorBoundary compact>
      <Suspense fallback={<RouteFallback />}>{node}</Suspense>
    </ErrorBoundary>
  );
}

function HomeRoute() {
  const { activeRole, user } = useAuth();
  if (normalizeNavRoleTier(activeRole || user?.role) === 'employee') {
    return <Navigate to="/workspace" replace />;
  }
  return (
    <ErrorBoundary compact>
      <Dashboard />
    </ErrorBoundary>
  );
}

function wrapWithRoutePolicy(path, node) {
  const policy = getRouteAccessPolicy(path);
  if (!policy) return node;
  if (policy.adminOnly) {
    return <ProtectedRoute minRole="organization_admin">{node}</ProtectedRoute>;
  }
  if (policy.allowedTiers || policy.requiredPermission) {
    return (
      <ProtectedRoute
        allowedTiers={policy.allowedTiers}
        requiredPermission={policy.requiredPermission}
      >
        {node}
      </ProtectedRoute>
    );
  }
  return node;
}

function renderRouteElement(route) {
  if (route.path === '/') {
    return <HomeRoute />;
  }

  let element;
  switch (route.path) {
    case '/workspace':
      element = withSuspense(<MyWorkspacePage />);
      break;
    case '/organization':
      element = withSuspense(<OrganizationOverview />);
      break;
    case '/organization/details':
      element = withSuspense(<OrganizationDetails />);
      break;
    case '/organization/employees':
      element = withSuspense(<OrganizationEmployees />);
      break;
    case '/organization/settings':
      element = withSuspense(<OrganizationSettings />);
      break;
    case '/teams':
      element = withSuspense(<TeamsOverview />);
      break;
    case '/teams/directory':
      element = withSuspense(<TeamsDirectory />);
      break;
    case '/teams/create':
      element = withSuspense(<CreateTeam />);
      break;
    case '/teams/members':
      element = withSuspense(<TeamMembers />);
      break;
    case '/projects':
      element = withSuspense(<ProjectsOverview />);
      break;
    case '/projects/directory':
      element = withSuspense(<ProjectsDirectory />);
      break;
    case '/projects/create':
      element = withSuspense(<CreateProject />);
      break;
    case '/projects/timeline':
      element = withSuspense(<ProjectTimeline />);
      break;
    case '/tasks/overview':
      element = withSuspense(<TasksOverview />);
      break;
    case '/tasks/my-tasks':
      element = withSuspense(<MyTasks />);
      break;
    case '/tasks':
      element = withSuspense(<TasksDirectory />);
      break;
    case '/tasks/board':
      element = withSuspense(<KanbanBoardPage />);
      break;
    case '/tasks/calendar':
      element = withSuspense(<TaskCalendarPage />);
      break;
    case '/tasks/create':
      element = withSuspense(<CreateTask />);
      break;
    case '/tasks/templates':
      element = withSuspense(<TaskTemplateLibrary />);
      break;
    case '/tasks/workflows':
      element = withSuspense(<WorkflowSettings />);
      break;
    case '/tasks/automations':
      element = withSuspense(<AutomationRulesPage />);
      break;
    case '/messages':
      element = withSuspense(<MessagesPage initialFilter="ALL" />);
      break;
    case '/discussions':
      element = withSuspense(<MessagesPage initialFilter="CHANNEL" />);
      break;
    case '/calendar':
      element = withSuspense(<CalendarPage scope="all" />);
      break;
    case '/calendar/my-calendar':
      element = withSuspense(<MyCalendar />);
      break;
    case '/calendar/team':
      element = withSuspense(<TeamCalendar />);
      break;
    case '/calendar/projects':
      element = withSuspense(<ProjectCalendar />);
      break;
    case '/calendar/organization':
      element = withSuspense(<OrganizationCalendar />);
      break;
    case '/meetings':
      element = withSuspense(<MeetingsPage />);
      break;
    case '/notifications':
      element = withSuspense(<NotificationsPage />);
      break;
    case '/activity':
      element = withSuspense(<ActivityCenterPage />);
      break;
    case '/settings/notifications':
      element = withSuspense(<NotificationPreferencesPage />);
      break;
    case '/profile':
      element = withSuspense(<MyProfilePage />);
      break;
    case '/settings/personal':
      element = withSuspense(<PersonalPreferencesPage />);
      break;
    case '/settings/workspace':
      element = withSuspense(<WorkspaceSettingsPage />);
      break;
    case '/settings/account':
      element = withSuspense(<AccountSettingsPage />);
      break;
    case '/analytics':
      element = withSuspense(<AnalyticsDashboard />);
      break;
    case '/reports':
      element = withSuspense(<ReportsPage />);
      break;
    case '/files':
      element = withSuspense(<AllFilesPage />);
      break;
    case '/files/my-files':
      element = withSuspense(<MyFilesPage />);
      break;
    case '/files/shared':
      element = withSuspense(<SharedFilesPage />);
      break;
    case '/files/recent':
      element = withSuspense(<RecentFilesPage />);
      break;
    case '/files/projects':
      element = withSuspense(<ProjectDocumentsPage />);
      break;
    case '/files/teams':
      element = withSuspense(<TeamDocumentsPage />);
      break;
    case '/discussions/teams':
      element = withSuspense(<TeamDiscussionsPage />);
      break;
    case '/discussions/projects':
      element = withSuspense(<ProjectDiscussionsPage />);
      break;
    case '/meeting-minutes':
      element = withSuspense(<MinutesDirectoryPage />);
      break;
    case '/decisions':
      element = withSuspense(<DecisionRegisterPage />);
      break;
    case '/analytics/meetings':
      element = withSuspense(<MeetingAnalyticsPage />);
      break;
    case '/ai':
      element = withSuspense(<AIAssistantDashboardPage />);
      break;
    case '/ai/tasks':
      element = withSuspense(<AITaskAssistantPage />);
      break;
    case '/ai/meetings':
      element = withSuspense(<AIMeetingAssistantPage />);
      break;
    case '/ai/projects':
      element = withSuspense(<AIProjectInsightsPage />);
      break;
    case '/ai/documents':
      element = withSuspense(<AIDocumentAssistantPage />);
      break;
    case '/integrations':
      element = withSuspense(<IntegrationCenterPage />);
      break;
    case '/integrations/connected':
      element = withSuspense(<ConnectedAppsPage />);
      break;
    case '/integrations/webhooks':
      element = withSuspense(<WebhooksPage />);
      break;
    case '/integrations/activity':
      element = withSuspense(<IntegrationActivityPage />);
      break;
    case '/whiteboards':
      element = withSuspense(<WhiteboardsLibraryPage scope="all" />);
      break;
    case '/whiteboards/my-boards':
      element = withSuspense(<WhiteboardsLibraryPage scope="mine" />);
      break;
    case '/whiteboards/shared':
      element = withSuspense(<WhiteboardsLibraryPage scope="shared" />);
      break;
    case '/whiteboards/create':
      element = withSuspense(<CreateBoardPage />);
      break;
    case '/whiteboards/templates':
      element = withSuspense(<WhiteboardTemplatesPage />);
      break;
    default:
      element = <PlaceholderPage route={route} />;
      break;
  }
  return wrapWithRoutePolicy(route.path, element);
}

export default function AppRoutes() {
  return (
    <OrganizationProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <Routes>
            <Route path="/login" element={withSuspense(<LoginPage />)} />
            <Route path="/signup" element={withSuspense(<SignupPage />)} />
            <Route path="/verify-email" element={withSuspense(<VerifyEmailPage />)} />
            <Route path="/forgot-password" element={withSuspense(<ForgotPasswordPage />)} />
            <Route path="/reset-password" element={withSuspense(<ResetPasswordPage />)} />
            <Route path="/unauthorized" element={withSuspense(<UnauthorizedPage />)} />
            <Route path="/forbidden" element={withSuspense(<ForbiddenPage />)} />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              {ALL_NAV_ROUTES.map((route) => (
                <Route
                  key={route.id}
                  path={route.path}
                  element={renderRouteElement(route)}
                />
              ))}
              <Route path="/organization/employees/:employeeId" element={wrapWithRoutePolicy('/organization/employees', withSuspense(<EmployeeProfile />))} />
              <Route path="/teams/:teamId/settings" element={<ProtectedRoute allowedTiers={['admin', 'manager']}>{withSuspense(<TeamSettings />)}</ProtectedRoute>} />
              <Route path="/teams/:teamId" element={withSuspense(<TeamDetails />)} />
              <Route path="/projects/:projectId" element={withSuspense(<ProjectDetails />)}>
                <Route index element={withSuspense(<ProjectOverview />)} />
                <Route path="members" element={withSuspense(<ProjectMembers />)} />
                <Route path="milestones" element={withSuspense(<ProjectMilestones />)} />
                <Route path="activity" element={withSuspense(<ProjectActivity />)} />
                <Route path="settings" element={<ProtectedRoute allowedTiers={['admin', 'manager']}>{withSuspense(<ProjectSettings />)}</ProtectedRoute>} />
              </Route>
              <Route path="/tasks/:taskId" element={withSuspense(<TaskDetails />)} />
              <Route path="/messages/:conversationId" element={withSuspense(<MessagesPage initialFilter="ALL" />)} />
              <Route path="/calendar/upcoming" element={withSuspense(<UpcomingEvents />)} />
              <Route path="/calendar/events/:eventId" element={withSuspense(<EventDetailsPage />)} />
              <Route path="/analytics/projects" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="analytics.view">{withSuspense(<ProjectAnalytics />)}</ProtectedRoute>} />
              <Route path="/analytics/tasks" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="analytics.view">{withSuspense(<TaskAnalytics />)}</ProtectedRoute>} />
              <Route path="/analytics/teams" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="analytics.view">{withSuspense(<TeamAnalytics />)}</ProtectedRoute>} />
              <Route path="/analytics/employees" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="analytics.view">{withSuspense(<EmployeeAnalytics />)}</ProtectedRoute>} />
              <Route path="/analytics/workload" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="analytics.view">{withSuspense(<WorkloadAnalytics />)}</ProtectedRoute>} />
              <Route path="/analytics/time-tracking" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="analytics.view">{withSuspense(<TimeTrackingAnalytics />)}</ProtectedRoute>} />
              <Route path="/analytics/activity" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="analytics.view">{withSuspense(<ActivityAnalytics />)}</ProtectedRoute>} />
              <Route path="/reports/:reportId" element={<ProtectedRoute allowedTiers={['admin', 'manager']} requiredPermission="reports.view">{withSuspense(<ReportPreview />)}</ProtectedRoute>} />
              <Route path="/search" element={withSuspense(<GlobalSearchPage />)} />
              <Route path="/search/tasks" element={withSuspense(<AdvancedTaskSearch />)} />
              <Route path="/search/projects" element={withSuspense(<AdvancedProjectSearch />)} />
              <Route path="/search/employees" element={withSuspense(<AdvancedEmployeeSearch />)} />
              <Route path="/search/saved" element={withSuspense(<SavedSearchesPage />)} />
              <Route path="/profile/edit" element={withSuspense(<EditProfilePage />)} />
              <Route path="/settings" element={withSuspense(<PersonalPreferencesPage />)} />
              <Route path="/settings/appearance" element={withSuspense(<AppearanceSettingsPage />)} />
              <Route path="/settings/branding" element={<ProtectedRoute minRole="organization_admin">{withSuspense(<OrganizationBrandingPage />)}</ProtectedRoute>} />
              <Route path="/files/folders/:folderId" element={withSuspense(<FolderDetailsPage />)} />
              <Route path="/files/:fileId/versions" element={withSuspense(<FileVersionHistoryPage />)} />
              <Route path="/files/:fileId/sharing" element={withSuspense(<FileSharingPage />)} />
              <Route path="/files/:fileId" element={withSuspense(<FileDetailsPage />)} />
              <Route path="/meetings/:meetingId/agenda" element={withSuspense(<MeetingAgendaPage />)} />
              <Route path="/meetings/:meetingId/minutes" element={withSuspense(<MeetingMinutesPage />)} />
              <Route path="/meetings/:meetingId/action-items" element={withSuspense(<MeetingActionItemsPage />)} />
              <Route path="/meetings/:meetingId/attendance" element={withSuspense(<MeetingAttendancePage />)} />
              <Route path="/meetings/:meetingId" element={withSuspense(<MeetingDetailsPage />)} />
              <Route path="/ai/conversations/:conversationId" element={withSuspense(<AIAssistantDashboardPage />)} />
              <Route path="/ai/workload" element={withSuspense(<AIWorkloadInsightsPage />)} />
              <Route path="/ai/usage" element={withSuspense(<AIUsageDashboardPage />)} />
              <Route
                path="/integrations/:connectionId"
                element={withSuspense(
                  <ProtectedRoute minRole="organization_admin">
                    <IntegrationDetailsPage />
                  </ProtectedRoute>
                )}
              />
              <Route
                path="/whiteboards/:boardId"
                element={withSuspense(
                  <ProtectedRoute allowedTiers={['admin', 'manager', 'employee']} requiredPermission="whiteboard.view">
                    <WhiteboardEditorPage />
                  </ProtectedRoute>
                )}
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </NotificationProvider>
      </PreferencesProvider>
    </OrganizationProvider>
  );
}
