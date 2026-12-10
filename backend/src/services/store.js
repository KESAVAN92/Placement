import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { makeDemoSeed } from './demoSeed.js';

const defaultDataDir = fileURLToPath(new URL('../../.data/', import.meta.url));
const dataDirectory = resolve(process.env.DEMO_DATA_DIR || defaultDataDir);
const dataFile = join(dataDirectory, 'store.json');
const prismaModels = {
  users: 'user',
  students: 'student',
  drives: 'placementDrive',
  applications: 'application',
  tasks: 'agentTask',
  logs: 'agentExecutionLog',
  approvals: 'approval',
  emails: 'emailNotification',
  emailTemplates: 'emailTemplate',
  audit: 'auditLog',
};

const demoMode = process.env.DEMO_MODE === 'true'
  || (!process.env.DEMO_MODE && process.env.NODE_ENV !== 'production');
const prisma = process.env.DATABASE_URL ? new PrismaClient() : null;
let demoData;
let mutationQueue = Promise.resolve();

export const storageMode = prisma ? 'postgresql' : 'demo-file';

function serialized(operation) {
  const current = mutationQueue.then(operation);
  mutationQueue = current.catch(() => {});
  return current;
}

async function saveDemo() {
  await mkdir(dirname(dataFile), { recursive: true });
  const temporary = `${dataFile}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(demoData, null, 2), { mode: 0o600 });
  await rename(temporary, dataFile);
}

function matches(record, where) {
  if (!where) return true;
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if ('in' in value) return value.in.includes(record[key]);
      return false;
    }
    return record[key] === value;
  });
}

export async function initializeStore() {
  if (prisma) {
    await prisma.$connect();
    return;
  }
  if (!demoMode || process.env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL is required outside local demo mode.');
  }
  try {
    const saved = await readFile(dataFile, 'utf8');
    demoData = JSON.parse(saved);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    demoData = await makeDemoSeed();
    await saveDemo();
  }
}

export function isDemoMode() {
  return demoMode;
}

export async function list(collection, where = {}) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) return prisma[model].findMany({ where, orderBy: { createdAt: 'desc' } });
  await mutationQueue;
  return demoData[collection].filter((record) => matches(record, where));
}

export async function find(collection, id) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) return prisma[model].findUnique({ where: { id } });
  await mutationQueue;
  return demoData[collection].find((record) => record.id === id) ?? null;
}

export async function create(collection, data) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) return prisma[model].create({ data });
  return serialized(async () => {
    const now = new Date().toISOString();
    const record = { id: randomUUID(), createdAt: now, updatedAt: now, ...data };
    demoData[collection].push(record);
    await saveDemo();
    return record;
  });
}

export async function createIfMissing(collection, where, data) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) {
    const existing = await prisma[model].findFirst({ where });
    if (existing) return { record: existing, created: false };
    try {
      return { record: await prisma[model].create({ data }), created: true };
    } catch (error) {
      if (error.code !== 'P2002') throw error;
      return { record: await prisma[model].findFirst({ where }), created: false };
    }
  }
  return serialized(async () => {
    const existing = demoData[collection].find((record) => matches(record, where));
    if (existing) return { record: existing, created: false };
    const now = new Date().toISOString();
    const record = { id: randomUUID(), createdAt: now, updatedAt: now, ...data };
    demoData[collection].push(record);
    await saveDemo();
    return { record, created: true };
  });
}

export async function update(collection, id, data) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) return prisma[model].update({ where: { id }, data });
  return serialized(async () => {
    const record = demoData[collection].find((item) => item.id === id);
    if (!record) return null;
    Object.assign(record, data, { updatedAt: new Date().toISOString() });
    await saveDemo();
    return record;
  });
}

export async function updateIf(collection, id, where, data) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) {
    const result = await prisma[model].updateMany({ where: { id, ...where }, data });
    return result.count ? find(collection, id) : null;
  }
  return serialized(async () => {
    const record = demoData[collection].find((item) => item.id === id && matches(item, where));
    if (!record) return null;
    Object.assign(record, data, { updatedAt: new Date().toISOString() });
    await saveDemo();
    return record;
  });
}

export async function remove(collection, id) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) return prisma[model].delete({ where: { id } });
  return serialized(async () => {
    const index = demoData[collection].findIndex((item) => item.id === id);
    if (index < 0) return null;
    const [record] = demoData[collection].splice(index, 1);
    await saveDemo();
    return record;
  });
}

export async function findByUnique(collection, field, value) {
  const model = prismaModels[collection];
  if (!model) throw new Error(`Unknown data collection: ${collection}`);
  if (prisma) return prisma[model].findUnique({ where: { [field]: value } });
  await mutationQueue;
  return demoData[collection].find((record) => record[field] === value) ?? null;
}

export async function disconnectStore() {
  if (prisma) await prisma.$disconnect();
}

export async function checkDatabase() {
  if (!prisma) return { database: 'demo-file', mode: 'demo' };
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'connected', mode: 'postgresql' };
  } catch {
    return { database: 'unavailable', mode: 'postgresql' };
  }
}

export const storePaths = {
  uploads: join(dataDirectory, 'uploads'),
  data: dataDirectory,
};
