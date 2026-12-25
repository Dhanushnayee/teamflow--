import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, UserPlus } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  createOrganizationEmployee,
  deleteOrganizationEmployee,
  extractApiErrorMessage,
  extractApiFieldErrors,
  listOrganizationEmployees,
  updateOrganizationEmployee,
} from '../../services/organizationService.js';
import EmployeeFilters from '../../components/organization/EmployeeFilters.jsx';
import EmployeeTable from '../../components/organization/EmployeeTable.jsx';
import EmployeeForm from '../../components/organization/EmployeeForm.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

const PAGE_SIZE = 8;

export default function OrganizationEmployees() {
  const { activeOrgId, activeOrganization, showToast } = useOrganization();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [role, setRole] = useState('all');
  const [sort, setSort] = useState('-joined_at');
  const [page, setPage] = useState(1);

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState('create');
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formFieldErrors, setFormFieldErrors] = useState({});

  const [deletingTarget, setDeletingTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchEmployees = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const data = await listOrganizationEmployees(
          activeOrgId,
          {
            search: debouncedSearch || undefined,
            department: department !== 'all' ? department : undefined,
            role: role !== 'all' ? role : undefined,
            sort,
            page,
            page_size: PAGE_SIZE,
          },
          signal
        );
        setEmployees(Array.isArray(data?.results) ? data.results : []);
        setDepartments(Array.isArray(data?.departments) ? data.departments : []);
        setTotalCount(Number(data?.count) || 0);
        setTotalPages(Math.max(Number(data?.total_pages) || 1, 1));
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setError(extractApiErrorMessage(err, 'Unable to load employee directory.'));
      } finally {
        setLoading(false);
      }
    },
    [activeOrgId, debouncedSearch, department, role, sort, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchEmployees(controller.signal);
    return () => controller.abort();
  }, [fetchEmployees]);

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setDepartment('all');
    setRole('all');
    setSort('-joined_at');
    setPage(1);
  };

  const openCreateModal = () => {
    setFormMode('create');
    setEditingEmployee(null);
    setFormError('');
    setFormFieldErrors({});
    setFormOpen(true);
  };

  const openEditModal = (employee) => {
    setFormMode('edit');
    setEditingEmployee(employee);
    setFormError('');
    setFormFieldErrors({});
    setFormOpen(true);
  };

  const handleFormSubmit = async (payload) => {
    if (!activeOrgId) return;
    setSubmitting(true);
    setFormError('');
    setFormFieldErrors({});
    try {
      if (formMode === 'edit' && editingEmployee) {
        await updateOrganizationEmployee(activeOrgId, editingEmployee.id, payload);
        showToast(`Updated ${payload.full_name}.`);
      } else {
        await createOrganizationEmployee(activeOrgId, payload);
        showToast(`Added ${payload.full_name} to the directory.`);
      }
      setFormOpen(false);
      fetchEmployees();
    } catch (err) {
      setFormError(extractApiErrorMessage(err, 'Could not save employee record.'));
      setFormFieldErrors(extractApiFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!activeOrgId || !deletingTarget) return;
    setDeleting(true);
    try {
      const removedName = deletingTarget.full_name;
      await deleteOrganizationEmployee(activeOrgId, deletingTarget.id);
      setDeletingTarget(null);
      showToast(`Removed ${removedName} from organization.`);
      if (employees.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        fetchEmployees();
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to remove employee.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Employee Directory
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {activeOrganization
              ? `Manage members, roles, and departments in ${activeOrganization.name}.`
              : 'Select an organization to manage its employees.'}
          </p>
        </div>

        <button
          type="button"
          disabled={!activeOrgId}
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Add Employee
        </button>
      </div>

      <EmployeeFilters
        search={search}
        department={department}
        role={role}
        sort={sort}
        departments={departments}
        onSearchChange={setSearch}
        onDepartmentChange={(val) => {
          setDepartment(val);
          setPage(1);
        }}
        onRoleChange={(val) => {
          setRole(val);
          setPage(1);
        }}
        onSortChange={(val) => {
          setSort(val);
          setPage(1);
        }}
        onReset={handleResetFilters}
      />

      {error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center"
        >
          <p className="text-sm text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => fetchEmployees()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      <EmployeeTable
        employees={employees}
        loading={loading}
        page={page}
        pageSize={PAGE_SIZE}
        totalCount={totalCount}
        totalPages={totalPages}
        onPageChange={setPage}
        onEdit={openEditModal}
        onDelete={setDeletingTarget}
        onClearFilters={handleResetFilters}
      />

      <EmployeeForm
        open={formOpen}
        mode={formMode}
        initialValues={editingEmployee}
        submitting={submitting}
        serverError={formError}
        serverFieldErrors={formFieldErrors}
        onSubmit={handleFormSubmit}
        onCancel={() => setFormOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title="Remove Employee"
        description={`Remove "${deletingTarget?.full_name || ''}" (${deletingTarget?.employee_id || ''}) from this organization directory?`}
        confirmLabel="Remove Employee"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
}
