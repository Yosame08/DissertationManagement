<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { API_BASE_URL, assignStudents, fetchAdminOverview, fetchAdminStudents, fetchAdminTeachers, importStudents, importTeachers } from '../api.js';
import { describeApiError, formatDateTime, formatGrade, statusLabels, toCsvField } from '../utils.js';

const route = useRoute();
const activeTab = computed(() => route.meta.tab || 'overview');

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
const studentImportMessage = ref('');
const studentImportError = ref('');
const teacherImportMessage = ref('');
const teacherImportError = ref('');

const manualRows = ref([createEmptyStudentRow()]);
const manualImportMessage = ref('');
const manualImportError = ref('');

const selectedTeacherId = ref('');
const selectedStudentIds = ref([]);
const assignmentMessage = ref('');
const assignmentError = ref('');

function createEmptyStudentRow() {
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
  studentImportMessage.value = '';
  studentImportError.value = '';
  teacherImportMessage.value = '';
  teacherImportError.value = '';
  manualImportMessage.value = '';
  manualImportError.value = '';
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

async function submitStudentCsvImport() {
  if (!studentCsvFile.value) {
    studentImportError.value = 'Choose a CSV file first.';
    return;
  }

  resetMessages();

  try {
    const data = await importStudents(studentCsvFile.value);
    studentImportMessage.value = `Imported ${data.insertedCount} students.`;
    studentCsvFile.value = null;
    await refreshAll();
  } catch (error) {
    studentImportError.value = describeApiError(error);
  }
}

async function submitTeacherCsvImport() {
  if (!teacherCsvFile.value) {
    teacherImportError.value = 'Choose a CSV file first.';
    return;
  }

  resetMessages();

  try {
    const data = await importTeachers(teacherCsvFile.value);
    teacherImportMessage.value = `Imported ${data.insertedCount} teachers.`;
    teacherCsvFile.value = null;
    await refreshAll();
  } catch (error) {
    teacherImportError.value = describeApiError(error);
  }
}

function buildManualStudentCsv(rows) {
  const header = [
    'username',
    'password',
    'role',
    'is_active',
    'student_number',
    'name',
    'email',
    'program',
  ];

  const csvRows = rows.map((row) =>
    [
      row.username.trim(),
      row.password,
      'student',
      row.isActive ? 'true' : 'false',
      row.studentNumber.trim(),
      row.name.trim(),
      row.email.trim(),
      row.program.trim(),
    ]
      .map(toCsvField)
      .join(','),
  );

  return [header.join(','), ...csvRows].join('\n');
}

async function submitManualStudents() {
  resetMessages();

  const rows = manualRows.value.filter((row) => !isManualRowEmpty(row));
  if (rows.length === 0) {
    manualImportError.value = 'Enter at least one student row before submitting.';
    return;
  }

  try {
    const file = new File([buildManualStudentCsv(rows)], 'students-manual.csv', {
      type: 'text/csv',
    });
    const data = await importStudents(file);
    manualImportMessage.value = `Imported ${data.insertedCount} students from manual entry.`;
    manualRows.value = [createEmptyStudentRow()];
    await refreshAll();
  } catch (error) {
    manualImportError.value = describeApiError(error);
  }
}

function addManualRow() {
  manualRows.value.push(createEmptyStudentRow());
}

function removeManualRow(index) {
  if (manualRows.value.length === 1) {
    manualRows.value[0] = createEmptyStudentRow();
    return;
  }

  manualRows.value.splice(index, 1);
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

    <section v-else-if="activeTab === 'students'" class="stack-lg">
      <div class="grid-two">
        <div class="panel stack">
          <h2>CSV Import</h2>
          <p class="muted">Upload a UTF-8 student CSV with the PRD header order.</p>
          <input accept=".csv,text/csv" type="file" @change="studentCsvFile = $event.target.files?.[0] || null" />
          <p v-if="studentImportMessage" class="feedback success">{{ studentImportMessage }}</p>
          <p v-if="studentImportError" class="feedback error">{{ studentImportError }}</p>
          <button class="button primary" @click="submitStudentCsvImport">Import Students</button>
        </div>

        <div class="panel stack">
          <div class="row-between">
            <div>
              <h2>Manual Entry</h2>
              <p class="muted">The table starts with one row and submits through the same CSV import API.</p>
            </div>
            <button class="button" type="button" @click="addManualRow">+ Row</button>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Password</th>
                  <th>Active</th>
                  <th>Student Number</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Program</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in manualRows" :key="index">
                  <td><input v-model="row.username" /></td>
                  <td><input v-model="row.password" type="text" /></td>
                  <td><input v-model="row.isActive" type="checkbox" /></td>
                  <td><input v-model="row.studentNumber" /></td>
                  <td><input v-model="row.name" /></td>
                  <td><input v-model="row.email" type="email" /></td>
                  <td><input v-model="row.program" /></td>
                  <td><button class="button danger" type="button" @click="removeManualRow(index)">Remove</button></td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-if="manualImportMessage" class="feedback success">{{ manualImportMessage }}</p>
          <p v-if="manualImportError" class="feedback error">{{ manualImportError }}</p>
          <button class="button primary" type="button" @click="submitManualStudents">
            Submit Manual Students
          </button>
        </div>
      </div>

      <div class="panel stack">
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
    </section>

    <section v-else-if="activeTab === 'teachers'" class="stack-lg">
      <div class="panel stack">
        <h2>Teacher CSV Import</h2>
        <p class="muted">Upload a UTF-8 teacher CSV with the PRD header order.</p>
        <input accept=".csv,text/csv" type="file" @change="teacherCsvFile = $event.target.files?.[0] || null" />
        <p v-if="teacherImportMessage" class="feedback success">{{ teacherImportMessage }}</p>
        <p v-if="teacherImportError" class="feedback error">{{ teacherImportError }}</p>
        <button class="button primary" @click="submitTeacherCsvImport">Import Teachers</button>
      </div>

      <div class="panel stack">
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
