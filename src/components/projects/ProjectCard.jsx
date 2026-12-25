import { Link } from 'react-router-dom';
import { Calendar, Eye, Settings, Trash2, Users } from 'lucide-react';
import { getInitials } from '../../utils/organizationHelpers.js';
import {
  formatShortDate,
  PROJECT_PRIORITY_DOT,
  PROJECT_PRIORITY_TEXT,
  PROJECT_STATUS_DOT,
  PROJECT_STATUS_TEXT,
  safeLogoUrl,
} from '../../utils/projectHelpers.js';
import ProjectProgress from './ProjectProgress.jsx';

export default function ProjectCard({ project, onDelete }) {
  const logoSrc = safeLogoUrl(project.logo);
  const membersPreview = Array.isArray(project.members_preview) ? project.members_preview : [];
  const extraMembers = Math.max((project.member_count || 0) - membersPreview.length, 0);

  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300">
      <div className="flex items-start gap-3">
        {logoSrc ? (
          <img
            src={logoSrc}
            alt={`${project.name} logo`}
            width={44}
            height={44}
            loading="lazy"
            decoding="async"
            className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover"
          />
        ) : (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
            {getInitials(project.name)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <Link
            to={`/projects/${project.id}`}
            className="block text-[15px] font-semibold leading-snug text-slate-900 transition-colors hover:text-blue-600"
          >
            {project.name}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="font-mono font-medium text-slate-500">{project.project_key}</span>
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
              className={`inline-flex items-center gap-1 font-medium ${
                PROJECT_PRIORITY_TEXT[project.priority] || 'text-slate-600'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  PROJECT_PRIORITY_DOT[project.priority] || 'bg-slate-400'
                }`}
                aria-hidden="true"
              />
              {project.priority_label || project.priority}
            </span>
          </div>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
        {project.description || 'No project description provided yet.'}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-xs">
        <div className="min-w-0">
          <span className="block text-[11px] text-slate-400">Assigned Team</span>
          <span className="block truncate font-medium text-slate-800">
            {project.team_details?.name || 'Unassigned'}
          </span>
        </div>
        <div className="min-w-0">
          <span className="block text-[11px] text-slate-400">Project Manager</span>
          <span className="block truncate font-medium text-slate-800">
            {project.manager_details?.full_name || 'Unassigned'}
          </span>
        </div>
      </div>

      <div className="mt-4">
        <ProjectProgress progress={project.progress} compact />
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className={project.is_overdue ? 'font-medium text-rose-600' : ''}>
            {formatShortDate(project.start_date)} – {formatShortDate(project.end_date)}
          </span>
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {membersPreview.length > 0 ? (
            <div className="flex -space-x-1.5">
              {membersPreview.map((member) => (
                <span
                  key={member.id}
                  title={member.full_name}
                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-800 text-[10px] font-semibold text-white"
                >
                  {getInitials(member.full_name)}
                </span>
              ))}
              {extraMembers > 0 && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-[10px] font-semibold text-slate-600">
                  +{extraMembers}
                </span>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />0 members
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Link
            to={`/projects/${project.id}`}
            title="View project"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to={`/projects/${project.id}/settings`}
            title="Project settings"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => onDelete?.(project)}
            title="Delete project"
            aria-label={`Delete ${project.name}`}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
