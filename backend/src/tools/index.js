import { z } from 'zod';
import { analyzeResume } from './analyzeResume.js';
import { checkEligibility } from './checkEligibility.js';
import { generatePlacementReport } from './generatePlacementReport.js';
import { readResumePDF } from './readResumePDF.js';
import { readStudentCSV } from './readStudentCSV.js';
import { sendStudentEmail } from './sendStudentEmail.js';
import { updateGoogleSheet } from './updateGoogleSheet.js';
import { find } from '../services/store.js';
import { HttpError } from '../utils/http.js';
import { resumeDataSchema } from '../utils/schemas.js';

const actorSchema = z.object({
  actorId: z.string().min(1),
  actorRole: z.enum(['ADMIN', 'COORDINATOR']),
});
const csvSchema = actorSchema.extend({ csvBase64: z.string().min(4).max(15_000_000) });
const pdfSchema = actorSchema.extend({ pdfBase64: z.string().min(8).max(15_000_000) });
const resumeTextSchema = actorSchema.extend({ text: z.string().min(20).max(100000) });
const eligibilitySchema = actorSchema.extend({
  student: z.object({ cgpa: z.number(), activeBacklogs: z.number().int(), department: z.string() }),
  drive: z.object({ minimumCgpa: z.number(), maximumActiveBacklogs: z.number().int(), allowedDepartments: z.array(z.string()) }),
});
const taskToolSchema = actorSchema.extend({ taskId: z.string().min(1) });
const emailSchema = taskToolSchema.extend({
  applicationId: z.string().min(1),
  preview: z.boolean().optional(),
  subject: z.string().max(160).optional(),
  message: z.string().max(2000).optional(),
});
const objectResult = z.record(z.string(), z.unknown());
const arrayResult = z.object({
  rows: z.array(z.record(z.string(), z.unknown())),
  errors: z.array(z.object({ row: z.number(), message: z.string() })),
  totalRows: z.number(),
});
const pdfResult = z.object({ text: z.string(), pages: z.number(), characterCount: z.number() });
const eligibilityResult = z.object({ eligible: z.boolean(), reasons: z.array(z.string()) });

const registry = new Map([
  ['readStudentCSV', {
    input: csvSchema,
    output: arrayResult,
    execute: ({ csvBase64, actorId, actorRole }) => readStudentCSV({ buffer: Buffer.from(csvBase64, 'base64'), actor: { id: actorId, role: actorRole } }),
  }],
  ['readResumePDF', {
    input: pdfSchema,
    output: pdfResult,
    execute: ({ pdfBase64, actorId, actorRole }) => readResumePDF({ buffer: Buffer.from(pdfBase64, 'base64'), actor: { id: actorId, role: actorRole } }),
  }],
  ['analyzeResume', {
    input: resumeTextSchema,
    output: resumeDataSchema,
    execute: ({ text, actorId, actorRole }) => analyzeResume({ text, actor: { id: actorId, role: actorRole } }),
  }],
  ['checkEligibility', {
    input: eligibilitySchema,
    output: eligibilityResult,
    execute: ({ student, drive, actorId, actorRole }) => checkEligibility({ student, drive, actor: { id: actorId, role: actorRole } }),
  }],
  ['updateGoogleSheet', {
    input: taskToolSchema,
    output: objectResult,
    execute: async ({ taskId, actorId, actorRole }) => {
      const task = await find('tasks', taskId);
      if (!task) throw new HttpError(404, 'The requested agent task was not found.', 'TASK_NOT_FOUND');
      return updateGoogleSheet({ task, actor: { id: actorId, role: actorRole } });
    },
  }],
  ['sendStudentEmail', {
    input: emailSchema,
    output: objectResult,
    execute: async ({ taskId, applicationId, actorId, actorRole, preview, subject, message }) => {
      const task = await find('tasks', taskId);
      if (!task) throw new HttpError(404, 'The requested agent task was not found.', 'TASK_NOT_FOUND');
      return sendStudentEmail({
        task,
        applicationId,
        actor: { id: actorId, role: actorRole },
        preview,
        subjectOverride: subject,
        messageOverride: message,
      });
    },
  }],
  ['generatePlacementReport', {
    input: taskToolSchema,
    output: objectResult,
    execute: ({ taskId, actorId, actorRole }) => generatePlacementReport({ taskId, actor: { id: actorId, role: actorRole } }),
  }],
]);

export async function executeTool(name, input) {
  const definition = registry.get(name);
  if (!definition) throw new HttpError(404, `Tool ${name} is not registered.`, 'TOOL_NOT_FOUND');
  const validatedInput = definition.input.parse(input);
  const result = await definition.execute(validatedInput);
  return definition.output.parse(result);
}

export const availableToolNames = [...registry.keys()];
