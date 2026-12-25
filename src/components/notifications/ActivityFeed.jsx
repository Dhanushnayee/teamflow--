import { Activity } from 'lucide-react';
import ActivityItem from './ActivityItem.jsx';

export default function ActivityFeed({ items = [], loading = false }) {
  if (loading && items.length === 0) {
    return (
      <div className="space-y-3 p-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-14 rounded-lg bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="px-6 py-12 text-center">
        <Activity className="mx-auto h-7 w-7 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-800">No matching activity</p>
        <p className="mt-1 text-xs text-slate-500">
          Try adjusting the category or date range filters.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-100">
      {items.map((item) => (
        <ActivityItem key={item.id} item={item} />
      ))}
    </div>
  );
}
