import { create } from './store.js';

const sensitiveKeys = /password|token|secret|resume|email|phone|student|authorization|credential/i;

function safeDetails(value) {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !sensitiveKeys.test(key))
      .filter(([, item]) => ['string', 'number', 'boolean'].includes(typeof item)),
  );
}

export async function audit({ actorId = null, action, entityType, entityId = null, details = {} }) {
  await create('audit', {
    actorId,
    action: String(action).slice(0, 100),
    entityType: String(entityType).slice(0, 80),
    entityId,
    details: safeDetails(details),
  });
}

export async function logTool({ taskId = null, actorId = null, action, toolName, status, inputSummary = '', outputSummary = '', errorDetails = null }) {
  return create('logs', {
    taskId,
    actorId,
    action: String(action).slice(0, 100),
    toolName: String(toolName).slice(0, 100),
    status: String(status).slice(0, 40),
    inputSummary: String(inputSummary).slice(0, 300),
    outputSummary: String(outputSummary).slice(0, 300),
    errorDetails: errorDetails ? String(errorDetails).slice(0, 300) : null,
  });
}
