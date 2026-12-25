import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, ArrowRight } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listAllMinutes } from '../../services/meetingService.js';

export default function MinutesDirectoryPage() {
  const { activeOrgId } = useOrganization();
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    listAllMinutes({ organization: activeOrgId, status: statusFilter || undefined }, controller.signal)
      .then((res) => setRows(res?.results || []))
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [activeOrgId, statusFilter]);

  return (
    <div className="mx-auto max-w-[1280px] space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Meeting Minutes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Browse drafts and published structured minutes across every organization meeting.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter minutes by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
          </select>
          <Link
            to="/meetings"
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            Open Meetings
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-slate-200/60" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <FileText className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-700">No meeting minutes found</p>
          <p className="mt-1 text-xs text-slate-500">
            Open any scheduled meeting to record structured draft or published minutes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map((entry) => (
            <Link
              key={entry.id}
              to={`/meetings/${entry.meeting}/minutes`}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-300"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      entry.status === 'PUBLISHED'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {entry.status}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {String(entry.updated_at || '').slice(0, 10)}
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                  {entry.meeting_title || `Meeting #${entry.meeting}`}
                </h2>
                <p className="line-clamp-3 text-xs text-slate-600">
                  {entry.summary || 'No summary added yet.'}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                <span>By {entry.created_by_name || 'Member'}</span>
                <span className="inline-flex items-center gap-1 font-medium text-blue-600">
                  Open Minutes
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
