import './config/env.js';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import agentRoutes from './routes/agent.routes.js';
import applicationsRoutes from './routes/applications.routes.js';
import approvalsRoutes from './routes/approvals.routes.js';
import authRoutes from './routes/auth.routes.js';
import drivesRoutes from './routes/drives.routes.js';
import emailsRoutes from './routes/emails.routes.js';
import healthRoutes from './routes/health.routes.js';
import logsRoutes from './routes/logs.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import resumesRoutes from './routes/resumes.routes.js';
import studentsRoutes from './routes/students.routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();
const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
}));
app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use('/api/auth', authRoutes);
app.use('/api', healthRoutes);
app.use('/api/students', studentsRoutes);
app.use('/api/drives', drivesRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/resumes', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false }), resumesRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/approvals', approvalsRoutes);
app.use('/api/emails', emailsRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/reports', reportsRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
