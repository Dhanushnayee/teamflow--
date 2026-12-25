import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckSquare,
  FolderKanban,
  User,
  UsersRound,
} from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import ProfileHeader from '../../components/preferences/ProfileHeader.jsx';
import ProfileInformation from '../../components/preferences/ProfileInformation.jsx';
import ProfileCompletion from '../../components/preferences/ProfileCompletion.jsx';
import PreferenceSection from '../../components/preferences/PreferenceSection.jsx';
import { formatDateWithPrefs } from '../../utils/preferencesHelpers.js';

export default function MyProfilePage() {
  const { profile, preferences, loading, refreshProfile } = usePreferences();

  useEffect(() => {
    refreshProfile().catch(() => {});
  }, [refreshProfile]);

  if (loading && !profile) {
    return (
      <div className="space-y-4">
        <div className="h-12 rounded-xl bg-slate-200/70 animate-pulse" />
        <div className="h-44 rounded-xl bg-slate-200/70 animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  const tasksSummary = profile?.tasks_summary || {
    total: 0,
    completed: 0,
    in_progress: 0,
    overdue: 0,
    items: [],
  };

  return (
    <div className="space-y-5">
      <SettingsNavigation />
      <ProfileHeader profile={profile} showEditButton />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <PreferenceSection
            title="Profile Overview"
            description="Your workspace identity, contact details, and organization metadata."
            icon={User}
          >
            <ProfileInformation profile={profile} preferences={preferences} />
          </PreferenceSection>

          <PreferenceSection
            title="Assigned Tasks"
            description="Snapshot of tasks assigned directly to you."
            icon={CheckSquare}
            action={
              <Link
                to="/tasks/my-tasks"
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                View all tasks →
              </Link>
            }
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-4">
              {[
                { label: 'Total', value: tasksSummary.total },
                { label: 'In Progress', value: tasksSummary.in_progress },
                { label: 'Completed', value: tasksSummary.completed },
                { label: 'Overdue', value: tasksSummary.overdue },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-center"
                >
                  <p className="text-xl font-semibold tabular-nums text-slate-900">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{stat.label}</p>
                </div>
              ))}
            </div>

            {tasksSummary.items.length > 0 ? (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-100">
                {tasksSummary.items.map((task) => (
                  <Link
                    key={task.id}
                    to={`/tasks/${task.id}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{task.title}</p>
                      <p className="text-xs text-slate-500">
                        {task.task_key} · {String(task.status || '').replace(/_/g, ' ')}
                      </p>
                    </div>
                    {task.due_date ? (
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {formatDateWithPrefs(task.due_date, preferences)}
                      </span>
                    ) : null}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No tasks are currently assigned to you.</p>
            )}
          </PreferenceSection>

          <PreferenceSection
            title="Recent Activity"
            description="Latest updates across your organization workspace."
            icon={Activity}
            action={
              <Link
                to="/activity"
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Activity center →
              </Link>
            }
          >
            {profile?.recent_activity?.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {profile.recent_activity.map((item, idx) => (
                  <li key={item.id || idx} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800">{item.description}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{item.actor_name}</p>
                    </div>
                    {item.created_at ? (
                      <span className="shrink-0 text-xs tabular-nums text-slate-400">
                        {formatDateWithPrefs(item.created_at, preferences)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No recent activity recorded yet.</p>
            )}
          </PreferenceSection>
        </div>

        <div className="space-y-5">
          <PreferenceSection
            title="Profile Completion"
            description="Keep your details updated so teammates can reach you easily."
          >
            <ProfileCompletion profile={profile} />
          </PreferenceSection>

          <PreferenceSection
            title="Teams"
            description="Teams you lead or collaborate with."
            icon={UsersRound}
          >
            {profile?.teams?.length > 0 ? (
              <ul className="space-y-2">
                {profile.teams.map((team) => (
                  <li key={`${team.id}-${team.role}`}>
                    <Link
                      to={`/teams/${team.id}`}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-sm hover:bg-slate-100 transition-colors"
                    >
                      <span className="truncate font-medium text-slate-900">{team.name}</span>
                      <span className="shrink-0 text-xs capitalize text-slate-500">
                        {String(team.role || 'member').replace(/_/g, ' ')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Not assigned to any teams yet.</p>
            )}
          </PreferenceSection>

          <PreferenceSection
            title="Projects"
            description="Active initiatives linked to your profile."
            icon={FolderKanban}
          >
            {profile?.projects?.length > 0 ? (
              <ul className="space-y-2">
                {profile.projects.map((project) => (
                  <li key={project.id}>
                    <Link
                      to={`/projects/${project.id}`}
                      className="block rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 hover:bg-slate-100 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-slate-900">
                          {project.name}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-500">
                          {project.progress}%
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {project.key} · {String(project.status || '').replace(/_/g, ' ')}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No projects assigned yet.</p>
            )}
          </PreferenceSection>
        </div>
      </div>
    </div>
  );
}
