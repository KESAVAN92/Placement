import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { requireFile, upload } from '../middleware/uploads.js';
import { audit } from '../services/audit.js';
import { create, find, findByUnique, list, update } from '../services/store.js';
import { readStudentCSV } from '../tools/readStudentCSV.js';
import { asyncRoute, sendData, HttpError } from '../utils/http.js';

const router = Router();
router.use(authenticate);

async function joinedApplication(application) {
  const [student, drive] = await Promise.all([
    find('students', application.studentId),
    find('drives', application.driveId),
  ]);
  if (!student || !drive) return null;
  const { resumePath, ...safeStudent } = student;
  return { ...application, student: { ...safeStudent, hasResume: Boolean(resumePath) }, drive };
}

router.get('/', asyncRoute(async (req, res) => {
  const where = {};
  if (typeof req.query.driveId === 'string') where.driveId = req.query.driveId;
  if (typeof req.query.status === 'string') where.status = req.query.status.toUpperCase();
  const applications = await list('applications', where);
  const query = String(req.query.q ?? '').trim().toLowerCase();
  const joined = (await Promise.all(applications.map(joinedApplication))).filter(Boolean)
    .filter((application) => !query || `${application.student.name} ${application.student.studentId} ${application.student.email}`.toLowerCase().includes(query));
  sendData(res, { items: joined, total: joined.length });
}));

router.post('/upload', authorize('ADMIN', 'COORDINATOR'), upload.single('file'), requireFile, asyncRoute(async (req, res) => {
  if (!req.file.originalname.toLowerCase().endsWith('.csv')) throw new HttpError(415, 'Upload a CSV file for application import.', 'UNSUPPORTED_FILE_TYPE');
  const driveId = String(req.body.driveId ?? '');
  const drive = await find('drives', driveId);
  if (!drive) throw new HttpError(400, 'Select an existing placement drive before importing applications.', 'DRIVE_REQUIRED');
  const parsed = await readStudentCSV({ buffer: req.file.buffer, actor: req.user });
  let createdApplications = 0;
  let duplicateApplications = 0;
  let studentsAdded = 0;
  const errors = [...parsed.errors];

  for (const [index, row] of parsed.rows.entries()) {
    const byId = await findByUnique('students', 'studentId', row.studentId);
    const byEmail = await findByUnique('students', 'email', row.email);
    if (byId && byEmail && byId.id !== byEmail.id) {
      errors.push({ row: index + 2, message: 'Student ID and email belong to different records.' });
      continue;
    }
    let student = byId ?? byEmail;
    if (!student) {
      student = await create('students', row);
      studentsAdded += 1;
    } else {
      student = await update('students', student.id, row);
    }
    const existing = (await list('applications', { studentId: student.id, driveId }))[0];
    if (existing) {
      duplicateApplications += 1;
      continue;
    }
    await create('applications', {
      studentId: student.id,
      driveId,
      status: 'PENDING',
      eligibilityReasons: [],
      source: 'csv-upload',
    });
    createdApplications += 1;
  }
  await audit({ actorId: req.user.id, action: 'applications_csv_imported', entityType: 'ApplicationImport', entityId: driveId, details: { createdApplications, duplicateApplications, studentsAdded, invalidRows: errors.length } });
  sendData(res, { createdApplications, duplicateApplications, studentsAdded, invalidRows: errors.length, errors }, 201);
}));

router.get('/:id', asyncRoute(async (req, res) => {
  const application = await find('applications', req.params.id);
  if (!application) throw new HttpError(404, 'Application not found.', 'APPLICATION_NOT_FOUND');
  sendData(res, await joinedApplication(application));
}));

export default router;
