import { google } from 'googleapis';
import { find, isDemoMode, list } from '../services/store.js';
import { logTool } from '../services/audit.js';
import { HttpError } from '../utils/http.js';

function assertCoordinator(actor) {
  if (!actor?.id || !['ADMIN', 'COORDINATOR'].includes(actor.role)) {
    throw new HttpError(403, 'A placement coordinator must authorize spreadsheet updates.', 'TOOL_PERMISSION_DENIED');
  }
}

async function getApprovedRows(taskId) {
  const taskApprovals = await list('approvals', { taskId });
  if (taskApprovals.some((approval) => approval.status === 'PENDING')) {
    throw new HttpError(409, 'Spreadsheet updates are blocked until every shortlist decision is recorded.', 'APPROVAL_REQUIRED');
  }
  const rows = [];
  for (const approval of taskApprovals.filter((item) => item.status === 'APPROVED')) {
    const application = await find('applications', approval.applicationId);
    if (!application || application.status !== 'APPROVED') {
      throw new HttpError(409, 'An approved shortlist record is no longer in the approved state.', 'APPROVAL_STATE_MISMATCH');
    }
    rows.push(application);
  }
  return rows;
}

export async function updateGoogleSheet({ task, actor }) {
  assertCoordinator(actor);
  if (!task?.id) throw new HttpError(400, 'A valid agent task is required.', 'INVALID_TOOL_INPUT');
  const applications = await getApprovedRows(task.id);

  if (isDemoMode()) {
    await logTool({ taskId: task.id, actorId: actor.id, action: 'simulated approved spreadsheet update', toolName: 'updateGoogleSheet', status: 'SIMULATED', inputSummary: `${applications.length} human-approved application(s)`, outputSummary: 'Demo mode: no Google API request was made' });
    return { status: 'SIMULATED', updated: applications.length };
  }

  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!spreadsheetId || !clientEmail || !privateKey) {
    throw new HttpError(503, 'Google Sheets is not configured. Set the spreadsheet ID and service-account credentials.', 'SHEETS_NOT_CONFIGURED');
  }

  const auth = new google.auth.GoogleAuth({
    credentials: { client_email: clientEmail, private_key: privateKey },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const metadata = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  const title = metadata.data.sheets?.[0]?.properties?.title;
  if (!title) throw new HttpError(502, 'The configured spreadsheet has no writable worksheet.', 'SHEETS_WORKSHEET_MISSING');
  const range = `'${title.replace(/'/g, "''")}'!A:H`;
  const current = await sheets.spreadsheets.values.get({ spreadsheetId, range });
  const values = current.data.values ?? [];
  const existingRows = new Map(values.slice(1).map((row, index) => [`${row[0]}|${row[5]}`, index + 2]));
  const students = await list('students');
  const studentById = new Map(students.map((student) => [student.id, student]));
  const rowsToUpdate = [];
  const rowsToAppend = [];
  for (const application of applications) {
    const student = studentById.get(application.studentId);
    if (!student) continue;
    const row = [student.studentId, student.name, student.email, student.department, student.cgpa, task.driveId, task.id, new Date().toISOString()];
    const existing = existingRows.get(`${student.studentId}|${task.driveId}`);
    if (existing) rowsToUpdate.push({ range: `'${title.replace(/'/g, "''")}'!A${existing}:H${existing}`, values: [row] });
    else rowsToAppend.push(row);
  }
  if (rowsToUpdate.length) {
    await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: 'RAW', data: rowsToUpdate } });
  }
  if (rowsToAppend.length) {
    const newValues = values.length ? rowsToAppend : [['Student ID', 'Name', 'Email', 'Department', 'CGPA', 'Drive ID', 'Task ID', 'Approved At'], ...rowsToAppend];
    await sheets.spreadsheets.values.append({ spreadsheetId, range, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: newValues } });
  }
  await logTool({ taskId: task.id, actorId: actor.id, action: 'updated approved spreadsheet rows', toolName: 'updateGoogleSheet', status: 'SUCCEEDED', inputSummary: `${applications.length} human-approved application(s)`, outputSummary: `${rowsToUpdate.length} updated; ${rowsToAppend.length} inserted` });
  return { status: 'SUCCEEDED', updated: rowsToUpdate.length, inserted: rowsToAppend.length };
}
