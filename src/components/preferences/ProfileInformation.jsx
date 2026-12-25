import { Calendar, Globe, Hash, Mail, MapPin, Phone, User, Users } from 'lucide-react';
import { formatDateWithPrefs } from '../../utils/preferencesHelpers.js';

export default function ProfileInformation({ profile, preferences }) {
  if (!profile) return null;

  const fields = [
    { label: 'Full Name', value: profile.full_name, icon: User },
    { label: 'Email Address', value: profile.email, icon: Mail },
    { label: 'Phone Number', value: profile.phone || 'Not provided', icon: Phone },
    { label: 'Employee ID', value: profile.employee_id || '—', icon: Hash },
    { label: 'Department', value: profile.department || '—', icon: Users },
    { label: 'Location', value: profile.location || 'Not provided', icon: MapPin },
    { label: 'Timezone', value: profile.timezone || preferences?.timezone || 'UTC', icon: Globe },
    {
      label: 'Joined Date',
      value: profile.joined_at
        ? formatDateWithPrefs(profile.joined_at, {
            date_format: preferences?.date_format,
            timezone: preferences?.timezone,
          })
        : '—',
      icon: Calendar,
    },
  ];

  return (
    <div className="space-y-5">
      {profile.bio ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">About</p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{profile.bio}</p>
        </div>
      ) : null}

      <dl className="grid gap-4 sm:grid-cols-2">
        {fields.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5"
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-xs font-medium text-slate-500">{item.label}</dt>
                <dd className="mt-0.5 truncate text-sm font-medium text-slate-900">
                  {item.value}
                </dd>
              </div>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
