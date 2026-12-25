import { memo } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  Rocket,
  TrendingDown,
  TrendingUp,
  UsersRound,
} from 'lucide-react';

const ICON_MAP = {
  FolderKanban,
  Rocket,
  CheckCircle2,
  ListTodo,
  Clock,
  CheckCheck,
  AlertTriangle,
  UsersRound,
};

function StatsCard({ card }) {
  const Icon = ICON_MAP[card.icon] || FolderKanban;
  const isAttention = card.trend === 'attention';
  const isNegativeDelta = String(card.change).trim().startsWith('-');
  const TrendIcon = isNegativeDelta ? TrendingDown : TrendingUp;

  return (
    <article className="group rounded-xl border border-slate-200 bg-white p-5 transition-colors duration-150 hover:border-slate-300">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-slate-600">{card.label}</p>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            isAttention
              ? 'bg-red-50 text-red-600'
              : 'bg-slate-100 text-indigo-600 group-hover:bg-blue-50 group-hover:text-blue-600'
          } transition-colors`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p
          data-testid={`stat-${card.id}`}
          className="font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px]"
        >
          {card.value}
        </p>

        <span
          className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums whitespace-nowrap ${
            isAttention ? 'text-red-700' : 'text-emerald-700'
          }`}
        >
          <TrendIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{card.change}</span>
        </span>
      </div>

      <p className="mt-2 text-xs text-slate-500">{card.description}</p>
    </article>
  );
}

export default memo(StatsCard);
