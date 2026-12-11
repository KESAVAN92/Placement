import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const demoDataDir = await mkdtemp(join(tmpdir(), 'placemate-pdf-test-'));
process.env.DEMO_DATA_DIR = demoDataDir;
process.env.DATABASE_URL = '';
process.env.DEMO_MODE = 'true';
const store = await import('../src/services/store.js');
const { readResumePDF } = await import('../src/tools/readResumePDF.js');
await store.initializeStore();

after(async () => {
  await store.disconnectStore();
  await rm(demoDataDir, { recursive: true, force: true });
});

test('extracts selectable text from a generated synthetic resume PDF', async () => {
  const resumePath = fileURLToPath(new URL('../../sample_data/resumes/student1.pdf', import.meta.url));
  const result = await readResumePDF({
    buffer: await readFile(resumePath),
    actor: { id: 'pdf-test-coordinator', role: 'COORDINATOR' },
  });

  assert.equal(result.pages, 1);
  assert.match(result.text, /Aarav Mehta/);
  assert.match(result.text, /CGPA: 8\.7/);
});
