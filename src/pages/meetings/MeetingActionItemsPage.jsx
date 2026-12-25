import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import { getCalendarEvent } from '../../services/calendarService.js';
import {
  createActionItem,
  createTaskFromActionItem,
  listActionItems,
  updateActionItem,
} from '../../services/meetingService.js';
import { ACTION_ITEM_PRIORITY_OPTIONS } from '../../utils/meetingHelpers.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import ActionItemList from '../../components/meetings/ActionItemList.jsx';

export default function MeetingActionItemsPage() {
  const { meetingId } = useParams();
  const { activeOrgId, showToast } = useOrganization();
  const [meeting, setMeeting] = useState(null);
  const [data, setData] = useState({ results: [], total: 0, completed: 0, completion_rate: 0 });
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    assigned_to: '',
    project: '',
    team: '',
    due_date: '',
    priority: 'MEDIUM',
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const [evRes, actRes] = await Promise.all([
          getCalendarEvent(meetingId, DEMO_ACTOR_ID, signal),
          listActionItems(meetingId, signal),
        ]);
        setMeeting(evRes);
        setData(actRes);
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load action items.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [meetingId]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (!activeOrgId) return;
    Promise.all([
      listOrganizationEmployees(activeOrgId, { page_size: 100 }).catch(() => ({ results: [] })),
      listProjects({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
      listTeams({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
    ]).then(([empRes, projRes, teamRes]) => {
      setMembers(empRes?.results || []);
      setProjects(projRes?.results || []);
      setTeams(teamRes?.results || []);
    });
  }, [activeOrgId]);

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Action item title is required.');
      return;
    }
    setError('');
    try {
      await createActionItem(meetingId, {
        title: form.title.trim(),
        description: form.description.trim(),
        assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
        project: form.project ? Number(form.project) : null,
        team: form.team ? Number(form.team) : null,
        due_date: form.due_date || null,
        priority: form.priority,
      });
      setForm({
        title: '',
        description: '',
        assigned_to: '',
        project: '',
        team: '',
        due_date: '',
        priority: 'MEDIUM',
      });
      showToast('Action item added.');
      await load();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Could not create action item.'));
    }
  }

  async function handleCreateTask(itemId) {
    setBusyId(itemId);
    try {
      const res = await createTaskFromActionItem(itemId);
      showToast(res.created ? 'Task created and linked.' : 'Already linked to a task.');
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to convert to task.'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusChange(itemId, status) {
    await updateActionItem(itemId, { status });
    await load();
  }

  return (
    <div className="mx-auto max-w-[1100px] space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <Link
            to={`/meetings/${meetingId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {meeting?.title || 'Meeting'}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Meeting Action Items
          </h1>
          <p className="text-sm text-slate-500">
            Track follow-ups and convert them one-to-one into real Tasks without duplicates.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs text-slate-600 tabular-nums">
          Completion:{' '}
          <strong className="font-semibold text-slate-900">
            {data.completed}/{data.total} ({data.completion_rate}%)
          </strong>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Add Action Item</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Action item title..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Context or deliverable details..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label="Action item owner"
            value={form.assigned_to}
            onChange={(e) => setForm((f) => ({ ...f, assigned_to: e.target.value }))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Assignee</option>
            {members.map((m) => (
              <option key={m.id} value={String(m.id)}>{m.full_name}</option>
            ))}
          </select>
          <select
            aria-label="Action item project"
            value={form.project}
            onChange={(e) => setForm((f) => ({ ...f, project: e.target.value }))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Project</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>{p.name}</option>
            ))}
          </select>
          <select
            aria-label="Action item team"
            value={form.team}
            onChange={(e) => setForm((f) => ({ ...f, team: e.target.value }))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Team</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>{t.name}</option>
            ))}
          </select>
          <select
            aria-label="Action item priority"
            value={form.priority}
            onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            {ACTION_ITEM_PRIORITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Action item due date"
            value={form.due_date}
            onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Action Item
          </button>
        </div>
      </form>

      {loading ? (
        <div className="h-56 animate-pulse rounded-xl bg-slate-200/60" />
      ) : (
        <ActionItemList
          items={data.results || []}
          busyId={busyId}
          onCreateTask={handleCreateTask}
          onStatusChange={handleStatusChange}
        />
      )}
    </div>
  );
}
