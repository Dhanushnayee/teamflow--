import { Link } from 'react-router-dom';
import { Briefcase, Building2, Mail, MapPin, Pencil, ShieldCheck } from 'lucide-react';
import { getInitials } from '../../utils/preferencesHelpers.js';

export default function ProfileHeader({ profile, showEditButton = true }) {
  if (!profile) return null;

  const initials = getInitials(profile.full_name);

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="h-24 bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900" />
      <div className="px-5 pb-5 sm:px-6 sm:pb-6">
        <div className="-mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end min-w-0">
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-4 border-white bg-gradient-to-br from-blue-600 to-indigo-600 shadow-sm flex items-center justify-center">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-2xl font-bold text-white">
                  {initials}
                </span>
              )}
            </div>

            <div className="min-w-0 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900">
                  {profile.full_name}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 border border-blue-100">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {profile.role_label || profile.role}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                {profile.job_title ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                    {profile.job_title}
                  </span>
                ) : null}
                {profile.organization_name ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {profile.organization_name}
                  </span>
                ) : null}
                {profile.location ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {profile.location}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  {profile.email}
                </span>
              </div>
            </div>
          </div>

          {showEditButton ? (
            <Link
              to="/profile/edit"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit Profile
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
