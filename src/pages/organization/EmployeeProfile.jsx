import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Hash,
  Mail,
  Pencil,
  Phone,
  Shield,
  Trash2,
} from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  deleteOrganizationEmployee,
  extractApiErrorMessage,
  extractApiFieldErrors,
  getOrganizationEmployee,
  updateOrganizationEmployee,
} from '../../services/organizationService.js';
import {
  formatReadableDate,
  getInitials,
  ROLE_LABEL_MAP,
} from '../../utils/organizationHelpers.js';
import EmployeeForm from '../../components/organization/EmployeeForm.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

const STATUS_DOT = {
  active: 'bg-emerald-500',
  on_leave: 'bg-amber-500',
  inactive: 'bg-slate-400',
};

export default function EmployeeProfile() {
  const { employeeId } = useParams();
  const navigate = useNavigate();
  const { activeOrgId, activeOrganization, showToast } = useOrganization();

  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formFieldErrors, setFormFieldErrors] = useState({});

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadEmployee = useCallback(
    async (signal) => {
      if (!activeOrgId || !employeeId) return;
      setLoading(true);
      setError('');
      try {
        const data = await getOrganizationEmployee(activeOrgId, employeeId, signal);
        setEmployee(data);
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setError(extractApiErrorMessage(err, 'Employee record could not be loaded.'));
      } finally {
        setLoading(false);
      }
    },
    [activeOrgId, employeeId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadEmployee(controller.signal);
    return () => controller.abort();
  }, [loadEmployee]);

  const handleSave = async (payload) => {
    if (!activeOrgId || !employee) return;
    setSaving(true);
    setFormError('');
    setFormFieldErrors({});
    try {
      const updated = await updateOrganizationEmployee(activeOrgId, employee.id, payload);
      setEmployee(updated);
      setEditOpen(false);
      showToast(`Updated profile for ${updated.full_name}.`);
    } catch (err) {
      setFormError(extractApiErrorMessage(err, 'Could not update employee profile.'));
      setFormFieldErrors(extractApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activeOrgId || !employee) return;
    setDeleting(true);
    try {
      const name = employee.full_name;
      await deleteOrganizationEmployee(activeOrgId, employee.id);
      setDeleteOpen(false);
      showToast(`Removed ${name} from organization.`);
      navigate('/organization/employees');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to remove employee.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/organization/employees"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Employees
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      ) : error || !employee ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-white p-8 text-center"
        >
          <h1 className="text-lg font-semibold text-slate-900">Employee Not Found</h1>
          <p className="mt-1 text-sm text-slate-500">
            {error || 'This employee record may have been removed.'}
          </p>
          <Link
            to="/organization/employees"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Return to Directory
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white">
                {getInitials(employee.full_name)}
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {employee.full_name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                  <span>{employee.job_title}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        STATUS_DOT[employee.status] || 'bg-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    {employee.status_label || employee.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setFormFieldErrors({});
                  setEditOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">Employee Information</h2>
            <dl className="mt-5 grid grid-cols-1 gap-5 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Hash className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Employee ID</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">{employee.employee_id}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Email</dt>
                  <dd className="mt-0.5 text-slate-900">{employee.email}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Phone</dt>
                  <dd className="mt-0.5 text-slate-900">{employee.phone || '—'}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Job Title</dt>
                  <dd className="mt-0.5 text-slate-900">{employee.job_title}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Department</dt>
                  <dd className="mt-0.5 text-slate-900">{employee.department}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Organization Role</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {employee.role_label || ROLE_LABEL_MAP[employee.role] || employee.role}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Joining Date</dt>
                  <dd className="mt-0.5 text-slate-900 tabular-nums">
                    {formatReadableDate(employee.joined_at)}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Organization</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {activeOrganization?.name || 'Current organization'}
                  </dd>
                </div>
              </div>
            </dl>
          </section>

          <EmployeeForm
            open={editOpen}
            mode="edit"
            initialValues={employee}
            submitting={saving}
            serverError={formError}
            serverFieldErrors={formFieldErrors}
            onSubmit={handleSave}
            onCancel={() => setEditOpen(false)}
          />

          <ConfirmDialog
            open={deleteOpen}
            title="Remove Employee"
            description={`Are you sure you want to remove "${employee.full_name}" (${employee.employee_id}) from this organization?`}
            confirmLabel="Remove Employee"
            isDestructive
            loading={deleting}
            onConfirm={handleDelete}
            onCancel={() => setDeleteOpen(false)}
          />
        </>
      )}
    </div>
  );
}
