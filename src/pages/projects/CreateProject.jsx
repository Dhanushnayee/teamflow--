import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listTeams } from '../../services/teamService.js';
import { createProject } from '../../services/projectService.js';
import ProjectForm from '../../components/projects/ProjectForm.jsx';

export default function CreateProject() {
  const navigate = useNavigate();
  const { activeOrgId, activeOrganization, showToast } = useOrganization();

  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    async function loadOptions() {
      if (!activeOrgId) return;
      try {
        const [teamData, empData] = await Promise.all([
          listTeams({ organization: activeOrgId, page_size: 50 }, controller.signal),
          listOrganizationEmployees(
            activeOrgId,
            { page_size: 50, sort: 'full_name' },
            controller.signal
          ),
        ]);
        setTeams(Array.isArray(teamData?.results) ? teamData.results : []);
        setEmployees(Array.isArray(empData?.results) ? empData.results : []);
      } catch {
        // Leave empty options if cancelled or unreachable
      }
    }
    loadOptions();
    return () => controller.abort();
  }, [activeOrgId]);

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});
    try {
      const created = await createProject({
        ...payload,
        organization: activeOrgId,
      });
      showToast(`Created project "${created.name}" (${created.project_key}).`);
      navigate(`/projects/${created.id}`);
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Unable to create project.'));
      setServerFieldErrors(err?.response?.data?.errors || {});
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/projects/directory"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to All Projects
        </Link>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          Create Project
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Launch a new project under{' '}
          <span className="font-medium text-slate-700">
            {activeOrganization?.name || 'your organization'}
          </span>
          .
        </p>
      </div>

      <ProjectForm
        mode="create"
        teams={teams}
        employees={employees}
        submitting={submitting}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/projects/directory')}
      />
    </div>
  );
}
