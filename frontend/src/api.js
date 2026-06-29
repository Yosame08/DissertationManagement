export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function buildUrl(path, query = {}) {
  const url = new URL(path, API_BASE_URL);

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, value);
    }
  });

  return url.toString();
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;
  let body = options.body;

  if (body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (headers.get('Content-Type') === 'application/json' && body && typeof body !== 'string') {
    body = JSON.stringify(body);
  }

  const response = await fetch(buildUrl(path, options.query), {
    method: options.method || 'GET',
    headers,
    body,
    credentials: 'include',
  });

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();

  if (!response.ok) {
    throw new ApiError(response.status, data?.message || response.statusText, data);
  }

  return data;
}

export function login(credentials) {
  return apiRequest('/auth/login', { method: 'POST', body: credentials });
}

export function logout() {
  return apiRequest('/auth/logout', { method: 'POST' });
}

export function fetchCurrentUser() {
  return apiRequest('/auth/me');
}

export function fetchAdminStudents(query) {
  return apiRequest('/admin/students', { query });
}

export function fetchAdminTeachers() {
  return apiRequest('/admin/teachers');
}

export function importStudents(file) {
  const body = new FormData();
  body.append('file', file);
  return apiRequest('/admin/import/students', { method: 'POST', body });
}

export function importTeachers(file) {
  const body = new FormData();
  body.append('file', file);
  return apiRequest('/admin/import/teachers', { method: 'POST', body });
}

export function assignStudents(payload) {
  return apiRequest('/admin/assignments', { method: 'POST', body: payload });
}

export function fetchAdminOverview(query) {
  return apiRequest('/admin/overview', { query });
}

export function fetchStudentDashboard() {
  return apiRequest('/student/me');
}

export function reportDownloadUrl(reportId) {
  return buildUrl(`/reports/${reportId}/download`);
}

export function uploadStudentReport(formData) {
  return apiRequest('/student/reports', { method: 'POST', body: formData });
}

export function fetchTeacherStudents(query) {
  return apiRequest('/teacher/students', { query });
}

export function updateTeacherGrade(studentId, finalGrade) {
  return apiRequest(`/teacher/students/${studentId}/grade`, {
    method: 'PATCH',
    body: { finalGrade },
  });
}

export function finalizeTeacherStudent(studentId) {
  return apiRequest(`/teacher/students/${studentId}/finalize`, {
    method: 'POST',
  });
}
