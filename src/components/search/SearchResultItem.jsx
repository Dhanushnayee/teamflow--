import { memo } from 'react';
import {
  Activity,
  Bell,
  Building2,
  Calendar,
  Download,
  FileText,
  FolderKanban,
  ListTodo,
  MessageSquare,
  UserCog,
  UsersRound,
} from 'lucide-react';
import {
  formatBytes,
  formatShortTimestamp,
  splitHighlightParts,
} from '../../utils/searchHelpers.js';

const TYPE_ICONS = {
  projects: FolderKanban,
  tasks: ListTodo,
  teams: UsersRound,
  employees: UserCog,
  organizations: Building2,
  conversations: MessageSquare,
  messages: MessageSquare,
  meetings: Calendar,
  files: FileText,
  notifications: Bell,
  activity: Activity,
};

function HighlightText({ text, query }) {
  const parts = splitHighlightParts(text, query);
  return (
    <>
      {parts.map((part, idx) =>
        part.match ? (
          <mark
            key={idx}
            className="rounded bg-amber-100 px-0.5 text-slate-900"
          >
            {part.text}
          </mark>
        ) : (
          <span key={idx}>{part.text}</span>
        )
      )}
    </>
  );
}

const SearchResultItem = memo(function SearchResultItem({
  item,
  query = '',
  compact = false,
  isActive = false,
  onSelect,
}) {
  const Icon = TYPE_ICONS[item.type] || FileText;

  const metaParts = [];
  if (item.type === 'projects') {
    if (item.project_key) metaParts.push(item.project_key);
    if (item.status) metaParts.push(item.status.replace(/_/g, ' '));
    if (item.manager_name) metaParts.push(`Mgr: ${item.manager_name}`);
    if (item.progress !== null && item.progress !== undefined) {
      metaParts.push(`${item.progress}% complete`);
    }
  } else if (item.type === 'tasks') {
    if (item.task_key) metaParts.push(item.task_key);
    if (item.status) metaParts.push(item.status.replace(/_/g, ' '));
    if (item.priority) metaParts.push(`${item.priority} priority`);
    if (item.assignee_name) metaParts.push(item.assignee_name);
    if (item.project_name) metaParts.push(item.project_name);
  } else if (item.type === 'teams') {
    if (item.department) metaParts.push(item.department);
    if (item.leader_name) metaParts.push(`Lead: ${item.leader_name}`);
    if (item.member_count !== undefined) metaParts.push(`${item.member_count} members`);
  } else if (item.type === 'employees') {
    if (item.job_title) metaParts.push(item.job_title);
    if (item.department) metaParts.push(item.department);
    if (item.employee_id) metaParts.push(item.employee_id);
  } else if (item.type === 'messages') {
    if (item.sender_name) metaParts.push(item.sender_name);
    if (item.conversation_name) metaParts.push(item.conversation_name);
    if (item.created_at) metaParts.push(formatShortTimestamp(item.created_at));
  } else if (item.type === 'meetings') {
    if (item.event_type) metaParts.push(item.event_type.replace(/_/g, ' '));
    if (item.start_datetime) metaParts.push(formatShortTimestamp(item.start_datetime));
    if (item.related_project_name) metaParts.push(item.related_project_name);
    else if (item.related_team_name) metaParts.push(item.related_team_name);
  } else if (item.type === 'files') {
    if (item.file_type) metaParts.push(item.file_type);
    if (item.file_size !== undefined) metaParts.push(formatBytes(item.file_size));
    if (item.uploaded_by_name) metaParts.push(item.uploaded_by_name);
    if (item.related_label) metaParts.push(item.related_label);
    if (item.uploaded_at) metaParts.push(formatShortTimestamp(item.uploaded_at));
  } else {
    if (item.actor_name) metaParts.push(item.actor_name);
    if (item.subtitle) metaParts.push(item.subtitle);
    if (item.category) metaParts.push(item.category);
    if (item.created_at) metaParts.push(formatShortTimestamp(item.created_at));
  }

  const secondaryText = item.snippet || item.description || '';

  return (
    <div
      className={`flex items-start gap-3 transition-colors ${
        compact
          ? `px-3.5 py-2.5 cursor-pointer ${isActive ? 'bg-blue-50' : 'hover:bg-slate-50'}`
          : 'rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300'
      }`}
    >
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg ${
          compact ? 'mt-0.5 h-8 w-8 bg-slate-100 text-slate-600' : 'h-9 w-9 bg-blue-50 text-blue-600'
        }`}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>

      <button
        type="button"
        onClick={() => onSelect?.(item)}
        className="min-w-0 flex-1 text-left cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-slate-900">
            <HighlightText text={item.title} query={query} />
          </span>
          {item.is_overdue ? (
            <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700">
              Overdue
            </span>
          ) : null}
        </div>

        {secondaryText ? (
          <p className={`mt-0.5 text-xs text-slate-600 ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}>
            <HighlightText text={secondaryText} query={query} />
          </p>
        ) : null}

        {metaParts.length > 0 ? (
          <p className="mt-1 truncate text-xs text-slate-500">
            {metaParts.join(' · ')}
          </p>
        ) : null}
      </button>

      {!compact && item.type === 'files' && item.download_url ? (
        <a
          href={item.download_url}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          aria-label={`Download ${item.original_filename}`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Download</span>
        </a>
      ) : null}
    </div>
  );
});

export default SearchResultItem;
