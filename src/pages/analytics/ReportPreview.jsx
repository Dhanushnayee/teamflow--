import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { downloadReportFile, getReportDetail } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import { formatFileBytes, humanizeKey } from '../../utils/analyticsHelpers.js';

export default function ReportPreview() {
  const { reportId } = useParams();
  const { showToast } = useOrganization();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getReportDetail(reportId, 1, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setReport(res);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err?.response?.data?.message || 'Report not found.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reportId]);

  const handleDownload = async () => {
    if (!report) return;
    try {
      await downloadReportFile(
        report.id,
        `${report.report_type}_${report.id}.${report.export_format}`,
        1
      );
      showToast('Download started.');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Download failed.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 pb-8">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-80 animate-pulse rounded-xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="space-y-4 pb-8">
        <Link to="/reports" className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Reports
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          {error || 'Report could not be loaded.'}
        </div>
      </div>
    );
  }

  const columns = report.preview?.columns || [];
  const rows = report.preview?.rows || [];

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/reports" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Reports
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {report.title}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {humanizeKey(report.report_type)} · {report.export_format.toUpperCase()} · {report.row_count} rows · {formatFileBytes(report.file_size)}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download {report.export_format.toUpperCase()}
        </button>
      </header>

      <AnalyticsSubNav />

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 text-xs text-slate-500">
          Showing {rows.length} of {report.preview?.total_rows ?? rows.length} record(s).
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className="px-4 py-3 whitespace-nowrap">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  {columns.map((c) => (
                    <td key={c.key} className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                      {row[c.key] === null || row[c.key] === undefined || row[c.key] === ''
                        ? '—'
                        : String(row[c.key])}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)} className="px-4 py-10 text-center text-slate-500">
                    This report contains no matching rows.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
