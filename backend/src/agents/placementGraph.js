import { Annotation, Command, END, START, StateGraph, interrupt } from '@langchain/langgraph';
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { z } from 'zod';
import { storePaths, find, list, update, create } from '../services/store.js';
import { logTool, audit } from '../services/audit.js';
import { executeTool } from '../tools/index.js';
import { studentSchema } from '../utils/schemas.js';
import { HttpError } from '../utils/http.js';

const AgentState = Annotation.Root({
  taskId: Annotation(),
  actorId: Annotation(),
  actorRole: Annotation(),
  driveId: Annotation(),
  instruction: Annotation(),
  applicationIds: Annotation({ reducer: (_current, next) => next, default: () => [] }),
  invalidApplicationIds: Annotation({ reducer: (_current, next) => next, default: () => [] }),
  eligibleApplicationIds: Annotation({ reducer: (_current, next) => next, default: () => [] }),
  report: Annotation({ reducer: (_current, next) => next, default: () => null }),
});

let graph;
let checkpointer;

function configFor(taskId) {
  return { configurable: { thread_id: taskId } };
}

async function setStep(state, currentStep, extra = {}) {
  const task = await update('tasks', state.taskId, {
    status: 'RUNNING',
    currentStep,
    state: {
      currentStep,
      applicationCount: state.applicationIds.length,
      eligibleCount: state.eligibleApplicationIds.length,
      ...extra,
    },
  });
  if (!task) throw new HttpError(404, 'The agent task no longer exists.', 'TASK_NOT_FOUND');
}

function actor(state) {
  return { id: state.actorId, role: state.actorRole };
}

async function understandTask(state) {
  await setStep(state, 'Understanding your request');
  const task = await find('tasks', state.taskId);
  const drive = await find('drives', state.driveId);
  if (!task || !drive) throw new HttpError(404, 'The placement task or drive could not be found.', 'TASK_CONTEXT_NOT_FOUND');

  let method = 'deterministic_task_intent';
  if (process.env.GEMINI_API_KEY) {
    const model = new ChatGoogleGenerativeAI({
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      temperature: 0,
      maxOutputTokens: 200,
    });
    const intentSchema = z.object({ operation: z.enum(['screen_placement_applications']) });
    const output = await model.withStructuredOutput(intentSchema).invoke([
      { role: 'system', content: 'Classify the coordinator request. The only allowed operation is screen_placement_applications. Never authorize external actions; a human approval gate is mandatory.' },
      { role: 'user', content: state.instruction },
    ]);
    intentSchema.parse(output);
    method = 'gemini_task_intent';
  } else if (!/(process|screen|analy[sz]e|shortlist|placement|application|candidate)/i.test(state.instruction)) {
    throw new HttpError(400, 'Describe a placement screening task, for example: “Process all applications and prepare a shortlist.”', 'TASK_INTENT_NOT_RECOGNIZED');
  }
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'understood placement screening request', toolName: 'UnderstandTask', status: 'SUCCEEDED', inputSummary: `Selected drive: ${drive.company} — ${drive.role}`, outputSummary: `Screen all drive applications using configured rules (${method})` });
  return {};
}

async function collectApplications(state) {
  await setStep(state, 'Collecting applications');
  const applications = await list('applications', { driveId: state.driveId });
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'collected drive applications', toolName: 'CollectApplications', status: 'SUCCEEDED', inputSummary: 'Selected placement drive', outputSummary: `${applications.length} application(s) loaded from storage` });
  return { applicationIds: applications.map((application) => application.id) };
}

async function extractResumeData(state) {
  await setStep(state, 'Extracting available resume data');
  const applications = await Promise.all(state.applicationIds.map((id) => find('applications', id)));
  let extracted = 0;
  for (const application of applications.filter(Boolean)) {
    const student = await find('students', application.studentId);
    if (!student?.resumePath) continue;
    const { readFile } = await import('node:fs/promises');
    const { basename, resolve } = await import('node:path');
    const fullPath = resolve(storePaths.uploads, basename(student.resumePath));
    if (!fullPath.startsWith(resolve(storePaths.uploads))) {
      throw new HttpError(400, 'The stored resume path is invalid.', 'INVALID_RESUME_PATH');
    }
    const pdf = await executeTool('readResumePDF', {
      pdfBase64: (await readFile(fullPath)).toString('base64'),
      actorId: state.actorId,
      actorRole: state.actorRole,
    });
    await executeTool('analyzeResume', {
      text: pdf.text,
      actorId: state.actorId,
      actorRole: state.actorRole,
    });
    extracted += 1;
  }
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'reviewed available resumes', toolName: 'ExtractResumeData', status: 'SUCCEEDED', inputSummary: `${applications.filter(Boolean).length} application(s) checked`, outputSummary: `${extracted} resume(s) extracted and validated; document contents withheld from logs` });
  return {};
}

