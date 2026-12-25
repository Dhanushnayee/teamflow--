import { SEARCH_CATEGORY_TABS } from '../../utils/searchHelpers.js';

export default function SearchCategoryTabs({
  activeTab,
  counts = {},
  onChange,
}) {
  return (
    <div
      role="tablist"
      aria-label="Search categories"
      className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-2"
    >
      {SEARCH_CATEGORY_TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const count = tab.id === 'all' ? counts.total : counts[tab.id];
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              isActive
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span>{tab.label}</span>
            {count !== undefined ? (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                  isActive ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
