import { ChevronRight } from 'lucide-react';
import { getNavIcon } from '../components/sidebar/navIcons.js';

export default function PlaceholderPage({ route }) {
  const Icon = getNavIcon(route.icon);

  return (
    <section
      aria-labelledby="page-heading"
      className="flex min-h-[calc(100vh-11rem)] flex-col justify-between"
    >
      <div>
        <nav
          aria-label="Page breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500"
        >
          <span>{route.groupLabel}</span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className="text-slate-700">{route.label}</span>
        </nav>

        <div className="mt-5 rounded-xl border border-slate-200 bg-white p-8 sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-indigo-600">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1
              id="page-heading"
              className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
            >
              {route.label}
            </h1>
            <span className="text-xs font-semibold text-indigo-600">
              Coming soon
            </span>
          </div>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">
            {route.description}
          </p>

          <dl className="mt-8 grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 text-xs sm:grid-cols-3">
            <div>
              <dt className="font-medium text-slate-500">Section</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {route.groupLabel}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Route</dt>
              <dd className="mt-1 font-mono text-slate-900">{route.path}</dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Status</dt>
              <dd className="mt-1 font-medium text-slate-900">
                Coming soon · Scheduled for later phase
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <footer className="mt-10 border-t border-slate-200 pt-5 text-xs text-slate-500">
        <span>TeamFlow</span>
        <span aria-hidden="true" className="mx-2">·</span>
        <span>Phase 2 navigation shell</span>
      </footer>
    </section>
  );
}
