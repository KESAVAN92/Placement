import { z } from 'zod';
import { logTool } from '../services/audit.js';
import { HttpError } from '../utils/http.js';

const inputSchema = z.object({
  student: z.object({
    cgpa: z.number().min(0).max(10),
    activeBacklogs: z.number().int().min(0),
    department: z.string().min(1),
  }),
  drive: z.object({
    minimumCgpa: z.number().min(0).max(10),
    maximumActiveBacklogs: z.number().int().min(0),
    allowedDepartments: z.array(z.string()),
  }),
});

export function evaluateEligibility({ student, drive }) {
  const parsed = inputSchema.safeParse({ student, drive });
  if (!parsed.success) throw new HttpError(400, 'Student or placement eligibility rules are invalid.', 'INVALID_ELIGIBILITY_INPUT');

  const reasons = [];
  if (student.cgpa < drive.minimumCgpa) reasons.push(`CGPA ${student.cgpa.toFixed(2)} is below the minimum ${drive.minimumCgpa.toFixed(2)}.`);
  if (student.activeBacklogs > drive.maximumActiveBacklogs) reasons.push(`${student.activeBacklogs} active backlog(s) exceeds the allowed ${drive.maximumActiveBacklogs}.`);
  const departments = drive.allowedDepartments.map((department) => department.trim().toLowerCase());
  if (!departments.includes(student.department.trim().toLowerCase())) reasons.push(`${student.department} is not an allowed department.`);
  return { eligible: reasons.length === 0, reasons };
}

export async function checkEligibility({ student, drive, actor, taskId = null }) {
  if (!actor?.id) throw new HttpError(403, 'An authenticated coordinator is required to screen applications.', 'TOOL_PERMISSION_DENIED');
  const result = evaluateEligibility({ student, drive });
  await logTool({ taskId, actorId: actor.id, action: 'screened placement eligibility', toolName: 'checkEligibility', status: 'SUCCEEDED', inputSummary: 'Applied configured CGPA, backlog, and department rules', outputSummary: result.eligible ? 'Eligible under deterministic rules' : `${result.reasons.length} eligibility rule(s) failed` });
  return result;
}
