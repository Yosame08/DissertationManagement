export const statusLabels = {
  unassigned: 'Unassigned',
  assigned: 'Assigned',
  progress_uploaded: 'Progress Uploaded',
  final_uploaded: 'Final Uploaded',
  ready_to_grade: 'Ready To Grade',
  finalized: 'Finalized',
};

export function formatDateTime(value) {
  if (!value) {
    return '—';
  }

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatGrade(value) {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return '—';
  }

  return Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2);
}

export function describeApiError(error) {
  if (error?.data?.error) {
    const detail = error.data.error;
    const columns = Array.isArray(detail.columns) && detail.columns.length > 0
      ? ` Columns: ${detail.columns.join(', ')}.`
      : '';

    return `${detail.message} Line: ${detail.line}.${columns}`;
  }

  return error?.message || 'Unexpected error.';
}

export function toCsvField(value) {
  const stringValue = value == null ? '' : String(value);
  return `"${stringValue.replaceAll('"', '""')}"`;
}
