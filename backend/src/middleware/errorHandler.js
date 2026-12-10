import { HttpError } from '../utils/http.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'The requested API route was not found.' },
  });
}

export function errorHandler(error, _req, res, _next) {
  const status = error.code === 'LIMIT_FILE_SIZE'
    ? 413
    : error.code === 'P2002'
      ? 409
      : error instanceof HttpError && Number.isInteger(error.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 500;

  if (status === 500) {
    console.error('Unhandled API error:', error);
  }

  const safeCode = error.code === 'LIMIT_FILE_SIZE'
    ? 'UPLOAD_TOO_LARGE'
    : error.code === 'P2002'
      ? 'DUPLICATE_RECORD'
      : status === 500
        ? 'INTERNAL_SERVER_ERROR'
        : error.code ?? 'REQUEST_ERROR';
  const safeMessage = error.code === 'LIMIT_FILE_SIZE'
    ? 'The uploaded file exceeds the configured size limit.'
    : error.code === 'P2002'
      ? 'A record with the supplied unique value already exists.'
      : error.code === 'P2025'
        ? 'The requested record no longer exists.'
      : status === 500
        ? 'An unexpected server error occurred.'
        : error.message;
  res.status(status).json({
    success: false,
    error: {
      code: safeCode,
      message: safeMessage,
    },
  });
}
