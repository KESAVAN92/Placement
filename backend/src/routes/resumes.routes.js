import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { requireFile, upload } from '../middleware/uploads.js';
import { audit } from '../services/audit.js';
import { storePaths, find, update } from '../services/store.js';
import { analyzeResume } from '../tools/analyzeResume.js';
import { readResumePDF } from '../tools/readResumePDF.js';
import { asyncRoute, sendData, HttpError } from '../utils/http.js';

const router = Router();
router.use(authenticate, authorize('ADMIN', 'COORDINATOR'));

router.post('/analyze', upload.single('file'), requireFile, asyncRoute(async (req, res) => {
  if (!req.file.originalname.toLowerCase().endsWith('.pdf')) throw new HttpError(415, 'Upload a PDF resume for analysis.', 'UNSUPPORTED_FILE_TYPE');
  const parsed = await readResumePDF({ buffer: req.file.buffer, actor: req.user });
  const extracted = await analyzeResume({ text: parsed.text, actor: req.user });
  let attachedToStudent = false;
  if (req.body.studentId) {
    const student = await find('students', String(req.body.studentId));
    if (!student) throw new HttpError(404, 'Student not found for resume attachment.', 'STUDENT_NOT_FOUND');
    await mkdir(storePaths.uploads, { recursive: true });
    const filename = `${randomUUID()}.pdf`;
    const privatePath = join(storePaths.uploads, filename);
    await writeFile(privatePath, req.file.buffer, { mode: 0o600, flag: 'wx' });
    try {
      await update('students', student.id, { resumePath: filename });
    } catch (error) {
      await unlink(privatePath).catch(() => {});
      throw error;
    }
    attachedToStudent = true;
  }
  await audit({ actorId: req.user.id, action: 'resume_analyzed', entityType: 'Resume', details: { attachedToStudent, pages: parsed.pages } });
  sendData(res, { extracted, source: 'gemini', attachedToStudent });
}));

export default router;
