import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { createTeam } from '../../services/teamService.js';
import TeamForm from '../../components/teams/TeamForm.jsx';

export default function CreateTeam() {
  const navigate = useNavigate();
  const { activeOrgId, activeOrganization, showToast } = useOrganization();

  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoadingEmployees(true);
    listOrganizationEmployees(activeOrgId, { page_size: 50, sort: 'full_name' }, controller.signal)
      .then((data) => {
        setEmployees(Array.isArray(data?.results) ? data.results : []);
      })
      .catch(() => {
        setEmployees([]);
      })
      .finally(() => setLoadingEmployees(false));
    return () => controller.abort();
  }, [activeOrgId]);

  const handleSubmit = async (payload) => {
    if (!activeOrgId) {
      setServerError('Select an organization before creating a team.');
      return;
    }
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});
    try {
      const created = await createTeam({
        ...payload,
        organization: activeOrgId,
      });
      showToast(`Created team '${created.name}'.`);
      navigate(`/teams/${created.id}`);
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Could not create team.'));
      setServerFieldErrors(extractApiFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <Link
          to="/teams/directory"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Teams Directory
        </Link>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          Create New Team
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {activeOrganization
            ? `Create a team inside ${activeOrganization.name} and assign a leader and initial members.`
            : 'Select an organization first to create a team.'}
        </p>
      </div>

      {loadingEmployees ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <TeamForm
          mode="create"
          employees={employees}
          submitting={submitting}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/teams/directory')}
        />
      )}
    </div>
  );
}
