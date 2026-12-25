import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadReportFile, generateReport } from '../../services/analyticsService.js';

export default function ExportButton({
  reportType,
  organizationId,
  filters = {},
  actorId = 1,
  title = '',
  onSuccess,
  onError,
}) {
  const [busyFormat, setBusyFormat] = useState(null);

  const handleExport = async (exportFormat) => {
    if (!organizationId || busyFormat) return;
    setBusyFormat(exportFormat);
    try {
      const report = await generateReport(
        {
          organization: organizationId,
          report_type: reportType,
          export_format: exportFormat,
          title: title || undefined,
          filters,
        },
        actorId
      );
      await downloadReportFile(
        report.id,
        `${reportType}_${report.id}.${exportFormat}`,
        actorId
      );
      onSuccess?.(`Exported ${exportFormat.toUpperCase()} report.`);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        'Unable to export report.';
      onError?.(msg);
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {['csv', 'xlsx', 'pdf'].map((fmt) => (
        <button
          key={fmt}
          type="button"
          disabled={Boolean(busyFormat)}
          onClick={() => handleExport(fmt)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          {busyFormat === fmt ? `Exporting...` : fmt.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
