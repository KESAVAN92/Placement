import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { audit, logTool } from '../services/audit.js';
import { create, find, list, update } from '../services/store.js';
import { markTaskFailed, resumePlacementTask, runPlacementTask } from '../agents/placementGraph.js';
import { asyncRoute, sendData, validate, HttpError } from '../utils/http.js';
import { agentTaskSchema } from '../utils/schemas.js';

const router = Router();
router.use(authenticate, authorize('ADMIN', 'COORDINATOR'));

function publicTask(task, drive = null) {
  return {
    id: task.id,
    driveId: task.driveId,
    drive,
    instruction: task.instruction,
    status: task.status,
    currentStep: task.currentStep,
    state: task.state,
    summary: task.summary,
    startedAt: task.startedAt,
    completedAt: task.completedAt,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

async function executeInBackground(task, user) {
  try {
    await update('tasks', task.id, { status: 'RUNNING', currentStep: 'Starting placement workflow', startedAt: new Date() });
    await runPlacementTask(task, user);
  } catch (error) {
    await markTaskFailed(task.id, error);
  }
}

router.post('/start', validate(agentTaskSchema), asyncRoute(async (req, res) => {
  const { driveId, instruction } = req.validated.body;
  const drive = await find('drives', driveId);
  if (!drive) throw new HttpError(404, 'Select an existing placement drive.', 'DRIVE_NOT_FOUND');
  if (drive.status !== 'OPEN') throw new HttpError(409, 'Only open placement drives can be screened.', 'DRIVE_NOT_OPEN');
  const applications = await list('applications', { driveId });
  if (!applications.length) throw new HttpError(409, 'This placement drive has no applications to process yet.', 'NO_APPLICATIONS');

  const task = await create('tasks', {
    ownerId: req.user.id,
    driveId,
    instruction,
    status: 'PENDING',
    currentStep: 'Queued',
    state: { currentStep: 'Queued', applicationCount: applications.length },
    summary: null,
    startedAt: null,
    completedAt: null,
  });
  await audit({ actorId: req.user.id, action: 'agent_task_started', entityType: 'AgentTask', entityId: task.id, details: { applicationCount: applications.length } });
  setImmediate(() => executeInBackground(task, req.user));
  sendData(res, publicTask(task, { company: drive.company, role: drive.role }), 202);
}));

router.get('/tasks', asyncRoute(async (_req, res) => {
  const tasks = await list('tasks');
  const drives = await list('drives');
  const driveById = new Map(drives.map((drive) => [drive.id, { id: drive.id, company: drive.company, role: drive.role }]));
  sendData(res, { items: tasks.map((task) => publicTask(task, driveById.get(task.driveId) ?? null)), total: tasks.length });
}));

router.get('/tasks/:id', asyncRoute(async (req, res) => {
  const task = await find('tasks', req.params.id);
  if (!task) throw new HttpError(404, 'Agent task not found.', 'TASK_NOT_FOUND');
  const drive = await find('drives', task.driveId);
  const [logs, approvals] = await Promise.all([
    list('logs', { taskId: task.id }),
    list('approvals', { taskId: task.id }),
  ]);
  sendData(res, { ...publicTask(task, drive ? { id: drive.id, company: drive.company, role: drive.role } : null), logs, approvals });
}));

router.post('/tasks/:id/resume', asyncRoute(async (req, res) => {
  const task = await find('tasks', req.params.id);
  if (!task) throw new HttpError(404, 'Agent task not found.', 'TASK_NOT_FOUND');
  if (task.status !== 'WAITING_FOR_APPROVAL') throw new HttpError(409, 'This task is not waiting for coordinator approval.', 'TASK_NOT_WAITING');
  const approvals = await list('approvals', { taskId: task.id });
  if (approvals.some((approval) => approval.status === 'PENDING')) throw new HttpError(409, 'Review every candidate before resuming the agent.', 'APPROVALS_PENDING');
  await logTool({ taskId: task.id, actorId: req.user.id, action: 'coordinator resumed approved task', toolName: 'resumeAgentTask', status: 'SUCCEEDED', inputSummary: 'All shortlist decisions have been recorded', outputSummary: 'Resuming the saved LangGraph checkpoint' });
  try {
    await resumePlacementTask(task, req.user);
  } catch (error) {
    await markTaskFailed(task.id, error);
    throw error;
  }
  await audit({ actorId: req.user.id, action: 'agent_task_resumed', entityType: 'AgentTask', entityId: task.id });
  sendData(res, publicTask(await find('tasks', task.id), { company: (await find('drives', task.driveId))?.company }));
}));

export default router;
