import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEligibility } from '../src/tools/checkEligibility.js';

const drive = {
  minimumCgpa: 7,
  maximumActiveBacklogs: 0,
  allowedDepartments: ['CSE', 'IT', 'ECE'],
};

test('allows candidates exactly on the CGPA and backlog thresholds', () => {
  assert.deepEqual(evaluateEligibility({
    student: { cgpa: 7, activeBacklogs: 0, department: 'cse' },
    drive,
  }), { eligible: true, reasons: [] });
});

test('rejects candidates for each configured rule without LLM-dependent decisions', () => {
  const result = evaluateEligibility({
    student: { cgpa: 6.99, activeBacklogs: 1, department: 'EEE' },
    drive,
  });

  assert.equal(result.eligible, false);
  assert.equal(result.reasons.length, 3);
});

test('rejects malformed candidate or drive rule data', () => {
  assert.throws(
    () => evaluateEligibility({
      student: { cgpa: 11, activeBacklogs: 0, department: 'CSE' },
      drive,
    }),
    { code: 'INVALID_ELIGIBILITY_INPUT' },
  );
});
