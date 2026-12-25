import TopHeader from '../components/TopHeader.jsx';
import { PHASE_METADATA } from '../utils/projectData.js';

export default function FoundationLayout({ children, onRunCheck, isChecking }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopHeader onRunCheck={onRunCheck} isChecking={isChecking} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-9 lg:px-8">
        {children}
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>
            TeamFlow
            <span aria-hidden="true" className="mx-2">·</span>
            Phase 1 Foundation (No sidebar or login pages yet)
          </span>
          <span>
            Next instruction: <strong className="font-medium text-slate-700">{PHASE_METADATA.nextCommand}</strong>
          </span>
        </div>
      </footer>
    </div>
  );
}
