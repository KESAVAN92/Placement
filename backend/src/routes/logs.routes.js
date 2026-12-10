import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { list } from '../services/store.js';
import { asyncRoute, sendData } from '../utils/http.js';

const router = Router();
router.use(authenticate, authorize('ADMIN', 'COORDINATOR'));

router.get('/', asyncRoute(async (req, res) => {
  const where = {};
  if (typeof req.query.taskId === 'string') where.taskId = req.query.taskId;
  const [toolLogs, auditLogs] = await Promise.all([list('logs', where), list('audit')]);
  const auditItems = auditLogs
    .filter((entry) => !req.query.taskId || entry.entityId === req.query.taskId)
    .map((entry) => ({
      id: entry.id,
      taskId: entry.entityType === 'AgentTask' ? entry.entityId : null,
      action: entry.action,
      toolName: 'Audit',
      status: 'RECORDED',
      inputSummary: 'Authorized coordinator action',
      outputSummary: entry.entityType,
      errorDetails: null,
      createdAt: entry.createdAt,
    }));
  const items = [...toolLogs, ...auditItems].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 500);
  sendData(res, { items, total: items.length });
}));

export default router;
