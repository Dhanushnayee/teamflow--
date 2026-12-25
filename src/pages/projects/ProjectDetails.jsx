import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import {
  Activity,
  Archive,
  ArrowLeft,
  Flag,
  LayoutDashboard,
  Settings,
  Users,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { recordRecentWorkspaceItem } from '../../services/preferencesService.js';
import { getProject } from '../../services/projectService.js';
import { getInitials } from '../../utils/organizationHelpers.js';
import {
  PROJECT_PRIORITY_DOT,
  PROJECT_PRIORITY_TEXT,
  PROJECT_STATUS_DOT,
  PROJECT_STATUS_TEXT,
  safeLogoUrl,
} from '../../utils/projectHelpers.js';

export default function ProjectDetails() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshProject = useCallback(
    async (signal) => {
      if (!projectId) return;
      setLoading(true);
      setError('');
      try {
        const data = await getProject(projectId, signal);
        setProject(data);
        if (data?.id) {
          recordRecentWorkspaceItem('project', data.id).catch(() => {});
        }
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Unable to load project details.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [projectId]
  );

  useEffect(() => {
    const controller = new AbortController();
    refreshProject(controller.signal);
    return () => controller.abort();
  }, [refreshProject]);

  if (loading && !project) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-rose-200 bg-white p-10 text-center">
        <h1 className="text-lg font-semibold text-slate-900">Project Not Found</h1>
        <p className="mt-1 text-sm text-slate-500">
          {error || 'This project may have been removed or the ID is invalid.'}
        </p>
        <Link
          to="/projects/directory"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Back to All Projects
        </Link>
      </div>
    );
  }

  const logoSrc = safeLogoUrl(project.logo);
  const tabs = [
    { to: `/projects/${project.id}`, label: 'Overview', icon: LayoutDashboard, end: true },
    { to: `/projects/${project.id}/members`, label: 'Members', icon: Users, count: project.member_count },
    { to: `/projects/${project.id}/milestones`, label: 'Milestones', icon: Flag, count: project.milestone_count },
    { to: `/projects/${project.id}/activity`, label: 'Activity', icon: Activity },
    { to: `/projects/${project.id}/settings`, label: 'Settings', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <Link
          to="/projects/directory"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to All Projects
        </Link>
      </div>

      <header className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={`${project.name} logo`}
                width={56}
                height={56}
                decoding="async"
                className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white">
                {getInitials(project.name)}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {project.name}
                </h1>
                <span className="font-mono text-xs font-semibold text-slate-500">
                  {project.project_key}
                </span>
                {project.archived && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archived
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    PROJECT_STATUS_TEXT[project.status] || 'text-slate-600'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      PROJECT_STATUS_DOT[project.status] || 'bg-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  {project.status_label || project.status}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    PROJECT_PRIORITY_TEXT[project.priority] || 'text-slate-600'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      PROJECT_PRIORITY_DOT[project.priority] || 'bg-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  {project.priority_label || project.priority} Priority
                </span>
                <span className="text-slate-500">
                  Team: <strong className="font-medium text-slate-700">{project.team_details?.name || 'Unassigned'}</strong>
                </span>
              </div>
            </div>
          </div>

          <Link
            to={`/projects/${project.id}/settings`}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Project Settings
          </Link>
        </div>

        <nav
          aria-label="Project sections"
          className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 sm:px-6"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="text-xs text-slate-400 tabular-nums">{tab.count}</span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </header>

      <Outlet context={{ project, refreshProject }} />
    </div>
  );
}
