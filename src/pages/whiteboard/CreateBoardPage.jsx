import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createWhiteboard, listWhiteboardTemplates } from '../../services/whiteboardService.js';
import { apiClient, getNetworkErrorMessage } from '../../services/api.js';
import { useOrganization } from '../../context/OrganizationContext.jsx';

export default function CreateBoardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeOrganization } = useOrganization();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('organization');
  const [background, setBackground] = useState('dots');
  const [teamId, setTeamId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [templateSlug, setTemplateSlug] = useState(searchParams.get('template') || '');
  const [templates, setTemplates] = useState([]);
  const [teams, setTeams] = useState([]);
  const [projects, setProjects] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listWhiteboardTemplates().then(setTemplates).catch(() => {});
    const orgParam = activeOrganization?.id ? { organization: activeOrganization.id } : {};
    apiClient.get('/teams/', { params: orgParam }).then((r) => setTeams(r.data?.results || [])).catch(() => {});
    apiClient.get('/projects/', { params: orgParam }).then((r) => setProjects(r.data?.results || [])).catch(() => {});
  }, [activeOrganization?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError('Board title must be at least 2 characters.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const created = await createWhiteboard({
        title: title.trim(),
        description: description.trim(),
        visibility,
        background,
        organization: activeOrganization?.id,
        team: teamId ? Number(teamId) : null,
        project: projectId ? Number(projectId) : null,
        template_slug: templateSlug || undefined,
      });
      navigate(`/whiteboards/${created.id}`);
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to create whiteboard.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Create Whiteboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Start with a blank infinite canvas or seed it with an architecture, UML, or workflow template.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor="board-title" className="mb-1.5 block text-sm font-medium text-slate-800">
            Board title
          </label>
          <input
            id="board-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Checkout Microservice Architecture"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="board-desc" className="mb-1.5 block text-sm font-medium text-slate-800">
            Description
          </label>
          <textarea
            id="board-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this board used for?"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="board-vis" className="mb-1.5 block text-sm font-medium text-slate-800">
              Visibility
            </label>
            <select
              id="board-vis"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="organization">Organization (all active members)</option>
              <option value="team">Team (linked team members)</option>
              <option value="project">Project (linked project members)</option>
              <option value="private">Private (owner &amp; invited only)</option>
            </select>
          </div>
          <div>
            <label htmlFor="board-bg" className="mb-1.5 block text-sm font-medium text-slate-800">
              Canvas background
            </label>
            <select
              id="board-bg"
              value={background}
              onChange={(e) => setBackground(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="dots">Dot grid</option>
              <option value="grid">Line grid</option>
              <option value="blank">Blank white</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="board-team" className="mb-1.5 block text-sm font-medium text-slate-800">
              Link to team (optional)
            </label>
            <select
              id="board-team"
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">None</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="board-project" className="mb-1.5 block text-sm font-medium text-slate-800">
              Link to project (optional)
            </label>
            <select
              id="board-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="board-tpl" className="mb-1.5 block text-sm font-medium text-slate-800">
            Starting template (optional)
          </label>
          <select
            id="board-tpl"
            value={templateSlug}
            onChange={(e) => setTemplateSlug(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
          >
            <option value="">Blank infinite canvas</option>
            {templates.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.title} ({t.category})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Link
            to="/whiteboards"
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Creating...' : 'Create Board'}
          </button>
        </div>
      </form>
    </div>
  );
}
