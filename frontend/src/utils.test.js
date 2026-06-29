import assert from 'node:assert/strict';
import test from 'node:test';
import { describeApiError, formatGrade, toCsvField } from './utils.js';

test('formatGrade displays empty and numeric grades consistently', () => {
  assert.equal(formatGrade(null), '—');
  assert.equal(formatGrade(''), '—');
  assert.equal(formatGrade('abc'), '—');
  assert.equal(formatGrade(80), '80');
  assert.equal(formatGrade('87.5'), '87.50');
});

test('describeApiError includes CSV line and columns', () => {
  const message = describeApiError({
    data: {
      error: {
        line: 3,
        columns: ['student_number', 'email'],
        message: 'Missing required value.',
      },
    },
  });

  assert.equal(message, 'Missing required value. Line: 3. Columns: student_number, email.');
});

test('toCsvField quotes values and escapes embedded quotes', () => {
  assert.equal(toCsvField('Li "Wei"'), '"Li ""Wei"""');
  assert.equal(toCsvField(null), '""');
});
