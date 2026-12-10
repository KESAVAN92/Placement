import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { logTool } from '../services/audit.js';
import { HttpError } from '../utils/http.js';

const rowSchema = z.object({
  studentId: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  department: z.string().trim().min(2).max(80),
  cgpa: z.coerce.number().min(0).max(10),
  activeBacklogs: z.coerce.number().int().min(0).max(50).default(0),
  phone: z.string().trim().max(32).optional().default(''),
  degree: z.string().trim().max(80).optional().default('B.Tech'),
  skills: z.string().optional().default(''),
});

const aliases = {
  studentid: 'studentId',
  rollnumber: 'studentId',
  rollno: 'studentId',
  fullname: 'name',
  name: 'name',
  email: 'email',
  department: 'department',
  dept: 'department',
  cgpa: 'cgpa',
  activebacklogs: 'activeBacklogs',
  backlogs: 'activeBacklogs',
  phone: 'phone',
  degree: 'degree',
  skills: 'skills',
};

function normalizeHeader(value) {
  return String(value).toLowerCase().replace(/[^a-z]/g, '');
}

export async function readStudentCSV({ buffer, actor }) {
  if (!actor?.id) throw new HttpError(403, 'An authenticated user is required to read application data.', 'TOOL_PERMISSION_DENIED');
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    throw new HttpError(400, 'CSV file is empty or exceeds the 10 MB limit.', 'INVALID_CSV');
  }
  const text = buffer.toString('utf8');
  if (text.includes('\u0000')) throw new HttpError(400, 'The uploaded file is not valid CSV text.', 'INVALID_CSV');
  let records;
  try {
    records = parse(text, { columns: (headers) => headers.map((header) => aliases[normalizeHeader(header)] ?? normalizeHeader(header)), bom: true, skip_empty_lines: true, trim: true, relax_column_count: false, max_record_size: 10000 });
  } catch {
    throw new HttpError(400, 'Could not parse the CSV file. Check its headers and rows.', 'INVALID_CSV');
  }
  const rows = [];
  const errors = [];
  records.forEach((record, index) => {
    const parsed = rowSchema.safeParse(record);
    if (!parsed.success) {
      errors.push({ row: index + 2, message: parsed.error.issues.map((issue) => `${issue.path[0]}: ${issue.message}`).join('; ') });
      return;
    }
    rows.push({
      ...parsed.data,
      skills: parsed.data.skills.split(/[;,|]/).map((skill) => skill.trim()).filter(Boolean),
      projects: [],
      certifications: [],
      experience: [],
    });
  });
  await logTool({ actorId: actor.id, action: 'validated CSV upload', toolName: 'readStudentCSV', status: 'SUCCEEDED', inputSummary: `CSV file with ${records.length} data rows`, outputSummary: `${rows.length} valid rows; ${errors.length} invalid rows` });
  return { rows, errors, totalRows: records.length };
}
