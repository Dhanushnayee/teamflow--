import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { filterStructureEntries } from '../utils/healthFormatter.js';
import { PROJECT_STRUCTURE } from '../utils/projectData.js';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'frontend', label: 'Frontend' },
  { id: 'backend', label: 'Backend' },
  { id: 'config', label: 'Config' },
];

export default function ProjectExplorer() {
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');

  const filteredEntries = useMemo(
    () => filterStructureEntries(PROJECT_STRUCTURE, category, query),
    [category, query]
  );

  return (
    <section
      id="structure"
      aria-labelledby="structure-heading"
      className="scroll-mt-24 border-t border-slate-200 pt-12"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2
            id="structure-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900"
          >
            Project Structure
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Modular JavaScript frontend in <code className="font-mono text-[13px] text-slate-900">src/</code> and Django REST backend in{' '}
            <code className="font-mono text-[13px] text-slate-900">backend/</code>.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div
            role="group"
            aria-label="Filter structure by layer"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start"
          >
            {FILTER_OPTIONS.map((option) => {
              const active = category === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCategory(option.id)}
                  aria-pressed={active}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="structure-search" className="sr-only">
              Search project files
            </label>
            <input
              id="structure-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter paths..."
              className="min-h-[40px] w-full sm:w-52 rounded-lg border border-slate-200 bg-white pl-9 pr-8 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th scope="col" className="px-5 py-3">Path</th>
              <th scope="col" className="px-5 py-3">Layer</th>
              <th scope="col" className="px-5 py-3">Responsibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filteredEntries.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-5 py-10 text-center">
                  <p className="text-sm font-medium text-slate-900">No matching files found</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try clearing the search filter or switching to the All tab.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('all');
                      setQuery('');
                    }}
                    className="mt-3 inline-flex min-h-[36px] items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Reset filters
                  </button>
                </td>
              </tr>
            ) : (
              filteredEntries.map((entry) => (
                <tr key={entry.path} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3 font-mono text-[13px] font-medium text-slate-900 whitespace-nowrap">
                    {entry.path}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {entry.layer}
                  </td>
                  <td className="px-5 py-3 text-sm text-slate-600">
                    {entry.role}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
