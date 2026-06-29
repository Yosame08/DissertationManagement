import { AppError } from './errors.js';

export function normalizePositiveInteger(value, fieldName) {
  const rawValue = typeof value === 'string' ? value.trim() : value;
  const normalized = Number(rawValue);

  if (!Number.isSafeInteger(normalized) || normalized <= 0 || String(rawValue) !== String(normalized)) {
    throw new AppError(400, `${fieldName} must be a positive integer.`);
  }

  return normalized;
}

export function normalizeFinalGrade(value) {
  const rawValue = typeof value === 'string' ? value.trim() : value;

  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    throw new AppError(400, 'finalGrade must be a number from 0 to 100.');
  }

  const finalGrade = Number(rawValue);
  if (!Number.isFinite(finalGrade) || finalGrade < 0 || finalGrade > 100) {
    throw new AppError(400, 'finalGrade must be a number from 0 to 100.');
  }

  return finalGrade;
}
