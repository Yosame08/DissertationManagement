import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../src/errors.js';
import { normalizeFinalGrade, normalizePositiveInteger } from '../src/validators.js';

test('normalizePositiveInteger accepts only canonical positive integers', () => {
  assert.equal(normalizePositiveInteger('1', 'studentId'), 1);
  assert.equal(normalizePositiveInteger(42, 'studentId'), 42);

  for (const value of ['1abc', '1.5', '01', '0', '-1', '', null, undefined]) {
    assert.throws(
      () => normalizePositiveInteger(value, 'studentId'),
      (error) =>
        error instanceof AppError &&
        error.status === 400 &&
        error.message === 'studentId must be a positive integer.',
    );
  }
});

test('normalizeFinalGrade accepts numbers from 0 to 100 only', () => {
  assert.equal(normalizeFinalGrade('0'), 0);
  assert.equal(normalizeFinalGrade('87.5'), 87.5);
  assert.equal(normalizeFinalGrade(100), 100);

  for (const value of ['', null, undefined, 'abc', -0.01, 100.01]) {
    assert.throws(
      () => normalizeFinalGrade(value),
      (error) =>
        error instanceof AppError &&
        error.status === 400 &&
        error.message === 'finalGrade must be a number from 0 to 100.',
    );
  }
});
