import { CheckCircle2, Layers3, Lock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: 'Role-based workspace access',
    description: 'Fine-grained permissions across organizations, teams, projects, and tasks.',
  },
  {
    icon: Lock,
    title: 'Encrypted sessions & token rotation',
    description: 'Short-lived in-memory access tokens paired with HttpOnly refresh cookies.',
  },
  {
    icon: CheckCircle2,
    title: 'Unified collaboration suite',
    description: 'Tasks, Kanban, chat, meetings, files, AI insights, and integrations in one place.',
  },
];

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="hidden lg:flex flex-col justify-between bg-[#0F172A] px-12 py-12 text-slate-200">
        <div>
          <Link to="/" className="inline-flex items-center gap-3 text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Layers3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-display text-xl font-bold tracking-tight">TeamFlow</span>
          </Link>

          <h2 className="mt-12 max-w-md font-display text-3xl font-bold leading-tight tracking-tight text-white">
            Plan, collaborate, and deliver with confidence.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
            Secure enterprise collaboration bringing projects, Kanban boards, real-time messaging,
            meetings, documents, and external integrations together.
          </p>

          <div className="mt-10 space-y-5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-blue-400">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-slate-500">
          TeamFlow Collaboration Platform • Protected Workspace
        </p>
      </aside>

      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Layers3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              TeamFlow
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                {title}
              </h1>
              {subtitle ? (
                <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
              ) : null}
            </div>

            {children}
          </div>

          {footer ? <div className="mt-6 text-center text-sm text-slate-500">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}