async function validateResumeData(state) {
  await setStep(state, 'Validating student records');
  const invalidApplicationIds = [];
  for (const applicationId of state.applicationIds) {
    const application = await find('applications', applicationId);
    if (!application) continue;
    const student = await find('students', application.studentId);
    const validation = studentSchema.safeParse(student);
    if (!validation.success) {
      invalidApplicationIds.push(applicationId);
      await update('applications', applicationId, { status: 'INELIGIBLE', eligibilityReasons: ['Student record is missing valid required screening fields.'] });
    }
  }
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'validated screening records', toolName: 'ValidateResumeData', status: 'SUCCEEDED', inputSummary: `${state.applicationIds.length} application record(s)`, outputSummary: `${invalidApplicationIds.length} invalid record(s) flagged without model-generated values` });
  return { invalidApplicationIds };
}

async function checkEligibility(state) {
  await setStep(state, 'Applying deterministic eligibility rules');
  const drive = await find('drives', state.driveId);
  if (!drive) throw new HttpError(404, 'The selected placement drive was not found.', 'DRIVE_NOT_FOUND');
  const eligibleApplicationIds = [];
  for (const applicationId of state.applicationIds) {
    if (state.invalidApplicationIds.includes(applicationId)) continue;
    const application = await find('applications', applicationId);
    if (!application || ['APPROVED', 'REJECTED'].includes(application.status)) continue;
    const student = await find('students', application.studentId);
    if (!student) continue;
    const result = await executeTool('checkEligibility', {
      student: { cgpa: Number(student.cgpa), activeBacklogs: Number(student.activeBacklogs), department: student.department },
      drive: {
        minimumCgpa: Number(drive.minimumCgpa),
        maximumActiveBacklogs: Number(drive.maximumActiveBacklogs),
        allowedDepartments: drive.allowedDepartments,
      },
      actorId: state.actorId,
      actorRole: state.actorRole,
    });
    await update('applications', applicationId, {
      status: result.eligible ? 'ELIGIBLE' : 'INELIGIBLE',
      eligibilityReasons: result.reasons,
    });
    if (result.eligible) eligibleApplicationIds.push(applicationId);
  }
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'screened placement eligibility', toolName: 'CheckEligibility', status: 'SUCCEEDED', inputSummary: 'Configured CGPA, backlog, and department thresholds', outputSummary: `${eligibleApplicationIds.length} eligible of ${state.applicationIds.length} application(s)` });
  return { eligibleApplicationIds };
}

async function prepareShortlist(state) {
  await setStep(state, 'Preparing shortlist for review');
  const approvals = [];
  for (const applicationId of state.eligibleApplicationIds) {
    const existing = (await list('approvals', { taskId: state.taskId, applicationId }))[0];
    approvals.push(existing ?? await create('approvals', {
      taskId: state.taskId,
      applicationId,
      reviewerId: null,
      status: 'PENDING',
      notes: null,
      reviewedAt: null,
    }));
  }
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'prepared shortlist for human review', toolName: 'PrepareShortlist', status: 'SUCCEEDED', inputSummary: 'Deterministic screening results', outputSummary: `${approvals.length} eligible application(s) awaiting coordinator review` });
  return {};
}

