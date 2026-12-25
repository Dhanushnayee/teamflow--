import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Eye, Settings, Trash2, UsersRound } from 'lucide-react';
import { formatReadableDate, getInitials } from '../../utils/organizationHelpers.js';
import {
  safeAvatarUrl,
  TEAM_STATUS_DOT,
  TEAM_STATUS_TEXT,
} from '../../utils/teamHelpers.js';

export default function TeamTable({
  teams = [],
  loading = false,
  page = 1,
  pageSize = 9,
  totalCount = 0,
  totalPages = 1,
  onPageChange,
  onDelete,
  onClearFilters,
}) {
  const startItem = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalCount);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Team Leader</th>
              <th className="px-4 py-3">Members</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={7} className="px-4 py-3.5">
                    <div className="h-5 w-full animate-pulse rounded bg-slate-100" />
                  </td>
                </tr>
              ))
            ) : teams.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-14 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <UsersRound className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    No matching teams found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Adjust your filters or create a new team for this organization.
                  </p>
                  {onClearFilters ? (
                    <button
                      type="button"
                      onClick={onClearFilters}
                      className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Clear filters
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              teams.map((team) => {
                const avatarSrc = safeAvatarUrl(team.avatar);
                return (
                  <tr key={team.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt={`${team.name} avatar`}
                            width={36}
                            height={36}
                            loading="lazy"
                            decoding="async"
                            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
                            {getInitials(team.name)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <Link
                            to={`/teams/${team.id}`}
                            className="block truncate font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {team.name}
                          </Link>
                          <p className="max-w-[260px] truncate text-xs text-slate-500">
                            {team.description || '—'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                      {team.department}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                      {team.leader_details?.full_name || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-slate-700 tabular-nums">
                      {team.member_count}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                      {formatReadableDate(team.created_at)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          TEAM_STATUS_TEXT[team.status] || 'text-slate-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            TEAM_STATUS_DOT[team.status] || 'bg-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        {team.status_label || team.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/teams/${team.id}`}
                          aria-label={`View ${team.name}`}
                          title="View details"
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <Link
                          to={`/teams/${team.id}/settings`}
                          aria-label={`Settings for ${team.name}`}
                          title="Team settings"
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Settings className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        {onDelete ? (
                          <button
                            type="button"
                            onClick={() => onDelete(team)}
                            aria-label={`Delete ${team.name}`}
                            title="Delete team"
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-4 py-3 sm:flex-row">
        <p className="text-xs text-slate-600 tabular-nums">
          {totalCount === 0
            ? 'Showing 0 teams'
            : `Showing ${startItem}–${endItem} of ${totalCount} teams`}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange?.(page - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </button>
          <span className="px-2 text-xs font-medium text-slate-700 tabular-nums">
            Page {page} of {Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => onPageChange?.(page + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
