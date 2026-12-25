import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { getProjectActivities } from '../../services/projectService.js';
import ProjectActivityFeed from '../../components/projects/ProjectActivityFeed.jsx';

export default function ProjectActivity() {
  const { project } = useOutletContext();
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      try {
        const data = await getProjectActivities(project.id, controller.signal);
        setActivities(Array.isArray(data?.results) ? data.results : []);
      } catch {
        // Ignore cancellation
      } finally {
        setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [project.id]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Project Activity Log</h2>
        <p className="text-xs text-slate-500">
          Complete history of updates, status changes, member assignments, and milestone events.
        </p>
      </div>
      <ProjectActivityFeed
        activities={activities}
        loading={loading}
        emptyMessage="No activity recorded for this project yet."
      />
    </div>
  );
}
