import { Router } from 'express';
import { checkDatabase, isDemoMode } from '../services/store.js';

const router = Router();

router.get('/health', async (_req, res, next) => {
  try {
    const { database, mode } = await checkDatabase();
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        service: 'PlaceMate API',
        database,
        storageMode: mode,
        demoMode: isDemoMode(),
        integrations: {
          geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
          sheetsConfigured: Boolean(process.env.GOOGLE_SHEETS_SPREADSHEET_ID && process.env.GOOGLE_CLIENT_EMAIL && process.env.GOOGLE_PRIVATE_KEY),
          gmailConfigured: Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN && process.env.GMAIL_SENDER),
        },
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
