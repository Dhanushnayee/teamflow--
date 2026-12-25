import { useState } from 'react';
import { FileBarChart } from 'lucide-react';
import { REPORT_TYPE_OPTIONS } from '../../utils/analyticsHelpers.js';

export default function ReportGenerator({
  teams = [],
  projects = [],
  employees = [],
  submitting = false,
  onGenerate,
}) {
  const [reportType, setReportType] = useState('project_performance');
  const [exportFormat, setExportFormat] = useState('csv');
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [team, setTeam] = useState('all');
  const [project, setProject] = useState('all');
  const [employee, setEmployee] = useState('all');

  const inputCls =
    'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15';

  const handleSubmit = (e) => {
    e.preventDefault();
    onGenerate?.({
      report_type: reportType,
      export_format: exportFormat,
      title: title.trim() || undefined,
      filters: {
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        team: team !== 'all' ? Number(team) : undefined,
        project: project !== 'all' ? Number(project) : undefined,
        employee: employee !== 'all' ? Number(employee) : undefined,
      },
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
    >
      <div className="flex items-center gap-2">
        <FileBarChart className="h-4 w-4 text-blue-600" aria-hidden="true" />
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Generate New Report
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Report Type
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className={inputCls}
          >
            {REPORT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Export Format
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value)}
            className={inputCls}
          >
            <option value="csv">CSV (.csv)</option>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="pdf">PDF (.pdf)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Custom Title (optional)
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Q4 Delivery Snapshot"
            className={inputCls}
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Date From
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={inputCls}
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Date To
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={inputCls}
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Team Filter
          <select value={team} onChange={(e) => setTeam(e.target.value)} className={inputCls}>
            <option value="all">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Project Filter
          <select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            className={inputCls}
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_key ? `${p.project_key} — ${p.name}` : p.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          Employee Filter
          <select
            value={employee}
            onChange={(e) => setEmployee(e.target.value)}
            className={inputCls}
          >
            <option value="all">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.full_name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="text-[11px] text-slate-500">
        {REPORT_TYPE_OPTIONS.find((r) => r.value === reportType)?.description}
      </p>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          <FileBarChart className="h-3.5 w-3.5" aria-hidden="true" />
          {submitting ? 'Generating...' : 'Generate & Preview'}
        </button>
      </div>
    </form>
  );
}
