import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { requireFile, upload } from '../middleware/uploads.js';
import { audit } from '../services/audit.js';
import { create, find, findByUnique, list, update } from '../services/store.js';
import { readStudentCSV } from '../tools/readStudentCSV.js';
import { asyncRoute, sendData, HttpError } from '../utils/http.js';

const router = Router();
router.use(authenticate);

function safeStudent(student) {
  const { resumePath, ...publicRecord } = student;
  return { ...publicRecord, hasResume: Boolean(resumePath) };
}

router.get('/', asyncRoute(async (req, res) => {
  const allStudents = await list('students');
  const query = String(req.query.q ?? '').trim().toLowerCase();
  const department = String(req.query.department ?? '').trim().toLowerCase();
  const result = allStudents.filter((student) =>
    (!query || `${student.name} ${student.studentId} ${student.email}`.toLowerCase().includes(query))
    && (!department || student.department.toLowerCase() === department),
  );
  sendData(res, { items: result.map(safeStudent), total: result.length });
}));

router.post('/upload', authorize('ADMIN', 'COORDINATOR'), upload.single('file'), requireFile, asyncRoute(async (req, res) => {
  if (!req.file.originalname.toLowerCase().endsWith('.csv')) throw new HttpError(415, 'Upload a CSV file for student import.', 'UNSUPPORTED_FILE_TYPE');
  const parsed = await readStudentCSV({ buffer: req.file.buffer, actor: req.user });
  let inserted = 0;
  let updated = 0;
  let duplicateRows = 0;
  const rowErrors = [...parsed.errors];

  for (const [index, row] of parsed.rows.entries()) {
    const byId = await findByUnique('students', 'studentId', row.studentId);
    const byEmail = await findByUnique('students', 'email', row.email);
    if (byId && byEmail && byId.id !== byEmail.id) {
      duplicateRows += 1;
      rowErrors.push({ row: index + 2, message: 'Student ID and email already belong to different records.' });
      continue;
    }
    const existing = byId ?? byEmail;
    if (existing) {
      await update('students', existing.id, row);
      updated += 1;
    } else {
      await create('students', row);
      inserted += 1;
    }
  }
  await audit({ actorId: req.user.id, action: 'students_csv_imported', entityType: 'StudentImport', details: { inserted, updated, duplicates: duplicateRows, invalidRows: rowErrors.length } });
  sendData(res, { inserted, updated, duplicates: duplicateRows, invalidRows: rowErrors.length, errors: rowErrors }, 201);
}));

router.get('/:id', asyncRoute(async (req, res) => {
  const student = await find('students', req.params.id);
  if (!student) throw new HttpError(404, 'Student not found.', 'STUDENT_NOT_FOUND');
  const applications = await list('applications', { studentId: student.id });
  const drives = await list('drives');
  const driveById = new Map(drives.map((drive) => [drive.id, drive]));
  sendData(res, {
    ...safeStudent(student),
    applications: applications.map((application) => ({ ...application, drive: driveById.get(application.driveId) ?? null })),
  });
}));

export default router;
