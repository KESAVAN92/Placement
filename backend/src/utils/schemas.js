import { z } from 'zod';

const stringArray = z.array(z.string().trim().min(1).max(100)).max(50).default([]);

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
});

export const studentSchema = z.object({
  studentId: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().max(32).optional().nullable(),
  department: z.string().trim().min(2).max(80),
  degree: z.string().trim().max(80).optional().nullable(),
  cgpa: z.coerce.number().min(0).max(10),
  activeBacklogs: z.coerce.number().int().min(0).max(50).default(0),
  skills: stringArray,
  projects: stringArray,
  certifications: stringArray,
  experience: stringArray,
});

export const driveSchema = z.object({
  company: z.string().trim().min(2).max(120),
  role: z.string().trim().min(2).max(120),
  minimumCgpa: z.coerce.number().min(0).max(10),
  maximumActiveBacklogs: z.coerce.number().int().min(0).max(50).default(0),
  allowedDepartments: z.array(z.string().trim().min(1).max(100)).min(1).max(50),
  skillsRequired: stringArray,
  applicationDeadline: z.coerce.date().optional().nullable(),
  status: z.enum(['DRAFT', 'OPEN', 'CLOSED']).default('OPEN'),
});

export const agentTaskSchema = z.object({
  driveId: z.string().min(1),
  instruction: z.string().trim().min(10).max(2000),
});

export const approvalSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export const emailPreviewSchema = z.object({
  taskId: z.string().optional(),
  applicationIds: z.array(z.string()).min(1).max(500),
  subject: z.string().trim().min(3).max(160).optional(),
  message: z.string().trim().max(2000).optional(),
});

export const emailTemplateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(2000),
});

export const resumeDataSchema = z.object({
  name: z.string().trim().max(100).nullable(),
  email: z.string().trim().email().nullable(),
  phone: z.string().trim().max(32).nullable(),
  department: z.string().trim().max(80).nullable(),
  degree: z.string().trim().max(80).nullable(),
  cgpa: z.number().min(0).max(10).nullable(),
  skills: z.array(z.string().trim().min(1).max(80)).max(60),
  projects: z.array(z.string().trim().min(1).max(240)).max(30),
  certifications: z.array(z.string().trim().min(1).max(160)).max(30),
  experience: z.array(z.string().trim().min(1).max(240)).max(30),
});
