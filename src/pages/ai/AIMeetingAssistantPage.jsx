import { useEffect, useState } from 'react';
import { ListChecks, Sparkles } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listMeetings } from '../../services/calendarService.js';
import { generateAgendaWithAi, summarizeMeetingWithAi } from '../../services/aiService.js';
import { formatAiErrorMessage } from '../../utils/aiHelpers.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import AIAssistantLayout from '../../components/ai/AIAssistantLayout.jsx';
import AIMeetingSummary from '../../components/ai/AIMeetingSummary.jsx';
import AIResponseLoader from '../../components/ai/AIResponseLoader.jsx';

export default function AIMeetingAssistantPage() {
  const { activeOrgId } = useOrganization();
  const [meetings, setMeetings] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [topics, setTopics] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    listMeetings({ organization: activeOrgId }, DEMO_ACTOR_ID)
      .then((res) => {
        const rows = res?.results || [];
        setMeetings(rows);
        if (rows.length) setSelectedId(String(rows[0].id));
      })
      .catch(() => {});
  }, [activeOrgId]);

  async function handleSummarize() {
    if (!selectedId) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await summarizeMeetingWithAi(selectedId);
      setResult(data);
    } catch (err) {
      setError(formatAiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleAgenda() {
    if (!selectedId) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await generateAgendaWithAi(selectedId, topics);
      setResult(data);
    } catch (err) {
      setError(formatAiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AIAssistantLayout
      title="AI Meeting Assistant"
      subtitle="Summarize meeting minutes, extract draft decisions/action items, and draft agendas for Phase 16 meetings."
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label htmlFor="ai-meeting-select" className="mb-1 block text-xs font-semibold text-slate-800">
              Select Meeting
            </label>
            <select
              id="ai-meeting-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {meetings.length === 0 && <option value="">No meetings found</option>}
              {meetings.map((m) => (
                <option key={m.id} value={String(m.id)}>{m.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ai-agenda-topics" className="mb-1 block text-xs font-semibold text-slate-800">
              Focus Topics (for Agenda Generation)
            </label>
            <input
              id="ai-agenda-topics"
              type="text"
              value={topics}
              onChange={(e) => setTopics(e.target.value)}
              placeholder="e.g., Q4 milestones, blockers, release readiness"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading || !selectedId}
            onClick={handleSummarize}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Summarize Minutes & Extract Drafts
          </button>
          <button
            type="button"
            disabled={loading || !selectedId}
            onClick={handleAgenda}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
            Generate Draft Agenda
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading && <AIResponseLoader label="Preparing draft meeting intelligence..." />}
      <AIMeetingSummary data={result} />
    </AIAssistantLayout>
  );
}
