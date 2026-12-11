import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJson } from '../src/tools/analyzeResume.js';
import { resumeDataSchema } from '../src/utils/schemas.js';

test('extracts JSON from a fenced Gemini response', () => {
  const parsed = parseJson('```json\n{"name":"Aarav","cgpa":8.7}\n```');
  assert.equal(parsed.name, 'Aarav');
  assert.equal(parsed.cgpa, 8.7);
});

test('normalizes Gemini resume values to the validated schema', () => {
  const parsed = resumeDataSchema.parse({
    name: 'Aarav',
    email: 'not-an-email',
    phone: '',
    department: 'CSE',
    degree: null,
    cgpa: '8.7',
    skills: 'JavaScript',
    projects: [],
    certifications: [],
    experience: [],
  });

  assert.equal(parsed.email, null);
  assert.equal(parsed.phone, null);
  assert.equal(parsed.cgpa, 8.7);
  assert.deepEqual(parsed.skills, ['JavaScript']);
});

test('truncates overly long Gemini project and experience strings', () => {
  const parsed = resumeDataSchema.parse({
    name: 'Aarav',
    email: null,
    phone: null,
    department: null,
    degree: null,
    cgpa: null,
    skills: [],
    projects: ['A'.repeat(300)],
    certifications: [],
    experience: ['B'.repeat(300)],
  });

  assert.equal(parsed.projects[0].length, 240);
  assert.equal(parsed.experience[0].length, 240);
});
