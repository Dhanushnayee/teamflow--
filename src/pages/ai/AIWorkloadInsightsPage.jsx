import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Info } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listTeams } from '../../services/teamService.js';
import { getAiTeamInsights } from '../../services/aiService.js';
import { formatAiErrorMessage } from '../../utils/aiHelpers.js';
import AIAssistantLayout from '../../components/ai/AIAssistantLayout.jsx';

export default function AIWorkloadInsightsPage() {
  const { activeOrgId } = useOrganization();
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState('');
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    listTeams({ organization: activeOrgId, page_size: 50 })
      .then((res) => {
        const rows = res?.results || [];
        setTeams(rows);
        if (rows.length) setSelectedTeam(String(rows[0].id));
      })
      .catch(() => {});
  }, [activeOrgId]);

  useEffect(() => {
    if (!selectedTeam) return;
    const controller = new AbortController();
    setError('');
    getAiTeamInsights(selectedTeam, controller.signal)
      .then(setInsights)
      .catch((err) => {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(formatAiErrorMessage(err));
        }
      });
    return () => controller.abort();
  }, [selectedTeam]);

  const metrics = insights?.verified_metrics || {};
  const dist = insights?.distribution || [];

  return (
    <AIAssistantLayout
      title="Workload Insights"
      subtitle="Transparent open-assignment distribution across teams with clear data limitations."
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <select
          aria-label="Select team"
          value={selectedTeam}
          onChange={(e) => setSelectedTeam(e.target.value)}
          className="min-w-[240px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
        >
          {teams.length === 0 && <option value="">No teams available</option>}
          {teams.map((t) => (
            <option key={t.id} value={String(t.id)}>{t.name}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {insights && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Total Tasks</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{metrics.total_tasks ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Open Assignments</p>
              <p className="mt-1 text-2xl font-semibold text-blue-600 tabular-nums">{metrics.open_tasks ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Overdue Tasks</p>
              <p className="mt-1 text-2xl font-semibold text-rose-600 tabular-nums">{metrics.overdue_tasks ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Completed</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">{metrics.completed_tasks ?? 0}</p>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Open Task Distribution ({insights.team_name})
            </h2>
            {dist.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">No open tasks recorded for this team.</p>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dist} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="open_tasks" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <p>{insights.data_limitations}</p>
          </div>
        </>
      )}
    </AIAssistantLayout>
  );
}
