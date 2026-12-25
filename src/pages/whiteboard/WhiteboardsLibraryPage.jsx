import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import WhiteboardCard from '../../components/whiteboard/WhiteboardCard.jsx';
import {
  deleteWhiteboard,
  duplicateWhiteboard,
  listWhiteboards,
  toggleFavoriteWhiteboard,
  updateWhiteboard,
} from '../../services/whiteboardService.js';
import { getNetworkErrorMessage } from '../../services/api.js';
import { useOrganization } from '../../context/OrganizationContext.jsx';

const SCOPE_META = {
  all: {
    title: 'Whiteboards',
    subtitle: 'Collaborative infinite canvases across your organization, teams, and projects.',
  },
  mine: {
    title: 'My Boards',
    subtitle: 'Boards you created and own, including private architecture drafts.',
  },
  shared: {
    title: 'Shared With Me',
    subtitle: 'Boards owned by teammates and shared with you, your team, or your project.',
  },
};

export default function WhiteboardsLibraryPage({ scope = 'all' }) {
  const navigate = useNavigate();
  const { activeOrganization } = useOrganization();
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState('');
  const [tab, setTab] = useState(scope);

  useEffect(() => {
    setTab(scope);
  }, [scope]);

  const loadBoards = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listWhiteboards({
        scope: tab,
        search: search.trim() || undefined,
        visibility: visibility || undefined,
        organization: activeOrganization?.id || undefined,
      });
      setBoards(data?.results || []);
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to load whiteboards.'));
    } finally {
      setLoading(false);
    }
  }, [tab, search, visibility, activeOrganization?.id]);

  useEffect(() => {
    const timer = setTimeout(loadBoards, 150);
    return () => clearTimeout(timer);
  }, [loadBoards]);

  const handleToggleFavorite = async (id) => {
    try {
      const res = await toggleFavoriteWhiteboard(id);
      setBoards((prev) =>
        prev
          .map((b) => (b.id === id ? { ...b, is_favorite: res.is_favorite } : b))
          .filter((b) => (tab === 'favorites' ? b.is_favorite : true))
      );
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to update favorite status.'));
    }
  };

  const handleRename = async (id, title) => {
    try {
      const updated = await updateWhiteboard(id, { title });
      setBoards((prev) => prev.map((b) => (b.id === id ? { ...b, title: updated.title } : b)));
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to rename board.'));
    }
  };

  const handleDuplicate = async (id) => {
    try {
      const copy = await duplicateWhiteboard(id);
      navigate(`/whiteboards/${copy.id}`);
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to duplicate board.'));
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteWhiteboard(id);
      setBoards((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to delete board.'));
    }
  };

  const meta = SCOPE_META[scope] || SCOPE_META.all;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{meta.title}</h1>
          <p className="mt-1 text-sm text-slate-600">{meta.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/whiteboards/templates"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Templates
          </Link>
          <Link
            to="/whiteboards/create"
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Board
          </Link>
        </div>
      </div>

      {/* Filters & segmented tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'mine', label: 'My Boards' },
            { id: 'shared', label: 'Shared' },
            { id: 'recent', label: 'Recent' },
            { id: 'favorites', label: 'Favorites' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search boards..."
              className="w-56 rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            aria-label="Filter by visibility"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="">All visibility</option>
            <option value="organization">Organization</option>
            <option value="team">Team</option>
            <option value="project">Project</option>
            <option value="private">Private</option>
          </select>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-60 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
          ))}
        </div>
      ) : boards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <p className="text-sm font-semibold text-slate-900">No whiteboards found</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a blank infinite canvas or launch from a flowchart, UML, ER, or architecture template.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              to="/whiteboards/create"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Create Board
            </Link>
            <Link
              to="/whiteboards/templates"
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Browse Templates
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <WhiteboardCard
              key={board.id}
              board={board}
              onToggleFavorite={handleToggleFavorite}
              onRename={handleRename}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
