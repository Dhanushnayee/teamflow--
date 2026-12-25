import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Calendar, DollarSign, Flag, Mail, Users } from 'lucide-react';
import { getProjectActivities, getProjectProgress } from '../../services/projectService.js';
import { formatReadableDate, getInitials } from '../../utils/organizationHelpers.js';
import { formatCurrency, formatShortDate } from '../../utils/projectHelpers.js';
import ProjectProgress from '../../components/projects/ProjectProgress.jsx';
import ProjectActivityFeed from '../../components/projects/ProjectActivityFeed.jsx';

export default function ProjectOverview() {
  const { project } = useOutletContext();
  const [progress, setProgress] = useState(project.progress || null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      try {
        const [progData, actData] = await Promise.all([
          getProjectProgress(project.id, controller.signal),
          getProjectActivities(project.id, controller.signal),
        ]);
        setProgress(progData);
        setActivities(Array.isArray(actData?.results) ? actData.results.slice(0, 6) : []);
      } catch {
        // Ignore cancellation
      } finally {
        setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [project.id]);

  const manager = project.manager_details;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Project Timeline</p>
            <Calendar className="h-4 w-4 text-blue-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900 tabular-nums">
            {formatShortDate(project.start_date)} – {formatShortDate(project.end_date)}
          </p>
          <p className={`mt-1 text-xs ${project.is_overdue ? 'font-medium text-rose-600' : 'text-slate-500'}`}>
            {project.is_overdue ? 'Past target end date' : `Created ${formatReadableDate(project.created_at)}`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Budget</p>
            <DollarSign className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(project.budget)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {project.budget ? 'Allocated budget' : 'No budget specified'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Project Members</p>
            <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-semibold text-slate-900 tabular-nums">
            {project.member_count ?? 0}
          </p>
          <Link
            to={`/projects/${project.id}/members`}
            className="mt-1 inline-block text-xs font-medium text-blue-600 hover:underline"
          >
            Manage roster
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Milestones</p>
            <Flag className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-semibold text-slate-900 tabular-nums">
            {project.completed_milestone_count ?? 0} / {project.milestone_count ?? 0}
          </p>
          <Link
            to={`/projects/${project.id}/milestones`}
            className="mt-1 inline-block text-xs font-medium text-blue-600 hover:underline"
          >
            View milestones
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">About This Project</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {project.description || 'No description has been added for this project yet.'}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
              <div>
                <span className="block text-slate-400">Organization</span>
                <span className="font-medium text-slate-800">{project.organization_name || '—'}</span>
              </div>
              <div>
                <span className="block text-slate-400">Assigned Team</span>
                {project.team_details ? (
                  <Link
                    to={`/teams/${project.team_details.id}`}
                    className="font-medium text-blue-600 hover:underline"
                  >
                    {project.team_details.name}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-700">Unassigned</span>
                )}
              </div>
            </div>
          </section>

          <ProjectProgress progress={progress} loading={loading} />
        </div>

        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Project Manager</h2>
            {manager ? (
              <div className="mt-4 flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
                  {getInitials(manager.full_name)}
                </span>
                <div className="min-w-0">
                  <Link
                    to={`/organization/employees/${manager.id}`}
                    className="block truncate font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {manager.full_name}
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {manager.job_title} · {manager.employee_id}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{manager.email}</span>
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                No project manager assigned. Select one in{' '}
                <Link to={`/projects/${project.id}/settings`} className="text-blue-600 hover:underline">
                  Project Settings
                </Link>
                .
              </p>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
              <Link
                to={`/projects/${project.id}/activity`}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                View all
              </Link>
            </div>
            <ProjectActivityFeed activities={activities} loading={loading} />
          </section>
        </div>
      </div>
    </div>
  );
}
