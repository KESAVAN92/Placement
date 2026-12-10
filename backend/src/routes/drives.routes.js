import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { create, find, list, remove, update } from '../services/store.js';
import { asyncRoute, sendData, validate, HttpError } from '../utils/http.js';
import { driveSchema } from '../utils/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncRoute(async (_req, res) => {
  const drives = await list('drives');
  sendData(res, { items: drives, total: drives.length });
}));

router.post('/', authorize('ADMIN', 'COORDINATOR'), validate(driveSchema), asyncRoute(async (req, res) => {
  const drive = await create('drives', req.validated.body);
  await audit({ actorId: req.user.id, action: 'placement_drive_created', entityType: 'PlacementDrive', entityId: drive.id });
  sendData(res, drive, 201);
}));

router.put('/:id', authorize('ADMIN', 'COORDINATOR'), validate(driveSchema), asyncRoute(async (req, res) => {
  if (!await find('drives', req.params.id)) throw new HttpError(404, 'Placement drive not found.', 'DRIVE_NOT_FOUND');
  const drive = await update('drives', req.params.id, req.validated.body);
  await audit({ actorId: req.user.id, action: 'placement_drive_updated', entityType: 'PlacementDrive', entityId: drive.id });
  sendData(res, drive);
}));

router.delete('/:id', authorize('ADMIN'), asyncRoute(async (req, res) => {
  const drive = await find('drives', req.params.id);
  if (!drive) throw new HttpError(404, 'Placement drive not found.', 'DRIVE_NOT_FOUND');
  const tasks = await list('tasks', { driveId: drive.id, status: { in: ['PENDING', 'RUNNING', 'WAITING_FOR_APPROVAL'] } });
  if (tasks.length) throw new HttpError(409, 'This drive has active agent tasks and cannot be deleted.', 'DRIVE_HAS_ACTIVE_TASKS');
  await remove('drives', drive.id);
  await audit({ actorId: req.user.id, action: 'placement_drive_deleted', entityType: 'PlacementDrive', entityId: drive.id });
  sendData(res, { id: drive.id });
}));

export default router;
