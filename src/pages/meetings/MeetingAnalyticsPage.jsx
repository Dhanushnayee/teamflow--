import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import { getMeetingAnalytics } from '../../services/meetingService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import MeetingAnalyticsCharts from '../../components/meetings/MeetingAnalyticsCharts.jsx';

function KpiCard({ label, value, sublabel }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
      {sublabel && <p className="mt-0.5 text-[11px] text-slate-400">{sublabel}</p>}
    </div>
  );
}

export default function MeetingAnalyticsPage() {
  const { activeOrgId } = useOrganization();
  const [analytics, setAnalytics] = useState(null);
  const [teams, setTeams] = useState([]);
  const [projects, setProjects] = useState([]);
  const [team, setTeam] = useState('all');
  const [project, setProject] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    Promise.all([
      listTeams({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
      listProjects({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
    ]).then(([tRes, pRes]) => {
      setTeams(tRes?.results || []);
      setProjects(pRes?.results || []);
    });
  }, [activeOrgId]);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getMeetingAnalytics(
      {
        organization: activeOrgId,
        team: team !== 'all' ? team : undefined,
        project: project !== 'all' ? project : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      },
      controller.signal
    )
      .then((res) => setAnalytics(res))
      .catch((err) => {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load meeting analytics.'));
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [activeOrgId, team, project, dateFrom, dateTo]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Meeting Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live metrics computed directly from scheduled meetings, attendance, decisions, and action items.
          </p>
        </div>
        <Link
          to="/meetings"
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Open Meetings
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <select
          aria-label="Filter by team"
          value={team}
          onChange={(e) => setTeam(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="all">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={String(t.id)}>{t.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by project"
          value={project}
          onChange={(e) => setProject(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>{p.name}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Start date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
        />
        <input
          type="date"
          aria-label="End date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading || !analytics ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200/60" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total Meetings"
              value={analytics.total_meetings}
              sublabel={`${analytics.cancelled_meetings} cancelled`}
            />
            <KpiCard
              label="Avg Duration"
              value={`${analytics.average_duration_minutes}m`}
              sublabel="Scheduled duration per session"
            />
            <KpiCard
              label="Attendance Rate"
              value={`${analytics.attendance_rate}%`}
              sublabel="Participants marked Attended"
            />
            <KpiCard
              label="Decisions Recorded"
              value={analytics.decisions_made}
              sublabel={`${analytics.decisions_approved} approved`}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <KpiCard
              label="Action Items Created"
              value={analytics.action_items_created}
            />
            <KpiCard
              label="Action Items Completed"
              value={analytics.action_items_completed}
            />
            <KpiCard
              label="Overdue Action Items"
              value={analytics.overdue_action_items}
            />
          </div>

          <MeetingAnalyticsCharts analytics={analytics} />
        </>
      )}
    </div>
  );
}
