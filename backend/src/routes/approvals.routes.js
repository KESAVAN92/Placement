import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { find, list, updateIf } from '../services/store.js';
import { resumePlacementTask, markTaskFailed } from '../agents/placementGraph.js';
import { asyncRoute, sendData, validate, HttpError } from '../utils/http.js';
import { approvalSchema } from '../utils/schemas.js';

const router = Router();
router.use(authenticate, authorize('ADMIN', 'COORDINATOR'));

async function approvalView(approval) {
  const [application, task] = await Promise.all([
    find('applications', approval.applicationId),
    find('tasks', approval.taskId),
  ]);
  if (!application) return null;
  const [student, drive] = await Promise.all([
    find('students', application.studentId),
    find('drives', application.driveId),
  ]);
  if (!student || !drive) return null;
  const { resumePath, ...safeStudent } = student;
  return { ...approval, application: { ...application, student: { ...safeStudent, hasResume: Boolean(resumePath) }, drive }, task: task ? { id: task.id, status: task.status, currentStep: task.currentStep } : null };
}

async function applyDecision(approvalId, user, status, notes) {
  const approval = await find('approvals', approvalId);
  if (!approval) throw new HttpError(404, 'Approval item not found.', 'APPROVAL_NOT_FOUND');
  if (approval.status !== 'PENDING') throw new HttpError(409, 'This candidate decision has already been recorded.', 'APPROVAL_ALREADY_REVIEWED');
  const decided = await updateIf('approvals', approval.id, { status: 'PENDING' }, {
    status,
    notes: notes ?? null,
    reviewerId: user.id,
    reviewedAt: new Date(),
  });
  if (!decided) throw new HttpError(409, 'This candidate decision has already been recorded.', 'APPROVAL_ALREADY_REVIEWED');
  await audit({ actorId: user.id, action: status === 'APPROVED' ? 'candidate_approved' : 'candidate_rejected', entityType: 'Approval', entityId: approval.id, details: { status } });
  return decided;
}

async function resumeIfComplete(taskId, user) {
  const task = await find('tasks', taskId);
  if (!task || task.status !== 'WAITING_FOR_APPROVAL') return;
  const approvals = await list('approvals', { taskId });
  if (!approvals.length || approvals.some((approval) => approval.status === 'PENDING')) return;
  try {
    await resumePlacementTask(task, user);
  } catch (error) {
    await markTaskFailed(taskId, error);
    throw error;
  }
}

router.get('/', asyncRoute(async (_req, res) => {
  const approvals = await list('approvals', { status: 'PENDING' });
  const items = (await Promise.all(approvals.map(approvalView))).filter(Boolean);
  sendData(res, { items, total: items.length });
}));

router.post('/:id/approve', validate(approvalSchema), asyncRoute(async (req, res) => {
  const approval = await applyDecision(req.params.id, req.user, 'APPROVED', req.validated.body.notes);
  await resumeIfComplete(approval.taskId, req.user);
  sendData(res, { approval: await approvalView(await find('approvals', approval.id)), task: await find('tasks', approval.taskId) });
}));

router.post('/:id/reject', validate(approvalSchema), asyncRoute(async (req, res) => {
  const approval = await applyDecision(req.params.id, req.user, 'REJECTED', req.validated.body.notes);
  await resumeIfComplete(approval.taskId, req.user);
  sendData(res, { approval: await approvalView(await find('approvals', approval.id)), task: await find('tasks', approval.taskId) });
}));

router.post('/bulk-approve', validate(approvalSchema.extend({ ids: z.array(z.string()).min(1).max(200) })), asyncRoute(async (req, res) => {
  const { ids, notes } = req.validated.body;
  const approved = [];
  for (const id of ids) approved.push(await applyDecision(id, req.user, 'APPROVED', notes));
  for (const taskId of [...new Set(approved.map((approval) => approval.taskId))]) await resumeIfComplete(taskId, req.user);
  sendData(res, { updated: approved.length });
}));

export default router;
