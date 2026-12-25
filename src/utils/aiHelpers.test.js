import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_FEATURE_LABELS,
  SUGGESTED_AI_PROMPTS,
  formatAiErrorMessage,
  formatEstimatedCost,
  formatTokenCount,
  isSupportedDocumentExtension,
} from './aiHelpers.js';

test('SUGGESTED_AI_PROMPTS and AI_FEATURE_LABELS expose non-empty values', () => {
  assert.ok(Array.isArray(SUGGESTED_AI_PROMPTS) && SUGGESTED_AI_PROMPTS.length >= 6);
  assert.equal(AI_FEATURE_LABELS.chat, 'Chat Assistant');
  assert.equal(AI_FEATURE_LABELS.task_parse, 'Task Parsing');
  assert.equal(AI_FEATURE_LABELS.meeting_summary, 'Meeting Summary');
  assert.equal(AI_FEATURE_LABELS.document_qa, 'Document Q&A');
});

test('formatEstimatedCost handles zero, sub-cent, standard, and invalid inputs', () => {
  assert.equal(formatEstimatedCost(0), '$0.0000');
  assert.equal(formatEstimatedCost(-1), '$0.0000');
  assert.equal(formatEstimatedCost('bad'), '$0.0000');
  assert.equal(formatEstimatedCost(0.000123), '$0.000123');
  assert.equal(formatEstimatedCost(0.123456), '$0.1235');
});

test('formatTokenCount formats numbers safely', () => {
  assert.equal(formatTokenCount(0), '0');
  assert.equal(formatTokenCount(12500), '12,500');
  assert.equal(formatTokenCount(NaN), '0');
});

test('formatAiErrorMessage extracts server message, Error message, string, or fallback', () => {
  assert.equal(
    formatAiErrorMessage({ response: { data: { message: 'Missing key' } } }),
    'Missing key'
  );
  assert.equal(formatAiErrorMessage(new Error('Network down')), 'Network down');
  assert.equal(formatAiErrorMessage('Rate limited'), 'Rate limited');
  assert.equal(formatAiErrorMessage(null, 'Fallback msg'), 'Fallback msg');
});

test('isSupportedDocumentExtension allows only text formats', () => {
  assert.equal(isSupportedDocumentExtension('notes.txt'), true);
  assert.equal(isSupportedDocumentExtension('README.MD'), true);
  assert.equal(isSupportedDocumentExtension('metrics.csv'), true);
  assert.equal(isSupportedDocumentExtension('payload.json'), true);
  assert.equal(isSupportedDocumentExtension('report.pdf'), false);
  assert.equal(isSupportedDocumentExtension('archive.zip'), false);
  assert.equal(isSupportedDocumentExtension('noext'), false);
});
