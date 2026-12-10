import { find, list } from '../services/store.js';
import { logTool } from '../services/audit.js';
import { HttpError } from '../utils/http.js';

export async function generatePlacementReport({ taskId, actor }) {
  if (!actor?.id || !taskId) throw new HttpError(403, 'An authenticated user and task are required to create a report.', 'TOOL_PERMISSION_DENIED');
  const task = await find('tasks', taskId);
  if (!task) throw new HttpError(404, 'The requested agent task was not found.', 'TASK_NOT_FOUND');
  const applications = await list('applications', { driveId: task.driveId });
  const taskApprovals = await list('approvals', { taskId });
  const taskEmails = await list('emails', { taskId });
  const durationMs = task.startedAt && task.completedAt
    ? Math.max(0, new Date(task.completedAt).getTime() - new Date(task.startedAt).getTime())
    : 0;
  const summary = {
    taskId,
    driveId: task.driveId,
    totalApplications: applications.length,
    eligible: applications.filter((application) => ['ELIGIBLE', 'APPROVED', 'REJECTED'].includes(application.status)).length,
    ineligible: applications.filter((application) => application.status === 'INELIGIBLE').length,
    approved: taskApprovals.filter((approval) => approval.status === 'APPROVED').length,
    rejected: taskApprovals.filter((approval) => approval.status === 'REJECTED').length,
    emailsSent: taskEmails.filter((email) => email.status === 'SENT').length,
    emailsSimulated: taskEmails.filter((email) => email.status === 'SIMULATED').length,
    emailsFailed: taskEmails.filter((email) => email.status === 'FAILED').length,
    durationMs,
    manualMinutesEstimated: Math.round(applications.length * 5),
    automatedMinutes: Math.round(durationMs / 60000 * 10) / 10,
  };
  summary.minutesSavedEstimated = Math.max(0, summary.manualMinutesEstimated - summary.automatedMinutes);
  await logTool({ taskId, actorId: actor.id, action: 'generated placement report', toolName: 'generatePlacementReport', status: 'SUCCEEDED', inputSummary: 'Aggregated application, approval, email, and timing metrics', outputSummary: 'Task report generated; no student details included' });
  return summary;
}
