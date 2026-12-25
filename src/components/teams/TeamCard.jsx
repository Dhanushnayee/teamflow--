import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, Users } from 'lucide-react';
import { formatReadableDate, getInitials } from '../../utils/organizationHelpers.js';
import {
  safeAvatarUrl,
  TEAM_STATUS_DOT,
  TEAM_STATUS_TEXT,
} from '../../utils/teamHelpers.js';

export default function TeamCard({ team }) {
  const avatarSrc = safeAvatarUrl(team.avatar);
  const leaderName = team.leader_details?.full_name || 'Unassigned';

  return (
    <Link
      to={`/teams/${team.id}`}
      className="group flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-[border-color,box-shadow] hover:border-blue-300 hover:shadow-sm"
    >
      <div>
        <div className="flex items-start gap-3">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={`${team.name} avatar`}
              width={44}
              height={44}
              loading="lazy"
              decoding="async"
              className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover"
            />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
              {getInitials(team.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold leading-snug text-slate-900 transition-colors group-hover:text-blue-600">
              {team.name}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="text-slate-500">{team.department}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 font-medium ${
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
            </div>
          </div>
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {team.description || 'No description provided for this team yet.'}
        </p>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-3.5">
        <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
          <div className="min-w-0">
            <span className="text-slate-400">Leader: </span>
            <span className="font-medium text-slate-800">{leaderName}</span>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600"
            aria-hidden="true"
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {team.member_count} {team.member_count === 1 ? 'member' : 'members'}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {formatReadableDate(team.created_at)}
          </span>
        </div>
      </div>
    </Link>
  );
}
