import { Link } from 'react-router-dom';
import { CheckCircle2, Circle } from 'lucide-react';
import { getCompletionLabel } from '../../utils/preferencesHelpers.js';

export default function ProfileCompletion({ profile }) {
  if (!profile) return null;

  const pct = Math.max(0, Math.min(100, Number(profile.completion_percentage) || 0));
  const checklist = [
    { label: 'Full name', done: Boolean(profile.full_name) },
    { label: 'Email address', done: Boolean(profile.email) },
    { label: 'Phone number', done: Boolean(profile.phone) },
    { label: 'Job title', done: Boolean(profile.job_title) },
    { label: 'Department', done: Boolean(profile.department) },
    { label: 'Bio', done: Boolean(profile.bio) },
    { label: 'Location', done: Boolean(profile.location) },
    { label: 'Profile photo', done: Boolean(profile.avatar_url) },
  ];

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-slate-900">{getCompletionLabel(pct)}</span>
          <span className="font-semibold tabular-nums text-slate-900">{pct}%</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {checklist.map((item) => (
          <li key={item.label} className="flex items-center gap-2 text-xs text-slate-600">
            {item.done ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
            )}
            <span className={item.done ? 'text-slate-700' : 'text-slate-500'}>{item.label}</span>
          </li>
        ))}
      </ul>

      {pct < 100 ? (
        <Link
          to="/profile/edit"
          className="inline-flex text-xs font-medium text-blue-600 hover:text-blue-700"
        >
          Complete your profile →
        </Link>
      ) : null}
    </div>
  );
}
