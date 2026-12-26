import { apiClient } from './api.js';
import { DEMO_ACTOR_ID } from '../utils/taskHelpers.js';

function actorHeaders(actorId = DEMO_ACTOR_ID) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

// Subtasks
export async function listSubtasks(taskId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/tasks/${taskId}/subtasks/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function createSubtask(taskId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/tasks/${taskId}/subtasks/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateSubtask(subtaskId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/subtasks/${subtaskId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteSubtask(subtaskId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/subtasks/${subtaskId}/`, {
    headers: actorHeaders(actorId),
  });
}

// Checklists
export async function listChecklist(taskId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/tasks/${taskId}/checklist/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function addChecklistItem(taskId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/tasks/${taskId}/checklist/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateChecklistItem(itemId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/checklist-items/${itemId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteChecklistItem(itemId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/checklist-items/${itemId}/`, {
    headers: actorHeaders(actorId),
  });
}

// Dependencies & Related Tasks
export async function listDependencies(taskId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/tasks/${taskId}/dependencies/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function addDependency(taskId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/tasks/${taskId}/dependencies/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteDependency(dependencyId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/task-dependencies/${dependencyId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function listRelatedTasks(taskId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/tasks/${taskId}/related/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

// Time tracking
export async function listTimeEntries(taskId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/tasks/${taskId}/time-entries/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function addTimeEntry(taskId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/tasks/${taskId}/time-entries/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteTimeEntry(entryId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/time-entries/${entryId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function startTaskTimer(taskId, payload = {}, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/tasks/${taskId}/timer/start/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function pauseTaskTimer(taskId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/tasks/${taskId}/timer/pause/`, {}, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function stopTaskTimer(taskId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/tasks/${taskId}/timer/stop/`, {}, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

// SLA
export async function getTaskSLA(taskId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/tasks/${taskId}/sla/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function upsertTaskSLA(taskId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.put(`/tasks/${taskId}/sla/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

// Recurrences
export async function listTaskRecurrences(organizationId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/task-recurrences/', {
    params: { organization: organizationId },
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function createTaskRecurrence(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/task-recurrences/', payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateTaskRecurrence(id, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/task-recurrences/${id}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function setRecurrenceAction(id, action, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/task-recurrences/${id}/${action}/`, {}, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

// Workflows
export async function listWorkflows(organizationId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/workflows/', {
    params: { organization: organizationId },
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function createWorkflow(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/workflows/', payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateWorkflow(id, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/workflows/${id}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function listWorkflowStatuses(workflowId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/workflows/${workflowId}/statuses/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function addWorkflowStatus(workflowId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/workflows/${workflowId}/statuses/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateWorkflowStatus(workflowId, statusId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/workflows/${workflowId}/statuses/${statusId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteWorkflowStatus(workflowId, statusId, migrateTo = '', actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/workflows/${workflowId}/statuses/${statusId}/`, {
    params: migrateTo ? { migrate_to: migrateTo } : undefined,
    headers: actorHeaders(actorId),
  });
}

// Templates
export async function listTaskTemplates(organizationId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/task-templates/', {
    params: { organization: organizationId },
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function createTaskTemplate(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/task-templates/', payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateTaskTemplate(id, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/task-templates/${id}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function duplicateTaskTemplate(id, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/task-templates/${id}/duplicate/`, {}, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteTaskTemplate(id, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/task-templates/${id}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function createTaskFromTemplate(id, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/task-templates/${id}/create-task/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

// Automation Rules
export async function listAutomationRules(organizationId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/automation-rules/', {
    params: { organization: organizationId },
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function createAutomationRule(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/automation-rules/', payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateAutomationRule(id, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/automation-rules/${id}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function toggleAutomationRule(id, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/automation-rules/${id}/toggle/`, {}, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteAutomationRule(id, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/automation-rules/${id}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function listAutomationExecutions(ruleId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/automation-rules/${ruleId}/executions/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}
