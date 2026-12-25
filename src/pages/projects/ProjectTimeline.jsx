import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderPlus } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { listAllMilestones } from '../../services/projectService.js';
import MilestoneTimeline from '../../components/projects/MilestoneTimeline.jsx';

export default function ProjectTimeline() {
  const { activeOrgId } = useOrganization();
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTimeline = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const data = await listAllMilestones(activeOrgId, signal);
        setMilestones(Array.isArray(data?.results) ? data.results : []);
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Unable to load project timeline.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeOrgId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadTimeline(controller.signal);
    return () => controller.abort();
  }, [loadTimeline]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Project Timeline</h1>
          <p className="mt-1 text-sm text-slate-500">
            Chronological schedule of delivery milestones across active organization projects.
          </p>
        </div>
        <Link
          to="/projects/create"
          className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          Create Project
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <MilestoneTimeline milestones={milestones} loading={loading} showProjectLink />
    </div>
  );
}
