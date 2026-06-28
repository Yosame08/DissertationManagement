<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import {
  API_BASE_URL,
  assignStudents,
  fetchAdminOverview,
  fetchAdminStudents,
  fetchAdminTeachers,
  importStudents,
  importTeachers,
} from '../api.js';
import {
  describeApiError,
  formatDateTime,
  formatGrade,
  statusLabels,
  toCsvField,
} from '../utils.js';

const route = useRoute();
const activeTab = computed(() => {
  if (route.path.startsWith('/admin/students')) {
    return 'students';
  }
  if (route.path.startsWith('/admin/teachers')) {
    return 'teachers';
  }
  if (route.path.startsWith('/admin/assignments')) {
    return 'assignments';
  }
  return 'overview';
});
const activeImportRole = computed(() => (activeTab.value === 'teachers' ? 'teacher' : 'student'));

const teachers = ref([]);
const students = ref([]);
const overviewRows = ref([]);
const overviewSummary = reactive({
  totalStudents: 0,
  unassignedStudents: 0,
  progressUploadedStudents: 0,
  finalUploadedStudents: 0,
  finalizedRecords: 0,
});

const pageError = ref('');
const loading = reactive({
  teachers: false,
  students: false,
  overview: false,
  assignments: false,
});

const studentAssignmentFilter = ref('');
const overviewFilters = reactive({
  teacherId: '',
  status: '',
});

const studentCsvFile = ref(null);
const teacherCsvFile = ref(null);
const importMessages = reactive({
  student: '',
  teacher: '',
});
const importErrors = reactive({
  student: '',
  teacher: '',
});
const manualMessages = reactive({
  student: '',
  teacher: '',
});
const manualErrors = reactive({
  student: '',
  teacher: '',
});

const manualRows = reactive({
  student: [createEmptyManualRow('student')],
  teacher: [createEmptyManualRow('teacher')],
});

const selectedTeacherId = ref('');
const selectedStudentIds = ref([]);
const assignmentMessage = ref('');
const assignmentError = ref('');

const importConfigs = {
  student: {
    title: 'Students',
    csvLabel: 'student',
    roleValue: 'student',
    importActionLabel: 'Import Students',
    manualActionLabel: 'Submit Manual Students',
    csvFileRef: studentCsvFile,
    importApi: importStudents,
    headers: [
      { key: 'username', label: 'Username', type: 'text' },
      { key: 'password', label: 'Password', type: 'text' },
      { key: 'studentNumber', label: 'Student No.', type: 'text' },
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'program', label: 'Program', type: 'text' },
    ],
    csvHeader: [
      'username',
      'password',
      'role',
      'is_active',
      'student_number',
      'name',
      'email',
      'program',
    ],
    csvRow(row) {
      return [
        row.username.trim(),
        row.password,
        'student',
        row.isActive ? 'true' : 'false',
        row.studentNumber.trim(),
        row.name.trim(),
        row.email.trim(),
        row.program.trim(),
      ];
    },
  },
  teacher: {
    title: 'Teachers',
    csvLabel: 'teacher',
    roleValue: 'teacher',
    importActionLabel: 'Import Teachers',
    manualActionLabel: 'Submit Manual Teachers',
    csvFileRef: teacherCsvFile,
    importApi: importTeachers,
    headers: [
      { key: 'username', label: 'Username', type: 'text' },
      { key: 'password', label: 'Password', type: 'text' },
      { key: 'staffNumber', label: 'Staff No.', type: 'text' },
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'department', label: 'Department', type: 'text' },
    ],
    csvHeader: [
      'username',
      'password',
      'role',
      'is_active',
      'staff_number',
      'name',
      'email',
      'department',
    ],
    csvRow(row) {
      return [
        row.username.trim(),
        row.password,
        'teacher',
        row.isActive ? 'true' : 'false',
        row.staffNumber.trim(),
        row.name.trim(),
        row.email.trim(),
        row.department.trim(),
      ];
    },
  },
};

