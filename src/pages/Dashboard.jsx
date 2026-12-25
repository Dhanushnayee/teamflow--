import { useCallback, useMemo, useState } from 'react';
import WelcomeSection from '../components/dashboard/WelcomeSection.jsx';
import DashboardFilters from '../components/dashboard/DashboardFilters.jsx';
import StatsCard from '../components/dashboard/StatsCard.jsx';
import ProjectProgressChart from '../components/dashboard/ProjectProgressChart.jsx';
import TaskStatusChart from '../components/dashboard/TaskStatusChart.jsx';
import ProductivityChart from '../components/dashboard/ProductivityChart.jsx';
import TeamPerformanceChart from '../components/dashboard/TeamPerformanceChart.jsx';
import RecentActivities from '../components/dashboard/RecentActivities.jsx';
import UpcomingDeadlines from '../components/dashboard/UpcomingDeadlines.jsx';
import MyTasksWidget from '../components/dashboard/MyTasksWidget.jsx';
import {
  DASHBOARD_ACTIVITIES,
  DASHBOARD_MEMBERS,
  DASHBOARD_PROJECTS,
  DASHBOARD_TASKS,
  DATE_RANGE_OPTIONS,
  PRODUCTIVITY_SERIES_BY_RANGE,
  RANGE_DELTAS,
} from '../data/dashboardData.js';
import { buildDashboardViewModel } from '../utils/dashboardMetrics.js';

const INITIAL_FILTERS = {
  dateRange: '30d',
  projectId: 'all',
  status: 'all',
};

const DASHBOARD_DATASET = {
  members: DASHBOARD_MEMBERS,
  projects: DASHBOARD_PROJECTS,
  tasks: DASHBOARD_TASKS,
  activities: DASHBOARD_ACTIVITIES,
  productivityByRange: PRODUCTIVITY_SERIES_BY_RANGE,
  rangeDeltas: RANGE_DELTAS,
};

export default function Dashboard() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);

  const handleChangeFilter = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const viewModel = useMemo(
    () => buildDashboardViewModel(DASHBOARD_DATASET, filters),
    [filters]
  );

  const dateRangeLabel = useMemo(
    () =>
      DATE_RANGE_OPTIONS.find((option) => option.id === filters.dateRange)?.label ||
      'Last 30 days',
    [filters.dateRange]
  );

  return (
    <div className="space-y-6 pb-8">
      <WelcomeSection />

      <DashboardFilters
        filters={filters}
        projects={DASHBOARD_PROJECTS}
        onChangeFilter={handleChangeFilter}
        onResetFilters={handleResetFilters}
      />

      <section
        aria-label="Workspace statistics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {viewModel.kpiCards.map((card) => (
          <StatsCard key={card.id} card={card} />
        ))}
      </section>

      <section
        aria-label="Project and task charts"
        className="grid grid-cols-1 gap-5 lg:grid-cols-2"
      >
        <ProjectProgressChart
          data={viewModel.projectProgress}
          totalProjects={viewModel.totalVisibleProjects}
        />
        <TaskStatusChart data={viewModel.taskStatusSeries} />
      </section>

      <section
        aria-label="Productivity and team performance charts"
        className="grid grid-cols-1 gap-5 lg:grid-cols-2"
      >
        <ProductivityChart
          data={viewModel.productivitySeries}
          dateRangeLabel={dateRangeLabel}
        />
        <TeamPerformanceChart data={viewModel.teamPerformanceSeries} />
      </section>

      <section
        aria-label="Deadlines and personal tasks"
        className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start"
      >
        <div className="xl:col-span-8 min-w-0">
          <UpcomingDeadlines deadlines={viewModel.upcomingDeadlines} />
        </div>
        <div className="xl:col-span-4 min-w-0">
          <MyTasksWidget summary={viewModel.myTasksSummary} />
        </div>
      </section>

      <section aria-label="Workspace activity feed">
        <RecentActivities activities={viewModel.recentActivities} />
      </section>
    </div>
  );
}