async function humanApproval(state) {
  const approvals = await list('approvals', { taskId: state.taskId });
  if (!approvals.length) {
    await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'no shortlist approval required', toolName: 'HumanApproval', status: 'SKIPPED', inputSummary: 'No eligible candidates found', outputSummary: 'External updates will be skipped' });
    return {};
  }
  await update('tasks', state.taskId, {
    status: 'WAITING_FOR_APPROVAL',
    currentStep: 'Waiting for coordinator approval',
    state: {
      currentStep: 'Waiting for coordinator approval',
      applicationCount: state.applicationIds.length,
      eligibleCount: state.eligibleApplicationIds.length,
      pendingApprovalCount: approvals.filter((approval) => approval.status === 'PENDING').length,
    },
  });
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'paused for human approval', toolName: 'HumanApproval', status: 'WAITING_FOR_APPROVAL', inputSummary: `${approvals.length} candidate decision(s) requested`, outputSummary: 'Graph checkpoint saved; no spreadsheet or email action has run' });
  const decision = interrupt({
    taskId: state.taskId,
    eligibleCount: state.eligibleApplicationIds.length,
    message: 'Review each candidate in the Approval Center. External actions remain blocked until all decisions are recorded.',
  });
  if (!decision?.resume) throw new HttpError(409, 'The agent can only resume after all shortlist decisions are complete.', 'APPROVALS_PENDING');

  const reviewedApprovals = await list('approvals', { taskId: state.taskId });
  if (reviewedApprovals.some((approval) => approval.status === 'PENDING')) {
    throw new HttpError(409, 'At least one candidate still needs a coordinator decision.', 'APPROVALS_PENDING');
  }
  for (const approval of reviewedApprovals) {
    await update('applications', approval.applicationId, {
      status: approval.status,
      eligibilityReasons: approval.status === 'REJECTED'
        ? ['Eligible candidate was not approved for the final shortlist.']
        : (await find('applications', approval.applicationId))?.eligibilityReasons ?? [],
    });
  }
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'resumed after coordinator review', toolName: 'HumanApproval', status: 'SUCCEEDED', inputSummary: `${reviewedApprovals.length} decision(s) recorded`, outputSummary: `${reviewedApprovals.filter((item) => item.status === 'APPROVED').length} approved; ${reviewedApprovals.filter((item) => item.status === 'REJECTED').length} rejected` });
  return {};
}

async function updateGoogleSheet(state) {
  await setStep(state, 'Updating the approved placement spreadsheet');
  const approved = (await list('approvals', { taskId: state.taskId })).filter((approval) => approval.status === 'APPROVED');
  if (!approved.length) {
    await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'spreadsheet update skipped', toolName: 'UpdateGoogleSheet', status: 'SKIPPED', inputSummary: 'No approved candidate records', outputSummary: 'No external write performed' });
    return {};
  }
  await executeTool('updateGoogleSheet', { taskId: state.taskId, actorId: state.actorId, actorRole: state.actorRole });
  return {};
}

async function sendEmailNotifications(state) {
  await setStep(state, 'Sending approved notifications');
  const approved = (await list('approvals', { taskId: state.taskId })).filter((approval) => approval.status === 'APPROVED');
  for (const approval of approved) {
    await executeTool('sendStudentEmail', {
      taskId: state.taskId,
      applicationId: approval.applicationId,
      actorId: state.actorId,
      actorRole: state.actorRole,
    });
  }
  await logTool({ taskId: state.taskId, actorId: state.actorId, action: 'processed approved notifications', toolName: 'SendEmailNotifications', status: 'SUCCEEDED', inputSummary: `${approved.length} approved recipient(s)`, outputSummary: 'Email outcomes recorded per recipient; demo mode never sends real email' });
  return {};
}

async function generateFinalReport(state) {
  await setStep(state, 'Generating execution report');
  const completedAt = new Date();
  await update('tasks', state.taskId, { status: 'COMPLETED', currentStep: 'Completed', completedAt });
  const report = await executeTool('generatePlacementReport', {
    taskId: state.taskId,
    actorId: state.actorId,
    actorRole: state.actorRole,
  });
  await update('tasks', state.taskId, { summary: JSON.stringify(report), state: { currentStep: 'Completed', ...report } });
  await audit({ actorId: state.actorId, action: 'agent_task_completed', entityType: 'AgentTask', entityId: state.taskId, details: { totalApplications: report.totalApplications, approved: report.approved, emailsSimulated: report.emailsSimulated, emailsSent: report.emailsSent } });
  return { report };
}

