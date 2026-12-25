import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { MYSQL_SETTINGS_ROWS, SETUP_STEPS } from '../utils/projectData.js';

export default function SetupCommands() {
  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = async (id, command) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <section
      id="setup"
      aria-labelledby="setup-heading"
      className="scroll-mt-24 border-t border-slate-200 pt-12"
    >
      <div className="max-w-2xl">
        <h2
          id="setup-heading"
          className="text-2xl font-semibold tracking-tight text-slate-900"
        >
          MySQL &amp; Local Run Guide
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Environment-based database configuration for <code className="font-mono text-[13px] text-slate-900">teamflow_db</code> and commands to launch both servers locally.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {SETUP_STEPS.map((step) => {
            const isCopied = copiedId === step.id;
            return (
              <div key={step.id} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{step.note}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(step.id, step.command)}
                    aria-label={`Copy command for ${step.title}`}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-slate-800 border border-slate-200">
                  {step.command}
                </pre>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
            <h3 className="text-xs font-semibold text-slate-700">
              Django MySQL configuration (backend/config/settings.py)
            </h3>
          </div>
          <dl className="divide-y divide-slate-200">
            {MYSQL_SETTINGS_ROWS.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-4 px-5 py-3 text-xs"
              >
                <dt className="font-mono font-medium text-slate-500">{row.key}</dt>
                <dd className="font-mono text-right text-slate-900">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
