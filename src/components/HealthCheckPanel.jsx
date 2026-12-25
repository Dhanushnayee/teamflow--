import { useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, RefreshCw } from 'lucide-react';
import {
  formatCheckTime,
  formatJsonOutput,
  formatLatency,
} from '../utils/healthFormatter.js';

export default function HealthCheckPanel({ health }) {
  const [copied, setCopied] = useState(false);

  const isLoading = health.state === 'loading' || health.state === 'idle';
  const isError = health.state === 'error';
  const formattedJson = formatJsonOutput(
    health.raw ||
      (isError
        ? { status: 'error', message: health.errorMessage }
        : null)
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="api-check"
      aria-labelledby="api-check-heading"
      className="scroll-mt-24 border-t border-slate-200 pt-8"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="api-check-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900"
          >
            Live API Health Check
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Verified directly from React using Axios against{' '}
            <code className="font-mono text-[13px] text-slate-900">GET /api/health/</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={health.runCheck}
          disabled={isLoading}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 whitespace-nowrap shrink-0 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Re-check API</span>
        </button>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Endpoint status</p>
            <div className="mt-2 flex items-center gap-2">
              {isLoading ? (
                <span className="text-sm font-medium text-slate-600">Checking endpoint...</span>
              ) : isError ? (
                <>
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span className="text-sm font-semibold text-red-700">
                    Error{health.statusCode ? ` · HTTP ${health.statusCode}` : ''}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span className="text-sm font-semibold text-emerald-700 tabular-nums">
                    Healthy · HTTP {health.statusCode}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Response time</p>
            <p className="mt-2 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {isLoading ? 'Measuring...' : formatLatency(health.latencyMs)}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Last verified</p>
            <p className="mt-2 font-mono text-sm font-medium text-slate-900 tabular-nums">
              {formatCheckTime(health.checkedAt)}
            </p>
          </div>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <span>Response body</span>
              <span aria-hidden="true" className="mx-2">·</span>
              <span className="font-mono text-slate-800">application/json</span>
            </div>

            <button
              type="button"
              onClick={handleCopyJson}
              disabled={isLoading || (!health.raw && !isError)}
              aria-label="Copy JSON health-check response"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy JSON</span>
                </>
              )}
            </button>
          </div>

          {isLoading ? (
            <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-4">
              <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-72 max-w-full animate-pulse rounded bg-slate-100" />
            </div>
          ) : (
            <pre
              data-testid="health-json-output"
              className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white p-4 font-mono text-[13px] leading-relaxed text-slate-800"
            >
              {formattedJson}
            </pre>
          )}

          {isError && health.errorMessage ? (
            <p className="mt-3 text-xs text-red-700">
              Connection detail: {health.errorMessage}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
