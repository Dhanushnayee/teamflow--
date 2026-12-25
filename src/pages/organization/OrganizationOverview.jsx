import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  createOrganization,
  deleteOrganization,
  extractApiErrorMessage,
  extractApiFieldErrors,
  getOrganizationStatistics,
} from '../../services/organizationService.js';
import {
  formatRelativeTimestamp,
  getInitials,
} from '../../utils/organizationHelpers.js';
import OrganizationStats from '../../components/organization/OrganizationStats.jsx';
import OrganizationForm from '../../components/organization/OrganizationForm.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

function safeLogoUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

const ACTION_LABELS = {
  organization_created: 'Created',
  organization_updated: 'Updated',
  employee_added: 'Member Added',
  employee_updated: 'Member Updated',
  employee_removed: 'Member Removed',
};

export default function OrganizationOverview() {
  const {
    organizations,
    activeOrgId,
    activeOrganization,
    setActiveOrgId,
    loading: orgsLoading,
    error: orgsError,
    refreshOrganizations,
    showToast,
  } = useOrganization();

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createFieldErrors, setCreateFieldErrors] = useState({});

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadStatistics = useCallback(async (orgId, signal) => {
    if (!orgId) {
      setStats(null);
      return;
    }
    setStatsLoading(true);
    setStatsError('');
    try {
      const data = await getOrganizationStatistics(orgId, signal);
      setStats(data);
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      setStatsError(extractApiErrorMessage(err, 'Unable to load organization statistics.'));
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    loadStatistics(activeOrgId, controller.signal);
    return () => controller.abort();
  }, [activeOrgId, loadStatistics]);

  const handleCreateOrg = async (payload) => {
    setCreating(true);
    setCreateError('');
    setCreateFieldErrors({});
    try {
      const created = await createOrganization(payload);
      await refreshOrganizations(created.id);
      setCreateOpen(false);
      showToast(`Organization '${created.name}' created.`);
    } catch (err) {
      setCreateError(extractApiErrorMessage(err, 'Could not create organization.'));
      setCreateFieldErrors(extractApiFieldErrors(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteOrg = async () => {
    if (!activeOrganization) return;
    setDeleting(true);
    try {
      const removedName = activeOrganization.name;
      await deleteOrganization(activeOrganization.id);
      setDeleteOpen(false);
      await refreshOrganizations();
      showToast(`Organization '${removedName}' deleted.`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete organization.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const totalMembers = Math.max(stats?.total_employees || 0, 1);
  const logoSrc = safeLogoUrl(activeOrganization?.logo);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={`${activeOrganization?.name || 'Organization'} logo`}
                width={44}
                height={44}
                decoding="async"
                className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-sm font-semibold text-white">
                {activeOrganization ? getInitials(activeOrganization.name) : <Building2 className="h-5 w-5" />}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900">
                {activeOrganization ? activeOrganization.name : 'Organization Management'}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                {activeOrganization
                  ? `${activeOrganization.industry || 'Organization workspace'} · ${activeOrganization.location || 'Location not set'}`
                  : 'Create or select an organization to view live metrics and manage employees.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {organizations.length > 0 ? (
            <select
              aria-label="Select organization"
              value={activeOrgId || ''}
              onChange={(event) => setActiveOrgId(Number(event.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setCreateError('');
              setCreateFieldErrors({});
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Organization
          </button>

          {activeOrganization && organizations.length > 1 ? (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete
            </button>
          ) : null}
        </div>
      </div>

      {orgsError ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center"
        >
          <p className="text-sm text-rose-700">{orgsError}</p>
          <button
            type="button"
            onClick={() => refreshOrganizations()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100/50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      {!orgsLoading && organizations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Building2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            No organizations yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Create your first organization workspace to configure company details, add employees, and manage role permissions.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Organization
          </button>
        </div>
      ) : (
        <>
          <OrganizationStats stats={stats} loading={orgsLoading || statsLoading} />

          {statsError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              <span>{statsError}</span>
              <button
                type="button"
                onClick={() => loadStatistics(activeOrgId)}
                className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                Retry
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-5">
              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    Department Breakdown
                  </h2>
                  <Link
                    to="/organization/employees"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    Directory
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-4 space-y-3.5">
                  {statsLoading ? (
                    Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="h-8 animate-pulse rounded bg-slate-100" />
                    ))
                  ) : stats?.departments?.length ? (
                    stats.departments.map((entry) => {
                      const pct = Math.round((entry.count / totalMembers) * 100);
                      return (
                        <div key={entry.department}>
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium text-slate-700">{entry.department}</span>
                            <span className="text-xs font-medium text-slate-500 tabular-nums">
                              {entry.count} ({pct}%)
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-blue-600 transition-[width] duration-200"
                              style={{ width: `${Math.max(pct, 4)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="py-4 text-sm text-slate-500">
                      Add employees to populate department counts.
                    </p>
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">Role Distribution</h2>
                <div className="mt-4 divide-y divide-slate-100">
                  {stats?.roles?.length ? (
                    stats.roles.map((entry) => (
                      <div
                        key={entry.role}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <span className="font-medium text-slate-700">{entry.role_label}</span>
                        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {entry.count}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="py-4 text-sm text-slate-500">
                      No role assignments recorded yet.
                    </p>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3">
                  <Link
                    to="/organization/details"
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Details
                  </Link>
                  <Link
                    to="/organization/employees"
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Employees
                  </Link>
                  <Link
                    to="/organization/settings"
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    Settings
                  </Link>
                </div>
              </section>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Recent Organization Activities
                  </h2>
                </div>
                <Link
                  to="/organization/employees"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Manage Employees
                </Link>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {statsLoading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx} className="py-3">
                      <div className="h-5 w-3/4 animate-pulse rounded bg-slate-100" />
                    </div>
                  ))
                ) : stats?.recent_activities?.length ? (
                  stats.recent_activities.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-slate-800">{item.description}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {ACTION_LABELS[item.action] || item.action} · By {item.actor_name}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                        {formatRelativeTimestamp(item.created_at)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No recent activity recorded for this organization yet.
                  </p>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      <OrganizationForm
        open={createOpen}
        mode="create"
        submitting={creating}
        serverError={createError}
        serverFieldErrors={createFieldErrors}
        onSubmit={handleCreateOrg}
        onCancel={() => setCreateOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Organization"
        description={`Are you sure you want to permanently remove "${activeOrganization?.name || ''}" and all of its employee directory entries? This action cannot be undone.`}
        confirmLabel="Delete Organization"
        isDestructive
        loading={deleting}
        onConfirm={handleDeleteOrg}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