function createEmptyManualRow(role) {
  if (role === 'teacher') {
    return {
      username: '',
      password: '',
      isActive: true,
      staffNumber: '',
      name: '',
      email: '',
      department: '',
    };
  }

  return {
    username: '',
    password: '',
    isActive: true,
    studentNumber: '',
    name: '',
    email: '',
    program: '',
  };
}

function isManualRowEmpty(row) {
  return Object.values(row).every((value) => {
    if (typeof value === 'boolean') {
      return value === true;
    }
    return String(value).trim() === '';
  });
}

function resetMessages() {
  importMessages.student = '';
  importMessages.teacher = '';
  importErrors.student = '';
  importErrors.teacher = '';
  manualMessages.student = '';
  manualMessages.teacher = '';
  manualErrors.student = '';
  manualErrors.teacher = '';
  assignmentMessage.value = '';
  assignmentError.value = '';
}

async function loadTeachers() {
  loading.teachers = true;
  try {
    const data = await fetchAdminTeachers();
    teachers.value = data.teachers;
  } catch (error) {
    pageError.value = describeApiError(error);
  } finally {
    loading.teachers = false;
  }
}

async function loadStudents() {
  loading.students = true;
  try {
    const data = await fetchAdminStudents({
      assignmentStatus: studentAssignmentFilter.value || undefined,
    });
    students.value = data.students;
  } catch (error) {
    pageError.value = describeApiError(error);
  } finally {
    loading.students = false;
  }
}

async function loadOverview() {
  loading.overview = true;
  try {
    const data = await fetchAdminOverview({
      teacherId: overviewFilters.teacherId || undefined,
      status: overviewFilters.status || undefined,
    });
    overviewRows.value = data.rows;
    Object.assign(overviewSummary, data.summary);
  } catch (error) {
    pageError.value = describeApiError(error);
  } finally {
    loading.overview = false;
  }
}

async function refreshAll() {
  await Promise.all([loadTeachers(), loadStudents(), loadOverview()]);
}

function setCsvFile(role, file) {
  importConfigs[role].csvFileRef.value = file;
}

async function submitCsvImport(role) {
  const config = importConfigs[role];

  if (!config.csvFileRef.value) {
    importErrors[role] = 'Choose a CSV file first.';
    return;
  }

  resetMessages();

  try {
    const data = await config.importApi(config.csvFileRef.value);
    importMessages[role] = `Imported ${data.insertedCount} ${role === 'student' ? 'students' : 'teachers'}.`;
    config.csvFileRef.value = null;
    await refreshAll();
  } catch (error) {
    importErrors[role] = describeApiError(error);
  }
}

function buildManualCsv(role, rows) {
  const config = importConfigs[role];
  const csvRows = rows.map((row) => config.csvRow(row).map(toCsvField).join(','));
  return [config.csvHeader.join(','), ...csvRows].join('\n');
}

async function submitManualEntries(role) {
  resetMessages();

  const rows = manualRows[role].filter((row) => !isManualRowEmpty(row));
  if (rows.length === 0) {
    manualErrors[role] = `Enter at least one ${role} row before submitting.`;
    return;
  }

  try {
    const file = new File([buildManualCsv(role, rows)], `${role}s-manual.csv`, {
      type: 'text/csv',
    });
    const data = await importConfigs[role].importApi(file);
    manualMessages[role] = `Imported ${data.insertedCount} ${role === 'student' ? 'students' : 'teachers'} from manual entry.`;
    manualRows[role] = [createEmptyManualRow(role)];
    await refreshAll();
  } catch (error) {
    manualErrors[role] = describeApiError(error);
  }
}

function addManualRow(role) {
  manualRows[role].push(createEmptyManualRow(role));
}

function removeManualRow(role, index) {
  if (manualRows[role].length === 1) {
    manualRows[role][0] = createEmptyManualRow(role);
    return;
  }

  manualRows[role].splice(index, 1);
}

