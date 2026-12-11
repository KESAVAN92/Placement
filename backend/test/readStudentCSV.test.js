import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const demoDataDir = await mkdtemp(join(tmpdir(), 'placemate-csv-test-'));
process.env.DEMO_DATA_DIR = demoDataDir;
process.env.DATABASE_URL = '';
process.env.DEMO_MODE = 'true';
const store = await import('../src/services/store.js');
const { readStudentCSV } = await import('../src/tools/readStudentCSV.js');
await store.initializeStore();

after(async () => {
  await store.disconnectStore();
  await rm(demoDataDir, { recursive: true, force: true });
});

test('reads the students_records-v2 CSV headers and skills', async () => {
  const csv = [
    'student_id,name,email,department,cgpa,phone,degree,active_backlogs,skills',
    'STU-1001,Esakki Athi Vishnu G,2315005@nec.edu.in,CSE,8.7,+91-90000-00001,B.Tech,0,JavaScript;React;Node.js',
  ].join('\n');

  const result = await readStudentCSV({
    buffer: Buffer.from(csv),
    actor: { id: 'csv-test-coordinator', role: 'COORDINATOR' },
  });

  assert.equal(result.errors.length, 0);
  assert.equal(result.totalRows, 1);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].studentId, 'STU-1001');
  assert.equal(result.rows[0].activeBacklogs, 0);
  assert.deepEqual(result.rows[0].skills, ['JavaScript', 'React', 'Node.js']);
});
