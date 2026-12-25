import { memo } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-slate-900">{entry.name}</p>
      <p className="mt-0.5 text-slate-600 tabular-nums">
        {entry.value} {entry.value === 1 ? 'project' : 'projects'}
      </p>
    </div>
  );
}

function ProjectProgressChart({ data, totalProjects }) {
  const hasData = totalProjects > 0;

  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Project Progress
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Distribution across delivery stages
          </p>
        </div>
        <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
          {totalProjects} total
        </span>
      </div>

      {hasData ? (
        <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
          <div className="relative h-[220px] min-w-0 sm:col-span-7">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.filter((d) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="62%"
                  outerRadius="86%"
                  paddingAngle={2}
                  strokeWidth={0}
                  animationDuration={350}
                >
                  {data
                    .filter((d) => d.value > 0)
                    .map((entry) => (
                      <Cell key={entry.key} fill={entry.fill} />
                    ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                {totalProjects}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {totalProjects === 1 ? 'Project' : 'Projects'}
              </span>
            </div>
          </div>

          <ul className="space-y-3 sm:col-span-5">
            {data.map((entry) => {
              const pct =
                totalProjects > 0
                  ? Math.round((entry.value / totalProjects) * 100)
                  : 0;
              return (
                <li
                  key={entry.key}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: entry.fill }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-slate-700">{entry.name}</span>
                  </div>
                  <div className="shrink-0 font-mono text-slate-900 tabular-nums">
                    <span className="font-semibold">{entry.value}</span>
                    <span className="ml-1.5 text-slate-400">{pct}%</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="mt-4 flex h-[220px] items-center justify-center text-xs text-slate-500">
          No projects match the current filter selection.
        </div>
      )}
    </article>
  );
}

export default memo(ProjectProgressChart);
