import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsvText, isImportValidationError } from '../src/imports.js';

test('parseCsvText parses student CSV rows with quoted fields', () => {
  const csvText = [
    'username,password,role,is_active,student_number,name,email,program',
    'student001,Pass123456,student,true,S2026001,"Li, Wei",li.wei@example.com,"Software Engineering"',
    '',
  ].join('\n');

  assert.deepEqual(parseCsvText(csvText, 'student'), [
    {
      lineNumber: 2,
      username: 'student001',
      password: 'Pass123456',
      role: 'student',
      is_active: 'true',
      student_number: 'S2026001',
      name: 'Li, Wei',
      email: 'li.wei@example.com',
      program: 'Software Engineering',
    },
  ]);
});

test('parseCsvText reports invalid headers as import validation errors', () => {
  assert.throws(
    () => parseCsvText('username,password\nstudent001,Pass123456', 'student'),
    (error) =>
      isImportValidationError(error) &&
      error.error.line === 1 &&
      error.error.columns.includes('student_number'),
  );
});