export async function initializePlacementGraph() {
  if (process.env.DATABASE_URL) {
    const checkpointUrl = new URL(process.env.DATABASE_URL);
    checkpointUrl.searchParams.delete('schema');
    checkpointer = PostgresSaver.fromConnString(checkpointUrl.toString());
  } else {
    await mkdir(storePaths.data, { recursive: true });
    checkpointer = SqliteSaver.fromConnString(join(storePaths.data, 'agent-checkpoints.sqlite'));
  }
  await checkpointer.setup();
  graph = new StateGraph(AgentState)
    .addNode('UnderstandTask', understandTask)
    .addNode('CollectApplications', collectApplications)
    .addNode('ExtractResumeData', extractResumeData)
    .addNode('ValidateResumeData', validateResumeData)
    .addNode('CheckEligibility', checkEligibility)
    .addNode('PrepareShortlist', prepareShortlist)
    .addNode('HumanApproval', humanApproval)
    .addNode('UpdateGoogleSheet', updateGoogleSheet)
    .addNode('SendEmailNotifications', sendEmailNotifications)
    .addNode('GenerateFinalReport', generateFinalReport)
    .addEdge(START, 'UnderstandTask')
    .addEdge('UnderstandTask', 'CollectApplications')
    .addEdge('CollectApplications', 'ExtractResumeData')
    .addEdge('ExtractResumeData', 'ValidateResumeData')
    .addEdge('ValidateResumeData', 'CheckEligibility')
    .addEdge('CheckEligibility', 'PrepareShortlist')
    .addEdge('PrepareShortlist', 'HumanApproval')
    .addEdge('HumanApproval', 'UpdateGoogleSheet')
    .addEdge('UpdateGoogleSheet', 'SendEmailNotifications')
    .addEdge('SendEmailNotifications', 'GenerateFinalReport')
    .addEdge('GenerateFinalReport', END)
    .compile({ checkpointer });
}

export async function shutdownPlacementGraph() {
  if (checkpointer?.db?.open) checkpointer.db.close();
  if (checkpointer?.pool?.end) await checkpointer.pool.end();
  graph = undefined;
  checkpointer = undefined;
}

export async function runPlacementTask(task, actorUser) {
  if (!graph) throw new Error('The placement agent has not been initialized.');
  const result = await graph.invoke({
    taskId: task.id,
    actorId: actorUser.id,
    actorRole: actorUser.role,
    driveId: task.driveId,
    instruction: task.instruction,
  }, configFor(task.id));
  return result.__interrupt__ ? { waitingForApproval: true } : { waitingForApproval: false };
}

export async function resumePlacementTask(task, actorUser) {
  if (!graph) throw new Error('The placement agent has not been initialized.');
  return graph.invoke(new Command({ resume: { resume: true } }), configFor(task.id));
}

export async function resumeInterruptedTasks() {
  const runningTasks = await list('tasks', { status: 'RUNNING' });
  for (const task of runningTasks) {
    try {
      await graph.invoke(null, configFor(task.id));
    } catch (error) {
      await update('tasks', task.id, {
        status: 'FAILED',
        currentStep: 'Failed after restart',
        state: { currentStep: 'Failed after restart' },
        summary: 'The saved execution could not be resumed. Review logs and start a new task.',
      });
      await logTool({ taskId: task.id, actorId: task.ownerId, action: 'agent restart recovery failed', toolName: 'LangGraph', status: 'FAILED', inputSummary: 'Resumed persisted graph checkpoint after server restart', outputSummary: 'Task needs coordinator review', errorDetails: error instanceof HttpError ? error.code : 'Saved checkpoint could not be resumed' });
    }
  }
}

export async function markTaskFailed(taskId, error) {
  const safeMessage = error instanceof HttpError ? error.message : 'The agent encountered an unexpected processing error.';
  await update('tasks', taskId, {
    status: 'FAILED',
    currentStep: 'Failed',
    state: { currentStep: 'Failed', errorCode: error.code ?? 'AGENT_EXECUTION_FAILED' },
    summary: safeMessage,
    completedAt: new Date(),
  });
  const task = await find('tasks', taskId);
  await logTool({ taskId, actorId: task?.ownerId ?? null, action: 'agent task failed', toolName: 'LangGraph', status: 'FAILED', inputSummary: 'Placement screening workflow', outputSummary: 'Task stopped; review the safe error summary', errorDetails: error instanceof HttpError ? error.code : 'Unexpected processing error' });
}
