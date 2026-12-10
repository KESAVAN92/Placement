import { google } from 'googleapis';
import { createIfMissing, find, isDemoMode, list, update } from '../services/store.js';
import { logTool } from '../services/audit.js';
import { HttpError } from '../utils/http.js';

function assertCoordinator(actor) {
  if (!actor?.id || !['ADMIN', 'COORDINATOR'].includes(actor.role)) {
    throw new HttpError(403, 'A placement coordinator must authorize student notifications.', 'TOOL_PERMISSION_DENIED');
  }
}

async function assertApproved(task, application) {
  const approvals = await list('approvals', { taskId: task.id, applicationId: application.id });
  if (application.status !== 'APPROVED' || approvals.length !== 1 || approvals[0].status !== 'APPROVED') {
    throw new HttpError(409, 'Email is blocked until this application has explicit coordinator approval.', 'APPROVAL_REQUIRED');
  }
}

function toRawMessage({ from, to, subject, body }) {
  const content = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    body,
  ].join('\r\n');
  return Buffer.from(content).toString('base64url');
}

async function deliverGmail(to, subject, body) {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER } = process.env;
  if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET || !GMAIL_REFRESH_TOKEN || !GMAIL_SENDER) {
    throw new HttpError(503, 'Gmail is not configured. Set OAuth client credentials, refresh token, and sender address.', 'GMAIL_NOT_CONFIGURED');
  }
  const auth = new google.auth.OAuth2(GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: GMAIL_REFRESH_TOKEN });
  const gmail = google.gmail({ version: 'v1', auth });
  const response = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw: toRawMessage({ from: GMAIL_SENDER, to, subject, body }) },
  });
  return response.data.id;
}

export async function sendStudentEmail({ task, applicationId, actor, preview = false, subjectOverride, messageOverride }) {
  assertCoordinator(actor);
  const application = await find('applications', applicationId);
  const student = application ? await find('students', application.studentId) : null;
  const drive = application ? await find('drives', application.driveId) : null;
  if (!task?.id || !application || !student || !drive || application.driveId !== task.driveId) {
    throw new HttpError(404, 'The application for this task could not be found.', 'APPLICATION_NOT_FOUND');
  }
  await assertApproved(task, application);
  const defaultSubject = `Placement shortlist update — ${drive.company}`;
  const defaultBody = `Hello ${student.name},\n\nYour application for ${drive.role} at ${drive.company} has been approved for the placement shortlist by your placement coordinator.\n\nThis notification was prepared by PlaceMate AI. Please contact your placement office if you have questions.\n`;
  const personalize = (value) => value
    .replaceAll('{{name}}', student.name)
    .replaceAll('{{company}}', drive.company)
    .replaceAll('{{role}}', drive.role);
  const subject = personalize(subjectOverride?.trim() || defaultSubject);
  const body = personalize(messageOverride?.trim() || defaultBody);
  if (preview) return { to: student.email, subject, body };

  if (!isDemoMode() && student.email.endsWith('.test')) {
    throw new HttpError(403, 'Synthetic .test recipients are blocked from real Gmail delivery.', 'SYNTHETIC_RECIPIENT_BLOCKED');
  }
  const { record: email, created } = await createIfMissing('emails', { taskId: task.id, applicationId }, {
    taskId: task.id,
    applicationId,
    recipientEmail: student.email,
    subject,
    body,
    status: 'PENDING',
    providerMessageId: null,
    errorDetails: null,
    sentAt: null,
  });
  if (!created) return { status: email.status, duplicateSkipped: true };

  if (isDemoMode()) {
    await update('emails', email.id, { status: 'SIMULATED', sentAt: new Date().toISOString() });
    await logTool({ taskId: task.id, actorId: actor.id, action: 'simulated approved student notification', toolName: 'sendStudentEmail', status: 'SIMULATED', inputSummary: 'Human-approved shortlist recipient', outputSummary: 'Demo mode: no email was sent' });
    return { status: 'SIMULATED' };
  }

  try {
    const providerMessageId = await deliverGmail(student.email, subject, body);
    await update('emails', email.id, { status: 'SENT', providerMessageId, sentAt: new Date().toISOString() });
    await logTool({ taskId: task.id, actorId: actor.id, action: 'sent approved student notification', toolName: 'sendStudentEmail', status: 'SUCCEEDED', inputSummary: 'Human-approved shortlist recipient', outputSummary: 'Gmail accepted the message' });
    return { status: 'SENT' };
  } catch (error) {
    await update('emails', email.id, { status: 'FAILED', errorDetails: 'Gmail delivery failed; review service configuration and provider logs.' });
    await logTool({ taskId: task.id, actorId: actor.id, action: 'student notification failed', toolName: 'sendStudentEmail', status: 'FAILED', inputSummary: 'Human-approved shortlist recipient', outputSummary: 'Gmail did not accept the message', errorDetails: error.status ? `Provider status ${error.status}` : 'Provider request failed' });
    return { status: 'FAILED' };
  }
}
