/**
 * Pure utility functions for TeamFlow Phase 1 health-check payloads
 * and project structure filtering.
 */

export function normalizeHealthResponse(payload, statusCode = 200) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      ok: false,
      statusCode,
      status: 'error',
      message: 'Received an unexpected response format from the API.',
      raw: null,
    };
  }

  const statusText = typeof payload.status === 'string' ? payload.status.trim() : '';
  const messageText =
    typeof payload.message === 'string' && payload.message.trim().length > 0
      ? payload.message.trim()
      : 'API responded without a message.';

  const isSuccess = statusCode >= 200 && statusCode < 300 && statusText === 'success';

  return {
    ok: isSuccess,
    statusCode,
    status: statusText || (isSuccess ? 'success' : 'error'),
    message: messageText,
    raw: payload,
  };
}

export function formatJsonOutput(value) {
  if (value === null || value === undefined) {
    return 'No response payload';
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return 'Unable to serialize response payload';
  }
}

export function formatLatency(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  return `${Math.round(ms)} ms`;
}

export function filterStructureEntries(entries, category = 'all', query = '') {
  if (!Array.isArray(entries)) {
    return [];
  }

  const normalizedCategory = String(category || 'all').toLowerCase().trim();
  const normalizedQuery = String(query || '').toLowerCase().trim();

  return entries.filter((entry) => {
    const matchesCategory =
      normalizedCategory === 'all' ||
      String(entry.category || '').toLowerCase() === normalizedCategory;

    if (!matchesCategory) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = `${entry.path || ''} ${entry.role || ''} ${entry.layer || ''}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function formatCheckTime(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return 'Not checked yet';
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
