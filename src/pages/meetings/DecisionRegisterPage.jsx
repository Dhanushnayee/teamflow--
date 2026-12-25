import { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import { listMeetings } from '../../services/calendarService.js';
import {
  approveDecision,
  createDecision,
  listDecisions,
  rejectDecision,
  updateDecision,
} from '../../services/meetingService.js';
import { DECISION_STATUS_OPTIONS } from '../../utils/meetingHelpers.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import DecisionCard from '../../components/meetings/DecisionCard.jsx';
import DecisionRegisterTable from '../../components/meetings/DecisionRegisterTable.jsx';

const APPROVER_ROLES = new Set(['organization_admin', 'project_manager', 'team_lead']);

export default function DecisionRegisterPage() {
  const { activeOrgId, showToast } = useOrganization();
  const [decisions, setDecisions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [actorId, setActorId] = useState(DEMO_ACTOR_ID);

  const [status, setStatus] = useState('ALL');
  const [project, setProject] = useState('all');
  const [team, setTeam] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    reasoning: '',
    meeting: '',
    project: '',
    team: '',
    owner: '',
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    Promise.all([
      listOrganizationEmployees(activeOrgId, { page_size: 100 }).catch(() => ({ results: [] })),
      listProjects({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
      listTeams({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
      listMeetings({ organization: activeOrgId }, DEMO_ACTOR_ID).catch(() => ({ results: [] })),
    ]).then(([empRes, projRes, teamRes, mtgRes]) => {
      const empRows = empRes?.results || [];
      setMembers(empRows);
      setProjects(projRes?.results || []);
      setTeams(teamRes?.results || []);
      setMeetings(mtgRes?.results || []);
      if (empRows.length && !empRows.some((e) => Number(e.id) === Number(actorId))) {
        setActorId(empRows[0].id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrgId]);

  const activeMember = members.find((m) => Number(m.id) === Number(actorId));
  const canApprove = !activeMember || APPROVER_ROLES.has(activeMember.role);

  const loadDecisions = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const res = await listDecisions(
          {
            organization: activeOrgId,
            status: status !== 'ALL' ? status : undefined,
            project: project !== 'all' ? project : undefined,
            team: team !== 'all' ? team : undefined,
            search: search.trim() || undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
          },
          signal,
          actorId
        );
        const rows = res?.results || [];
        setDecisions(rows);
        setSelected((prev) =>
          prev ? rows.find((r) => r.id === prev.id) || rows[0] || null : rows[0] || null
        );
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load decisions.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [activeOrgId, status, project, team, search, dateFrom, dateTo, actorId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDecisions(controller.signal);
    return () => controller.abort();
  }, [loadDecisions]);

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Decision title is required.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await createDecision(
        {
          organization: activeOrgId,
          title: form.title.trim(),
          description: form.description.trim(),
          reasoning: form.reasoning.trim(),
          meeting: form.meeting ? Number(form.meeting) : null,
          project: form.project ? Number(form.project) : null,
          team: form.team ? Number(form.team) : null,
          owner: form.owner ? Number(form.owner) : actorId,
        },
        actorId
      );
      setForm({ title: '', description: '', reasoning: '', meeting: '', project: '', team: '', owner: '' });
      setShowForm(false);
      showToast('Decision proposed.');
      await loadDecisions();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Could not create decision.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(id) {
    setBusy(true);
    try {
      await approveDecision(id, actorId);
      showToast('Decision approved.');
      await loadDecisions();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to approve decision.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(id) {
    setBusy(true);
    try {
      await rejectDecision(id, actorId);
      showToast('Decision rejected.');
      await loadDecisions();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to reject decision.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleSupersede(id) {
    setBusy(true);
    try {
      await updateDecision(id, { status: 'SUPERSEDED' }, actorId);
      showToast('Decision marked superseded.');
      await loadDecisions();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update decision.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Decision Register
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track proposed, approved, rejected, and superseded decisions with full audit history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {members.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-500">
              <span>Acting as</span>
              <select
                value={actorId}
                onChange={(e) => setActorId(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.role})
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Propose Decision
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Log New Decision</h2>
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Decision title..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Decision summary..."
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
            />
            <textarea
              rows={2}
              value={form.reasoning}
              onChange={(e) => setForm((f) => ({ ...f, reasoning: e.target.value }))}
              placeholder="Reasoning and alternatives considered..."
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={form.meeting}
              onChange={(e) => setForm((f) => ({ ...f, meeting: e.target.value }))}
              aria-label="Linked meeting"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <option value="">No linked meeting</option>
              {meetings.map((m) => (
                <option key={m.id} value={String(m.id)}>{m.title}</option>
              ))}
            </select>
            <select
              value={form.project}
              onChange={(e) => setForm((f) => ({ ...f, project: e.target.value }))}
              aria-label="Linked project"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <option value="">All / No project</option>
              {projects.map((p) => (
                <option key={p.id} value={String(p.id)}>{p.name}</option>
              ))}
            </select>
            <select
              value={form.team}
              onChange={(e) => setForm((f) => ({ ...f, team: e.target.value }))}
              aria-label="Linked team"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <option value="">All / No team</option>
              {teams.map((t) => (
                <option key={t.id} value={String(t.id)}>{t.name}</option>
              ))}
            </select>
            <select
              value={form.owner}
              onChange={(e) => setForm((f) => ({ ...f, owner: e.target.value }))}
              aria-label="Decision owner"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <option value="">Assign to self</option>
              {members.map((m) => (
                <option key={m.id} value={String(m.id)}>{m.full_name}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              Submit Proposal
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search decisions..."
            className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Statuses</option>
          {DECISION_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <select
          aria-label="Filter by project"
          value={project}
          onChange={(e) => setProject(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>{p.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by team"
          value={team}
          onChange={(e) => setTeam(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="all">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={String(t.id)}>{t.name}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Date from"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
        />
        <input
          type="date"
          aria-label="Date to"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
        />
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <DecisionRegisterTable
            decisions={decisions}
            canApprove={canApprove}
            selectedId={selected?.id || null}
            onSelect={setSelected}
            onApprove={handleApprove}
            onReject={handleReject}
            busy={busy}
          />
          <div>
            {selected ? (
              <DecisionCard
                decision={selected}
                canApprove={canApprove}
                onApprove={handleApprove}
                onReject={handleReject}
                onSupersede={handleSupersede}
                busy={busy}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center text-xs text-slate-500">
                Select a decision to inspect reasoning and history.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
