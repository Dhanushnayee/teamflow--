function SectionList({ title, items = [] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-1">
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-700">
        {items.map((item, idx) => (
          <li key={idx}>{typeof item === 'string' ? item : item.title}</li>
        ))}
      </ul>
    </div>
  );
}

export default function AIMeetingSummary({ data }) {
  if (!data) return null;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="text-sm font-semibold text-slate-900">
          AI Draft Summary {data.meeting_title ? `— ${data.meeting_title}` : ''}
        </h2>
        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700">
          Draft — Review Before Publishing
        </span>
      </div>

      {data.summary && (
        <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800">{data.summary}</p>
      )}
      {data.agenda && (
        <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800">{data.agenda}</p>
      )}

      <SectionList title="Discussion Points" items={data.discussion_points} />
      <SectionList title="Draft Decisions" items={data.decisions} />
      <SectionList title="Draft Action Items" items={data.action_items} />
      <SectionList title="Risks & Blockers" items={data.risks_and_blockers} />
      <SectionList title="Next Steps" items={data.next_steps} />
    </article>
  );
}
