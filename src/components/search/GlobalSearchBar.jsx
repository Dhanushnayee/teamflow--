import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { searchService } from '../../services/searchService.js';
import { flattenSuggestionItems } from '../../utils/searchHelpers.js';
import SearchDropdown from './SearchDropdown.jsx';

export default function GlobalSearchBar() {
  const navigate = useNavigate();
  const { activeOrg } = useOrganization();
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const reqSeqRef = useRef(0);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState({});
  const [recentSearches, setRecentSearches] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  const flatItems = useMemo(() => flattenSuggestionItems(suggestions), [suggestions]);

  useEffect(() => {
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Debounced API fetch (300ms) — never fires on every keystroke
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    const seq = ++reqSeqRef.current;

    const timer = setTimeout(async () => {
      setLoading(Boolean(trimmed));
      setError('');
      try {
        const res = await searchService.getSuggestions({
          organization: activeOrg?.id,
          q: trimmed,
        });
        if (seq !== reqSeqRef.current) return;
        setSuggestions(res.suggestions || {});
        setRecentSearches(res.recent_searches || []);
        setActiveIndex(-1);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(err?.response?.data?.message || 'Unable to load search suggestions.');
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    }, trimmed ? 280 : 0);

    return () => clearTimeout(timer);
  }, [query, open, activeOrg?.id]);

  const goToAllResults = (q = query) => {
    const trimmed = q.trim();
    setOpen(false);
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  const handleSelectResult = (item) => {
    setOpen(false);
    if (item?.url) navigate(item.url);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((prev) => (flatItems.length ? (prev + 1) % flatItems.length : -1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatItems.length ? (prev <= 0 ? flatItems.length - 1 : prev - 1) : -1
      );
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && activeIndex >= 0 && flatItems[activeIndex]) {
        handleSelectResult(flatItems[activeIndex]);
      } else {
        goToAllResults();
      }
    }
  };

  return (
    <div ref={containerRef} className="relative hidden md:block">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
      <label htmlFor="global-topbar-search" className="sr-only">
        Search TeamFlow
      </label>
      <input
        ref={inputRef}
        id="global-topbar-search"
        type="search"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Search projects, tasks, people..."
        autoComplete="off"
        className="h-9 w-56 lg:w-72 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
      />
      {query ? (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}

      {open ? (
        <SearchDropdown
          query={query}
          loading={loading}
          error={error}
          suggestions={suggestions}
          recentSearches={recentSearches}
          flatItems={flatItems}
          activeIndex={activeIndex}
          onSelectResult={handleSelectResult}
          onSelectRecent={(item) => {
            setQuery(item.query);
            goToAllResults(item.query);
          }}
          onSelectCategory={(path) => {
            setOpen(false);
            navigate(path);
          }}
          onViewAll={() => goToAllResults()}
        />
      ) : null}
    </div>
  );
}
