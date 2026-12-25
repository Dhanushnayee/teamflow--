import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MEETING_TYPE_LABELS } from '../../utils/meetingHelpers.js';

const CHART_COLORS = ['#2563eb', '#0d9488', '#6366f1', '#d97706', '#e11d48', '#475569'];

function ChartCard({ title, empty, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h2>
      {empty ? (
        <div className="flex h-56 items-center justify-center text-xs text-slate-400">
          No meeting records for the selected filters.
        </div>
      ) : (
        <div className="h-56 w-full">{children}</div>
      )}
    </section>
  );
}

export default function MeetingAnalyticsCharts({ analytics }) {
  const byType = (analytics?.meetings_by_type || []).map((row) => ({
    ...row,
    label: MEETING_TYPE_LABELS[row.name] || row.name,
  }));
  const byTeam = analytics?.meetings_by_team || [];
  const byProject = analytics?.meetings_by_project || [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <ChartCard title="Meetings by Type" empty={!byType.length}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={byType}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              outerRadius={72}
              innerRadius={40}
              paddingAngle={2}
            >
              {byType.map((entry, idx) => (
                <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Meetings by Team" empty={!byTeam.length}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={byTeam} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="value" fill="#2563eb" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Meetings by Project" empty={!byProject.length}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={byProject} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="value" fill="#0d9488" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
