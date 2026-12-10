import test from 'node:test';
import assert from 'node:assert/strict';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { HttpError } from '../src/utils/http.js';

test('preserves intentional service-unavailable responses with safe error details', () => {
  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  errorHandler(new HttpError(503, 'Gemini is not configured.', 'GEMINI_NOT_CONFIGURED'), {}, response, () => {});

  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body.error, {
    code: 'GEMINI_NOT_CONFIGURED',
    message: 'Gemini is not configured.',
  });
});
