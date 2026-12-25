export default function AIDocumentSummary({ result }) {
  if (!result) return null;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <h2 className="text-sm font-semibold text-slate-900">{result.filename || 'Document Analysis'}</h2>
        <span className="text-[11px] text-slate-400">{result.model || 'Gemini'}</span>
      </div>
      {result.truncated && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
          Document exceeded processing limit; analysis covers the first 12,000 characters.
        </p>
      )}
      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
        {result.summary || result.answer}
      </p>
    </article>
  );
}
