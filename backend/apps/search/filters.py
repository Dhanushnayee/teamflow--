"""Strict filter validation and query-param parsing for Phase 12 Search."""

from datetime import date

from rest_framework.exceptions import ValidationError

ALLOWED_FILTER_FIELDS = {
    "all": {"category", "start_date", "end_date", "project", "team", "status", "priority"},
    "projects": {
        "status",
        "priority",
        "manager",
        "team",
        "start_date",
        "end_date",
        "deadline_from",
        "deadline_to",
        "min_progress",
        "max_progress",
        "active_only",
        "completed_only",
        "delayed_only",
    },
    "tasks": {
        "project",
        "team",
        "assignee",
        "creator",
        "status",
        "priority",
        "due_from",
        "due_to",
        "created_from",
        "created_to",
        "overdue",
        "completed",
        "unassigned",
        "tags",
    },
    "teams": {"department", "leader", "min_size", "max_size", "status"},
    "employees": {
        "department",
        "job_title",
        "team",
        "status",
        "joined_from",
        "joined_to",
        "role",
    },
    "messages": {"conversation", "sender", "date_from", "date_to", "message_type", "has_attachments"},
    "meetings": {"event_type", "status", "date_from", "date_to", "project", "team"},
    "files": {"file_type", "uploader", "date_from", "date_to", "project", "task", "conversation"},
}

ALLOWED_SORT_FIELDS = {
    "all": {"relevance", "created_at", "updated_at", "title"},
    "projects": {"name", "created_at", "deadline", "priority", "progress", "relevance"},
    "tasks": {"title", "created_at", "updated_at", "due_date", "priority", "status", "relevance"},
    "teams": {"name", "created_at", "member_count", "relevance"},
    "employees": {"full_name", "joined_at", "department", "role", "relevance"},
    "messages": {"created_at", "relevance"},
    "meetings": {"start_datetime", "title", "relevance"},
    "files": {"uploaded_at", "original_filename", "file_size", "relevance"},
}

ALLOWED_OPERATORS = {"eq", "in", "gte", "lte", "icontains"}
MAX_QUERY_LENGTH = 200
MAX_PAGE_SIZE = 100


def sanitize_query(raw_value):
    text = str(raw_value or "").strip()
    if len(text) > MAX_QUERY_LENGTH:
        raise ValidationError({"q": f"Search query cannot exceed {MAX_QUERY_LENGTH} characters."})
    return text


def parse_positive_int(value, field_name=None):
    if value is None or str(value).strip() == "":
        return None
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        if field_name:
            raise ValidationError({field_name: "Must be a valid positive integer."})
        return None
    return parsed if parsed > 0 else None


def parse_bool(value):
    if value is None or str(value).strip() == "":
        return None
    lowered = str(value).strip().lower()
    if lowered in {"1", "true", "yes"}:
        return True
    if lowered in {"0", "false", "no"}:
        return False
    return None


def parse_iso_date(value, field_name=None):
    if value is None or str(value).strip() == "":
        return None
    raw = str(value).strip()[:10]
    try:
        return date.fromisoformat(raw)
    except ValueError:
        if field_name:
            raise ValidationError({field_name: "Date must use YYYY-MM-DD format."})
        return None


def parse_list(value):
    if value is None:
        return []
    if isinstance(value, (list, tuple)):
        return [str(v).strip() for v in value if str(v).strip()]
    return [part.strip() for part in str(value).split(",") if part.strip()]


def parse_pagination(params, default_size=20):
    page = parse_positive_int(params.get("page")) or 1
    page_size = parse_positive_int(params.get("page_size") or params.get("limit")) or default_size
    page_size = min(page_size, MAX_PAGE_SIZE)
    offset = (page - 1) * page_size
    return page, page_size, offset


def validate_saved_filters(search_type, filters):
    if filters is None:
        return {}
    if not isinstance(filters, dict):
        raise ValidationError({"filters": "Filters must be a JSON object."})
    allowed = ALLOWED_FILTER_FIELDS.get(search_type)
    if not allowed:
        return {}
    cleaned = {}
    for key, val in filters.items():
        if key not in allowed:
            raise ValidationError(
                {"filters": f"Filter field '{key}' is not allowed for search type '{search_type}'."}
            )
        if isinstance(val, dict):
            op = val.get("op")
            if op and op not in ALLOWED_OPERATORS:
                raise ValidationError({"filters": f"Operator '{op}' is not allowed."})
        cleaned[key] = val
    return cleaned


def validate_sort_field(search_type, sort_by):
    if not sort_by:
        return "relevance"
    allowed = ALLOWED_SORT_FIELDS.get(search_type, ALLOWED_SORT_FIELDS["all"])
    if sort_by not in allowed:
        raise ValidationError(
            {"sort_by": f"Sort field '{sort_by}' is not allowed for search type '{search_type}'."}
        )
    return sort_by
