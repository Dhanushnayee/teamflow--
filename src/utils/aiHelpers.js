export const SUGGESTED_AI_PROMPTS = [
  'Show my pending tasks.',
  'Which tasks are overdue?',
  'Summarize this week\'s project progress.',
  'Show team workload distribution.',
  'Prepare an agenda for tomorrow\'s team meeting.',
  'Summarize the latest meeting minutes.',
  'Suggest improvements for our active projects.',
  'Find discussions about API integration.',
];

export const AI_FEATURE_LABELS = {
  chat: 'Chat Assistant',
  chat_stream: 'Streaming Chat',
  task_parse: 'Task Parsing',
  meeting_summary: 'Meeting Summary',
  meeting_agenda: 'Agenda Generation',
  project_insights: 'Project Insights',
  document_summary: 'Document Summary',
  document_qa: 'Document Q&A',
  rate_limit: 'Rate Limit Block',
};

export function formatEstimatedCost(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return '$0.0000';
  return `$${num.toFixed(num < 0.01 ? 6 : 4)}`;
}

export function formatTokenCount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-US');
}

export function formatAiErrorMessage(err, fallback = 'AI Assistant request failed.') {
  if (typeof err === 'string' && err.trim()) return err;
  return (
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export function isSupportedDocumentExtension(filename) {
  const ext = String(filename || '').split('.').pop()?.toLowerCase() || '';
  return ['txt', 'md', 'csv', 'json'].includes(ext);
}
