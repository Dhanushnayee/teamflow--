import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listProjects } from '../../services/projectService.js';
import { analyzeProjectWithAi, getAiProjectInsights } from '../../services/aiService.js';
import { formatAiErrorMessage } from '../../utils/aiHelpers.js';
import AIAssistantLayout from '../../components/ai/AIAssistantLayout.jsx';
import AIProjectInsightCard from '../../components/ai/AIProjectInsightCard.jsx';
import AIResponseLoader from '../../components/ai/AIResponseLoader.jsx';

export default function AIProjectInsightsPage() {
  const { activeOrgId } = useOrganization();
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [insights, setInsights] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    listProjects({ organization: activeOrgId, page_size: 50 })
      .then((res) => {
        const rows = res?.results || [];
        setProjects(rows);
        if (rows.length) setSelectedId(String(rows[0].id));
      })
      .catch(() => {});
  }, [activeOrgId]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    setError('');
    getAiProjectInsights(selectedId, controller.signal)
      .then(setInsights)
      .catch((err) => {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(formatAiErrorMessage(err));
        }
      });
    return () => controller.abort();
  }, [selectedId]);

  async function handleAnalyze() {
    if (!selectedId) return;
    setAnalyzing(true);
    setError('');
    try {
      const res = await analyzeProjectWithAi(selectedId);
      setInsights(res);
    } catch (err) {
      setError(formatAiErrorMessage(err));
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <AIAssistantLayout
      title="AI Project Insights"
      subtitle="Verified project metrics paired with clearly labeled AI interpretations and deadline risk suggestions."
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <select
          aria-label="Select project"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="min-w-[240px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
        >
          {projects.length === 0 && <option value="">No projects available</option>}
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>{p.name}</option>
          ))}
        </select>

        <button
          type="button"
          disabled={analyzing || !selectedId}
          onClick={handleAnalyze}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {analyzing ? 'Analyzing...' : 'Generate AI Analysis'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {analyzing && <AIResponseLoader label="Generating AI interpretation from verified project metrics..." />}
      <AIProjectInsightCard insights={insights} />
    </AIAssistantLayout>
  );
}
