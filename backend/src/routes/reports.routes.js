import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { list } from '../services/store.js';
import { asyncRoute, sendData } from '../utils/http.js';

const router = Router();
router.use(authenticate, authorize('ADMIN', 'COORDINATOR'));

router.get('/summary', asyncRoute(async (_req, res) => {
  const [students, applications, drives, approvals, emails, tasks, logs] = await Promise.all([
    list('students'),
    list('applications'),
    list('drives'),
    list('approvals'),
    list('emails'),
    list('tasks'),
    list('logs'),
  ]);
  const byStatus = (items, status) => items.filter((item) => item.status === status).length;
  const driveStats = drives.map((drive) => {
    const driveApplications = applications.filter((application) => application.driveId === drive.id);
    return {
      id: drive.id,
      company: drive.company,
      role: drive.role,
      total: driveApplications.length,
      eligible: driveApplications.filter((application) => ['ELIGIBLE', 'APPROVED', 'REJECTED'].includes(application.status)).length,
      ineligible: byStatus(driveApplications, 'INELIGIBLE'),
      approved: byStatus(driveApplications, 'APPROVED'),
    };
  });
  const completedTasks = tasks.filter((task) => task.status === 'COMPLETED' && task.startedAt && task.completedAt);
  const automatedDurationMs = completedTasks.reduce((sum, task) =>
    sum + Math.max(0, new Date(task.completedAt).getTime() - new Date(task.startedAt).getTime()), 0);
  const recentActivity = logs.slice(0, 8).map(({ id, action, toolName, status, createdAt }) => ({ id, action, toolName, status, createdAt }));
  sendData(res, {
    mode: process.env.DEMO_MODE === 'false' ? 'live' : 'demo',
    totals: {
      students: students.length,
      applications: applications.length,
      eligible: applications.filter((application) => ['ELIGIBLE', 'APPROVED', 'REJECTED'].includes(application.status)).length,
      ineligible: byStatus(applications, 'INELIGIBLE'),
      pendingApprovals: byStatus(approvals, 'PENDING'),
      emailsSent: byStatus(emails, 'SENT'),
      emailsSimulated: byStatus(emails, 'SIMULATED'),
      agentTasksRunning: tasks.filter((task) => ['PENDING', 'RUNNING', 'WAITING_FOR_APPROVAL'].includes(task.status)).length,
    },
    applicationsByStatus: ['PENDING', 'ELIGIBLE', 'INELIGIBLE', 'APPROVED', 'REJECTED'].map((status) => ({ status, count: byStatus(applications, status) })),
    driveStats,
    recentActivity,
    processing: {
      completedTasks: completedTasks.length,
      automatedDurationMs,
      manualMinutesEstimated: Math.round(applications.length * 5),
      automatedMinutes: Math.round(automatedDurationMs / 60000 * 10) / 10,
      minutesSavedEstimated: Math.max(0, Math.round(applications.length * 5 - automatedDurationMs / 60000)),
    },
  });
}));

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

router.get('/export', asyncRoute(async (_req, res) => {
  const [drives, tasks, applications, approvals, emails] = await Promise.all([
    list('drives'),
    list('tasks'),
    list('applications'),
    list('approvals'),
    list('emails'),
  ]);
  const headers = ['Company', 'Role', 'Applications', 'Eligible', 'Ineligible', 'Approved', 'Rejected', 'Emails sent', 'Emails simulated', 'Emails failed', 'Processing seconds', 'Manual minutes estimated'];
  const rows = drives.map((drive) => {
    const driveApplications = applications.filter((application) => application.driveId === drive.id);
    const driveTasks = tasks.filter((task) => task.driveId === drive.id);
    const taskIds = new Set(driveTasks.map((task) => task.id));
    const driveApprovals = approvals.filter((approval) => taskIds.has(approval.taskId));
    const driveEmails = emails.filter((email) => taskIds.has(email.taskId));
    const durations = driveTasks.reduce((sum, task) => {
      if (!task.startedAt || !task.completedAt) return sum;
      return sum + Math.max(0, new Date(task.completedAt).getTime() - new Date(task.startedAt).getTime());
    }, 0);
    return [
      drive.company,
      drive.role,
      driveApplications.length,
      driveApplications.filter((application) => ['ELIGIBLE', 'APPROVED', 'REJECTED'].includes(application.status)).length,
      driveApplications.filter((application) => application.status === 'INELIGIBLE').length,
      driveApprovals.filter((approval) => approval.status === 'APPROVED').length,
      driveApprovals.filter((approval) => approval.status === 'REJECTED').length,
      driveEmails.filter((email) => email.status === 'SENT').length,
      driveEmails.filter((email) => email.status === 'SIMULATED').length,
      driveEmails.filter((email) => email.status === 'FAILED').length,
      (durations / 1000).toFixed(1),
      driveApplications.length * 5,
    ];
  });
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="placemate-placement-report.csv"');
  res.status(200).send(`\uFEFF${csv}`);
}));

export default router;
