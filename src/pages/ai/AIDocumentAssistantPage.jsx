import { useEffect, useState } from 'react';
import { FileText, HelpCircle, Sparkles } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listFiles } from '../../services/fileService.js';
import { askFileWithAi, summarizeFileWithAi } from '../../services/aiService.js';
import { formatAiErrorMessage, isSupportedDocumentExtension } from '../../utils/aiHelpers.js';
import AIAssistantLayout from '../../components/ai/AIAssistantLayout.jsx';
import AIDocumentSummary from '../../components/ai/AIDocumentSummary.jsx';
import AIResponseLoader from '../../components/ai/AIResponseLoader.jsx';

export default function AIDocumentAssistantPage() {
  const { activeOrgId } = useOrganization();
  const [files, setFiles] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    listFiles({ organization: activeOrgId, page_size: 50 })
      .then((res) => {
        const rows = res?.results || [];
        setFiles(rows);
        if (rows.length) setSelectedId(String(rows[0].id));
      })
      .catch(() => {});
  }, [activeOrgId]);

  const activeFile = files.find((f) => String(f.id) === String(selectedId));
  const supported = activeFile
    ? isSupportedDocumentExtension(activeFile.original_filename || activeFile.name)
    : true;

  async function handleSummarize() {
    if (!selectedId) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await summarizeFileWithAi(selectedId);
      setResult(res);
    } catch (err) {
      setError(formatAiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleAsk(e) {
    e.preventDefault();
    if (!selectedId || !question.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await askFileWithAi(selectedId, question.trim());
      setResult(res);
    } catch (err) {
      setError(formatAiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AIAssistantLayout
      title="AI Document Assistant"
      subtitle="Summarize or ask questions strictly from authorized Phase 15 documents. Contents are treated as untrusted data."
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <label htmlFor="ai-file-select" className="mb-1 block text-xs font-semibold text-slate-800">
            Authorized Document
          </label>
          <select
            id="ai-file-select"
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setResult(null);
              setError('');
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
          >
            {files.length === 0 && <option value="">No accessible files</option>}
            {files.map((f) => (
              <option key={f.id} value={String(f.id)}>
                {f.name} ({f.extension || 'file'})
              </option>
            ))}
          </select>
        </div>

        {!supported && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Automated text extraction currently supports <strong>.txt, .md, .csv, .json</strong>.
              Selecting another format will return a clear server notice.
            </span>
          </div>
        )}

        <form onSubmit={handleAsk} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a specific question about this document..."
            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <button
            type="submit"
            disabled={loading || !selectedId || !question.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Ask Document
          </button>
          <button
            type="button"
            disabled={loading || !selectedId}
            onClick={handleSummarize}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Summarize
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading && <AIResponseLoader label="Processing authorized document safely..." />}
      <AIDocumentSummary result={result} />
    </AIAssistantLayout>
  );
}
