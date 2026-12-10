import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { create, find, findByUnique, isDemoMode, list, update } from '../services/store.js';
import { executeTool } from '../tools/index.js';
import { asyncRoute, sendData, validate, HttpError } from '../utils/http.js';
import { emailPreviewSchema, emailTemplateSchema } from '../utils/schemas.js';

const router = Router();
router.use(authenticate, authorize('ADMIN', 'COORDINATOR'));

router.get('/', asyncRoute(async (req, res) => {
  const taskId = typeof req.query.taskId === 'string' ? req.query.taskId : undefined;
  const emails = await list('emails', taskId ? { taskId } : {});
  sendData(res, { items: emails, total: emails.length });
}));

router.post('/preview', validate(emailPreviewSchema), asyncRoute(async (req, res) => {
  const { taskId, applicationIds, subject, message } = req.validated.body;
  if (!taskId) throw new HttpError(400, 'Select an agent task for the approved shortlist.', 'TASK_REQUIRED');
  const task = await find('tasks', taskId);
  if (!task) throw new HttpError(404, 'Agent task not found.', 'TASK_NOT_FOUND');
  const previews = [];
  for (const applicationId of applicationIds) {
    const result = await executeTool('sendStudentEmail', {
      taskId,
      applicationId,
      actorId: req.user.id,
      actorRole: req.user.role,
      preview: true,
      subject,
      message,
    });
    previews.push({ applicationId, ...result });
  }
  sendData(res, { items: previews, demoMode: isDemoMode() });
}));

router.post('/send', validate(emailPreviewSchema), asyncRoute(async (req, res) => {
  const { taskId, applicationIds, subject, message } = req.validated.body;
  if (!taskId) throw new HttpError(400, 'Select an agent task for the approved shortlist.', 'TASK_REQUIRED');
  const task = await find('tasks', taskId);
  if (!task) throw new HttpError(404, 'Agent task not found.', 'TASK_NOT_FOUND');
  const results = [];
  for (const applicationId of applicationIds) {
    const result = await executeTool('sendStudentEmail', {
      taskId,
      applicationId,
      actorId: req.user.id,
      actorRole: req.user.role,
      subject,
      message,
    });
    results.push({ applicationId, ...result });
  }
  sendData(res, { items: results });
}));

router.get('/templates', asyncRoute(async (_req, res) => {
  const templates = await list('emailTemplates');
  sendData(res, { items: templates, total: templates.length });
}));

router.post('/templates', validate(emailTemplateSchema), asyncRoute(async (req, res) => {
  const existing = await findByUnique('emailTemplates', 'name', req.validated.body.name);
  const template = existing
    ? await update('emailTemplates', existing.id, { ...req.validated.body, createdBy: req.user.id })
    : await create('emailTemplates', { ...req.validated.body, createdBy: req.user.id });
  sendData(res, template, existing ? 200 : 201);
}));

export default router;
