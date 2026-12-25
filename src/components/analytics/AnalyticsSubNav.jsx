import { NavLink } from 'react-router-dom';
import { ANALYTICS_TABS } from '../../utils/analyticsHelpers.js';

export default function AnalyticsSubNav() {
  return (
    <nav
      aria-label="Analytics sections"
      className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 pb-px"
    >
      {ANALYTICS_TABS.map((tab) => (
        <NavLink
          key={tab.id}
          to={tab.path}
          end={tab.path === '/analytics'}
          className={({ isActive }) =>
            `whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              isActive
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
