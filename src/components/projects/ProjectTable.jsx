import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Eye, Settings, Trash2 } from 'lucide-react';
import {
  formatShortDate,
  PROJECT_PRIORITY_DOT,
  PROJECT_PRIORITY_TEXT,
  PROJECT_STATUS_DOT,
  PROJECT_STATUS_TEXT,
} from '../../utils/projectHelpers.js';

export default function ProjectTable({
  projects = [],
  loading = false,
  page = 1,
  totalPages = 1,
  totalCount = 0,
  onPageChange,
  onDelete,
}) {
  if (loading) {
    return (
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-3">
                Project
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">
                Key
              </th>
              <th scope="col" className="px-3 py-3">
                Team
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">
                Manager
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">
                Status
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">
                Priority
              </th>
              <th scope="col" className="px-3 py-3">
                Timeline
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                Members
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {projects.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-12 text-center text-sm text-slate-500">
                  No projects match your current filters.
                </td>
              </tr>
            ) : (
              projects.map((project) => (
                <tr key={project.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-3 py-3">
                    <Link
                      to={`/projects/${project.id}`}
                      className="font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {project.name}
                    </Link>
                    {project.archived && (
                      <span className="ml-2 text-[11px] font-medium text-slate-400">
                        Archived
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-600">
                    {project.project_key}
                  </td>
                  <td className="max-w-[160px] truncate px-3 py-3 text-xs text-slate-700" title={project.team_details?.name || ''}>
                    {project.team_details?.name || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-700">
                    {project.manager_details?.full_name || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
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
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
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
                  </td>
                  <td className="px-3 py-3 text-xs tabular-nums">
                    <span className={project.is_overdue ? 'font-medium text-rose-600' : 'text-slate-600'}>
                      {formatShortDate(project.start_date)} – {formatShortDate(project.end_date)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right text-slate-700 tabular-nums">
                    {project.member_count ?? 0}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-0.5">
                      <Link
                        to={`/projects/${project.id}`}
                        title="View project"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <Link
                        to={`/projects/${project.id}/settings`}
                        title="Project settings"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Settings className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => onDelete?.(project)}
                        title="Delete project"
                        aria-label={`Delete ${project.name}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
        <span className="tabular-nums">
          Page {page} of {totalPages} · {totalCount}{' '}
          {totalCount === 1 ? 'project' : 'projects'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange?.(page - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange?.(page + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
