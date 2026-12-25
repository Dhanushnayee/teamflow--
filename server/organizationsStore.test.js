import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  assertPermission,
  createOrganizationsStore,
} from './organizationsStore.js';

function createMemoryStore() {
  return createOrganizationsStore('', { persist: false });
}

test('organization CRUD, slug generation, and URL validation work cleanly', () => {
  const store = createMemoryStore();
  const created = store.createOrganization({
    name: 'Nova Works',
    email: 'admin@novaworks.example',
    website: 'https://novaworks.example',
    industry: 'Cloud',
  });
  assert.equal(created.slug, 'nova-works');

  assert.throws(
    () => store.updateOrganization(created.id, { website: 'javascript:alert(1)' }, { partial: true }),
    (err) => err instanceof ApiError && err.status === 400
  );

  const updated = store.updateOrganization(
    created.id,
    { timezone: 'America/Chicago', company_size: '201-500' },
    { partial: true }
  );
  assert.equal(updated.timezone, 'America/Chicago');
  assert.equal(updated.company_size, '201-500');

  store.deleteOrganization(created.id);
  assert.throws(
    () => store.getOrganization(created.id),
    (err) => err instanceof ApiError && err.status === 404
  );
});

test('employee CRUD, uniqueness constraints, filtering, sorting, and pagination work', () => {
  const store = createMemoryStore();
  const initialPage = store.listEmployees(1, { page: 1, pageSize: 5 });
  assert.equal(initialPage.count, 12);
  assert.equal(initialPage.results.length, 5);
  assert.equal(initialPage.total_pages, 3);

  const added = store.createEmployee(1, {
    employee_id: 'TF-2001',
    full_name: 'Neha Singh',
    email: 'neha.singh@teamflow.local',
    phone: '+91 90000 00001',
    job_title: 'Security Engineer',
    department: 'Security',
    role: 'team_leader',
    joined_at: '2026-11-01',
    status: 'active',
  });
  assert.equal(added.role_label, 'Team Leader');

  assert.throws(
    () =>
      store.createEmployee(1, {
        employee_id: 'TF-2001',
        full_name: 'Duplicate Code',
        email: 'dup@teamflow.local',
        job_title: 'Analyst',
        department: 'Security',
        role: 'employee',
        joined_at: '2026-11-02',
        status: 'active',
      }),
    (err) => err instanceof ApiError && err.status === 400
  );

  const filtered = store.listEmployees(1, {
    department: 'Security',
    role: 'team_leader',
    search: 'Neha',
  });
  assert.equal(filtered.count, 1);

  const stats = store.getStatistics(1);
  assert.equal(stats.total_employees, 13);
  assert.ok(stats.active_members >= 10);

  store.deleteEmployee(1, added.id);
  assert.equal(store.getStatistics(1).total_employees, 12);
});

test('backend role-based permission checks reject unauthorized roles', () => {
  assert.doesNotThrow(() => assertPermission('organization_admin', 'organization.delete'));
  assert.throws(
    () => assertPermission('employee', 'organization.update'),
    (err) => err instanceof ApiError && err.status === 403
  );
  assert.throws(
    () => assertPermission('project_manager', 'organization.delete'),
    (err) => err instanceof ApiError && err.status === 403
  );
});
