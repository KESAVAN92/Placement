import multer from 'multer';
import { HttpError } from '../utils/http.js';

const maxBytes = Number(process.env.MAX_UPLOAD_BYTES) || 10 * 1024 * 1024;
const allowedTypes = new Set(['text/csv', 'application/vnd.ms-excel', 'application/pdf', 'application/octet-stream']);

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files: 1, fields: 10 },
  fileFilter(_req, file, callback) {
    const extension = file.originalname.toLowerCase().split('.').pop();
    const validExtension = extension === 'pdf' || extension === 'csv';
    if (!validExtension || !allowedTypes.has(file.mimetype)) {
      return callback(new HttpError(415, 'Upload a CSV or PDF file only.', 'UNSUPPORTED_FILE_TYPE'));
    }
    return callback(null, true);
  },
});

export function requireFile(req, _res, next) {
  if (!req.file) return next(new HttpError(400, 'Choose a file to upload.', 'FILE_REQUIRED'));
  next();
}