function toggleStudentSelection(studentId, checked) {
  if (checked) {
    if (!selectedStudentIds.value.includes(studentId)) {
      selectedStudentIds.value = [...selectedStudentIds.value, studentId];
    }
    return;
  }

  selectedStudentIds.value = selectedStudentIds.value.filter((value) => value !== studentId);
}

async function submitAssignments() {
  resetMessages();

  if (!selectedTeacherId.value) {
    assignmentError.value = 'Select a teacher first.';
    return;
  }

  if (selectedStudentIds.value.length === 0) {
    assignmentError.value = 'Select at least one student.';
    return;
  }

  loading.assignments = true;
  try {
    const data = await assignStudents({
      teacherId: Number(selectedTeacherId.value),
      studentIds: selectedStudentIds.value,
    });
    assignmentMessage.value = `Updated ${data.updatedCount} assignments.`;
    selectedStudentIds.value = [];
    await refreshAll();
  } catch (error) {
    assignmentError.value = describeApiError(error);
  } finally {
    loading.assignments = false;
  }
}

function reportDownloadUrl(reportId) {
  return `${API_BASE_URL}/reports/${reportId}/download`;
}

onMounted(async () => {
  await refreshAll();
});
</script>

<template>
  <section class="page">
    <div class="page-header">
      <div>
        <p class="eyebrow">Admin Workspace</p>
        <h1>Dissertation Management</h1>
      </div>
    </div>

    <p v-if="pageError" class="feedback error">{{ pageError }}</p>

    <nav class="subnav" aria-label="Admin sections">
      <RouterLink class="subnav-link" to="/admin/overview">Overview</RouterLink>
      <RouterLink class="subnav-link" to="/admin/students">Students</RouterLink>
      <RouterLink class="subnav-link" to="/admin/teachers">Teachers</RouterLink>
      <RouterLink class="subnav-link" to="/admin/assignments">Assignments</RouterLink>
    </nav>

    <section v-if="activeTab === 'overview'" class="stack-lg">
      <div class="summary-grid">
        <article class="summary-card">
          <span>Total Students</span>
          <strong>{{ overviewSummary.totalStudents }}</strong>
        </article>
        <article class="summary-card">
          <span>Unassigned</span>
          <strong>{{ overviewSummary.unassignedStudents }}</strong>
        </article>
        <article class="summary-card">
          <span>Progress Uploaded</span>
          <strong>{{ overviewSummary.progressUploadedStudents }}</strong>
        </article>
        <article class="summary-card">
          <span>Final Uploaded</span>
          <strong>{{ overviewSummary.finalUploadedStudents }}</strong>
        </article>
        <article class="summary-card">
          <span>Finalized</span>
          <strong>{{ overviewSummary.finalizedRecords }}</strong>
        </article>
      </div>

      <div class="panel stack">
        <div class="toolbar">
          <label class="field compact">
            <span>Teacher</span>
            <select v-model="overviewFilters.teacherId">
              <option value="">All</option>
              <option v-for="teacher in teachers" :key="teacher.id" :value="teacher.id">
                {{ teacher.name }}
              </option>
            </select>
          </label>

          <label class="field compact">
            <span>Status</span>
            <select v-model="overviewFilters.status">
              <option value="">All</option>
              <option v-for="(label, key) in statusLabels" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>

          <button class="button" :disabled="loading.overview" @click="loadOverview">
            {{ loading.overview ? 'Loading...' : 'Apply Filters' }}
          </button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Teacher</th>
                <th>Progress</th>
                <th>Final</th>
                <th>Grade</th>
                <th>Finalized</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="student in overviewRows" :key="student.studentId">
                <td>
                  <strong>{{ student.name }}</strong>
                  <div class="table-meta">{{ student.studentNumber }} · {{ student.username }}</div>
                </td>
                <td>{{ student.assignment?.teacherName || '—' }}</td>
                <td>
                  <span v-if="student.reports.progress">
                    First: {{ formatDateTime(student.reports.progress.firstUploadedAt) }}
                    <br />
                    Latest: {{ formatDateTime(student.reports.progress.uploadedAt) }}
                  </span>
                  <span v-else>—</span>
                </td>
                <td>
                  <span v-if="student.reports.final">
                    First: {{ formatDateTime(student.reports.final.firstUploadedAt) }}
                    <br />
                    Latest: {{ formatDateTime(student.reports.final.uploadedAt) }}
                  </span>
                  <span v-else>—</span>
                </td>
                <td>{{ formatGrade(student.assignment?.finalGrade) }}</td>
                <td>{{ student.assignment?.isFinalized ? formatDateTime(student.assignment.finalizedAt) : '—' }}</td>
                <td>
                  <div class="badge-row">
                    <span
                      v-for="status in student.statuses"
                      :key="status"
                      class="badge"
                      :class="`badge-${status}`"
                    >
                      {{ statusLabels[status] }}
                    </span>
                  </div>
                </td>
              </tr>
              <tr v-if="overviewRows.length === 0">
                <td colspan="7" class="empty-cell">No student rows match the current filters.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section v-else-if="activeTab === 'students' || activeTab === 'teachers'" class="stack-lg">
      <div class="grid-two import-grid">
        <div class="panel import-panel">
          <div class="import-panel-header stack">
            <h2>CSV Import</h2>
            <p class="muted">
              Upload a UTF-8 {{ importConfigs[activeImportRole].csvLabel }} CSV with the PRD header order.
            </p>
          </div>

          <div class="import-panel-body stack">
            <input
              accept=".csv,text/csv"
              type="file"
              @change="setCsvFile(activeImportRole, $event.target.files?.[0] || null)"
            />
            <p v-if="importMessages[activeImportRole]" class="feedback success">{{ importMessages[activeImportRole] }}</p>
            <p v-if="importErrors[activeImportRole]" class="feedback error">{{ importErrors[activeImportRole] }}</p>
          </div>

          <button class="button primary import-panel-action" @click="submitCsvImport(activeImportRole)">
            {{ importConfigs[activeImportRole].importActionLabel }}
          </button>
        </div>

        <div class="panel stack">
          <div>
            <h2>Manual Entry</h2>
            <p class="muted">The table starts with one row and submits through the same CSV import API.</p>
          </div>

          <div class="table-wrap">
            <table class="manual-entry-table">
              <thead>
                <tr>
                  <th class="manual-row-action-cell"></th>
                  <th class="manual-row-active-cell">Active</th>
                  <th v-for="column in importConfigs[activeImportRole].headers" :key="column.key">
                    {{ column.label }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in manualRows[activeImportRole]" :key="index">
                  <td class="manual-row-action-cell">
                    <button
                      class="manual-row-button manual-row-remove"
                      type="button"
                      aria-label="Remove row"
                      @click="removeManualRow(activeImportRole, index)"
                    >
                      -
                    </button>
                  </td>
                  <td class="manual-row-active-cell">
                    <button
                      class="manual-row-button manual-row-active"
                      :class="{ 'is-active': row.isActive }"
                      type="button"
                      :aria-label="row.isActive ? 'Set inactive' : 'Set active'"
                      @click="row.isActive = !row.isActive"
                    ></button>
                  </td>
                  <td v-for="column in importConfigs[activeImportRole].headers" :key="column.key">
                    <input v-model="row[column.key]" :type="column.type" />
                  </td>
                </tr>
                <tr>
                  <td class="manual-row-action-cell">
                    <button
                      class="manual-row-button manual-row-add"
                      type="button"
                      aria-label="Add row"
                      @click="addManualRow(activeImportRole)"
                    >
                      +
                    </button>
                  </td>
                  <td :colspan="importConfigs[activeImportRole].headers.length + 1"></td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-if="manualMessages[activeImportRole]" class="feedback success">{{ manualMessages[activeImportRole] }}</p>
          <p v-if="manualErrors[activeImportRole]" class="feedback error">{{ manualErrors[activeImportRole] }}</p>
          <button class="button primary import-panel-action" type="button" @click="submitManualEntries(activeImportRole)">
            {{ importConfigs[activeImportRole].manualActionLabel }}
          </button>
        </div>
      </div>

      <div v-if="activeTab === 'students'" class="panel stack">
        <div class="toolbar">
          <label class="field compact">
            <span>Assignment Status</span>
            <select v-model="studentAssignmentFilter">
              <option value="">All</option>
              <option value="unassigned">Unassigned</option>
              <option value="assigned">Assigned</option>
            </select>
          </label>
          <button class="button" :disabled="loading.students" @click="loadStudents">
            {{ loading.students ? 'Loading...' : 'Refresh Students' }}
          </button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Program</th>
                <th>Teacher</th>
                <th>Grade</th>
                <th>Finalized</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="student in students" :key="student.studentId">
                <td>
                  <strong>{{ student.name }}</strong>
                  <div class="table-meta">{{ student.studentNumber }} · {{ student.username }}</div>
                </td>
                <td>{{ student.program || '—' }}</td>
                <td>{{ student.assignment?.teacherName || '—' }}</td>
                <td>{{ formatGrade(student.assignment?.finalGrade) }}</td>
                <td>{{ student.assignment?.isFinalized ? 'Yes' : 'No' }}</td>
              </tr>
              <tr v-if="students.length === 0">
                <td colspan="5" class="empty-cell">No students found.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-else class="panel stack">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Teacher</th>
                <th>Department</th>
                <th>Email</th>
                <th>Assigned Students</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="teacher in teachers" :key="teacher.id">
                <td>
                  <strong>{{ teacher.name }}</strong>
                  <div class="table-meta">{{ teacher.staffNumber }} · {{ teacher.username }}</div>
                </td>
                <td>{{ teacher.department || '—' }}</td>
                <td>{{ teacher.email || '—' }}</td>
                <td>{{ teacher.assignedStudentCount }}</td>
              </tr>
              <tr v-if="teachers.length === 0">
                <td colspan="4" class="empty-cell">No teachers found.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section v-else class="stack-lg">
      <div class="panel stack">
        <div class="toolbar">
          <label class="field compact">
            <span>Teacher</span>
            <select v-model="selectedTeacherId">
              <option value="">Select a teacher</option>
              <option v-for="teacher in teachers" :key="teacher.id" :value="teacher.id">
                {{ teacher.name }} ({{ teacher.assignedStudentCount }} assigned)
              </option>
            </select>
          </label>
          <button class="button primary" :disabled="loading.assignments" @click="submitAssignments">
            {{ loading.assignments ? 'Saving...' : 'Save Assignments' }}
          </button>
        </div>

        <p v-if="assignmentMessage" class="feedback success">{{ assignmentMessage }}</p>
        <p v-if="assignmentError" class="feedback error">{{ assignmentError }}</p>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Select</th>
                <th>Student</th>
                <th>Current Teacher</th>
                <th>Final Report</th>
                <th>Grade</th>
                <th>Finalized</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="student in students" :key="student.studentId">
                <td>
                  <input
                    :checked="selectedStudentIds.includes(student.studentId)"
                    :disabled="student.assignment?.isFinalized"
                    type="checkbox"
                    @change="toggleStudentSelection(student.studentId, $event.target.checked)"
                  />
                </td>
                <td>
                  <strong>{{ student.name }}</strong>
                  <div class="table-meta">{{ student.studentNumber }}</div>
                </td>
                <td>{{ student.assignment?.teacherName || '—' }}</td>
                <td>
                  <a
                    v-if="student.reports.final"
                    :href="reportDownloadUrl(student.reports.final.id)"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {{ student.reports.final.originalName }}
                  </a>
                  <span v-else>—</span>
                </td>
                <td>{{ formatGrade(student.assignment?.finalGrade) }}</td>
                <td>{{ student.assignment?.isFinalized ? 'Yes' : 'No' }}</td>
              </tr>
              <tr v-if="students.length === 0">
                <td colspan="6" class="empty-cell">No students available.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </section>
</template>
