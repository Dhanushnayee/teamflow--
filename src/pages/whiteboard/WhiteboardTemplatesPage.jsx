import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { createWhiteboard, listWhiteboardTemplates } from '../../services/whiteboardService.js';
import { buildClientSvgExport } from '../../utils/whiteboardHelpers.js';
import { getNetworkErrorMessage } from '../../services/api.js';
import { useOrganization } from '../../context/OrganizationContext.jsx';

export default function WhiteboardTemplatesPage() {
  const navigate = useNavigate();
  const { activeOrganization } = useOrganization();
  const [templates, setTemplates] = useState([]);
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [creatingSlug, setCreatingSlug] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    listWhiteboardTemplates()
      .then(setTemplates)
      .catch((err) => setError(getNetworkErrorMessage(err, 'Unable to load templates.')))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(templates.map((t) => t.category)))],
    [templates]
  );

  const visible = useMemo(
    () => (category === 'All' ? templates : templates.filter((t) => t.category === category)),
    [templates, category]
  );

  const handleUseTemplate = async (tpl) => {
    setCreatingSlug(tpl.slug);
    setError('');
    try {
      const board = await createWhiteboard({
        title: tpl.title,
        description: tpl.description,
        category: tpl.category,
        organization: activeOrganization?.id,
        template_slug: tpl.slug,
        visibility: 'organization',
      });
      navigate(`/whiteboards/${board.id}`);
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to instantiate template.'));
    } finally {
      setCreatingSlug('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Whiteboard Templates</h1>
        <p className="mt-1 text-sm text-slate-600">
          Launch pre-structured developer diagrams including flowcharts, UML, sequence, ER, database, system, network, and agile retrospectives.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1 w-fit">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              category === cat ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((tpl) => {
            const svg = buildClientSvgExport(tpl.title, tpl.objects_template || []);
            const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
            return (
              <article
                key={tpl.slug}
                className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <div className="aspect-[16/10] border-b border-slate-100 bg-slate-50 p-2">
                  <img src={src} alt={`${tpl.title} preview`} className="h-full w-full object-contain" />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs text-slate-500">{tpl.category}</p>
                  <h2 className="mt-1 text-sm font-semibold text-slate-900">{tpl.title}</h2>
                  <p className="mt-1 flex-1 text-xs leading-relaxed text-slate-600">{tpl.description}</p>
                  <button
                    type="button"
                    disabled={creatingSlug === tpl.slug}
                    onClick={() => handleUseTemplate(tpl)}
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {creatingSlug === tpl.slug ? 'Creating...' : 'Use template'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
