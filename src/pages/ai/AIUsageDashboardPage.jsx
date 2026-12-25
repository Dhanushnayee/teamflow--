import { useEffect, useState } from 'react';
import { getAiUsage } from '../../services/aiService.js';
import {
  AI_FEATURE_LABELS,
  formatAiErrorMessage,
  formatEstimatedCost,
  formatTokenCount,
} from '../../utils/aiHelpers.js';
import AIAssistantLayout from '../../components/ai/AIAssistantLayout.jsx';
import AIUsageChart from '../../components/ai/AIUsageChart.jsx';

export default function AIUsageDashboardPage() {
  const [usage, setUsage] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getAiUsage(controller.signal)
      .then(setUsage)
      .catch((err) => {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(formatAiErrorMessage(err));
        }
      });
    return () => controller.abort();
  }, []);

  return (
    <AIAssistantLayout
      title="AI Usage Dashboard"
      subtitle="Monitor server-side Gemini model usage, hourly rate limits, token counts, and estimated costs."
    >
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {!usage ? (
        <div className="h-56 animate-pulse rounded-xl bg-slate-200/60" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Total Requests</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {usage.total_requests}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">Model: {usage.model}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Your Hourly Quota</p>
              <p className="mt-1 text-2xl font-semibold text-blue-600 tabular-nums">
                {usage.user_requests_last_hour} / {usage.max_requests_per_user}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">Per-user hourly limit</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Total Tokens</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {formatTokenCount((usage.input_tokens || 0) + (usage.output_tokens || 0))}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                In: {formatTokenCount(usage.input_tokens)} · Out: {formatTokenCount(usage.output_tokens)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Estimated Cost</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                {formatEstimatedCost(usage.estimated_cost)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">Estimate based on logged tokens</p>
            </div>
          </div>

          <AIUsageChart byFeature={usage.by_feature || []} />

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Feature</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tokens</th>
                  <th className="px-4 py-3">Cost</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(usage.recent || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No AI audit logs yet.
                    </td>
                  </tr>
                ) : (
                  usage.recent.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {AI_FEATURE_LABELS[row.feature] || row.feature}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            row.request_status === 'success'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {row.request_status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-600">
                        {formatTokenCount((row.input_tokens || 0) + (row.output_tokens || 0))}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-600">
                        {formatEstimatedCost(row.estimated_cost)}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-400 whitespace-nowrap">
                        {String(row.created_at || '').slice(0, 16).replace('T', ' ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AIAssistantLayout>
  );
}
