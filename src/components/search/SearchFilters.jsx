import { X } from 'lucide-react';
import { buildSearchChipList } from '../../utils/searchHelpers.js';

export default function SearchFilters({
  title = 'Filters',
  filters = {},
  onRemoveFilter,
  onClearAll,
  onApply,
  children,
}) {
  const chips = buildSearchChipList(filters);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-900">{title}</h2>
        <div className="flex items-center gap-2">
          {chips.length > 0 ? (
            <button
              type="button"
              onClick={onClearAll}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              Clear all
            </button>
          ) : null}
          {onApply ? (
            <button
              type="button"
              onClick={onApply}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Apply filters
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Active:
          </span>
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700"
            >
              <span>
                {chip.label}: {chip.value}
              </span>
              {onRemoveFilter ? (
                <button
                  type="button"
                  onClick={() => onRemoveFilter(chip.key)}
                  aria-label={`Remove ${chip.label} filter`}
                  className="rounded hover:bg-blue-100 cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
