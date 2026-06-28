<script setup>
import { onMounted, reactive, ref } from 'vue';
import { API_BASE_URL, fetchTeacherStudents, finalizeTeacherStudent, updateTeacherGrade } from '../api.js';
import { describeApiError, formatDateTime, formatGrade } from '../utils.js';

const students = ref([]);
const filter = ref('');
const loading = ref(false);
const errorMessage = ref('');
const successMessage = ref('');
const gradeDrafts = reactive({});

function reportDownloadUrl(reportId) {
  return `${API_BASE_URL}/reports/${reportId}/download`;
}

function syncGradeDrafts() {
  students.value.forEach((student) => {
    gradeDrafts[student.studentId] =
      student.assignment?.finalGrade ?? gradeDrafts[student.studentId] ?? '';
  });
}

function normalizeGradeDraft(value) {
  const rawValue = typeof value === 'string' ? value.trim() : value;

  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return null;
  }

  const numeric = Number(rawValue);
  return Number.isFinite(numeric) ? numeric : null;
}

async function loadStudents() {
  loading.value = true;
  errorMessage.value = '';

  try {
    const data = await fetchTeacherStudents({
      status: filter.value || undefined,
    });
    students.value = data.students;
    syncGradeDrafts();
  } catch (error) {
    errorMessage.value = describeApiError(error);
  } finally {
    loading.value = false;
  }
}

async function saveGrade(studentId) {
  const finalGrade = normalizeGradeDraft(gradeDrafts[studentId]);
  if (finalGrade === null) {
    errorMessage.value = 'Enter a final grade from 0 to 100 before saving.';
    successMessage.value = '';
    return;
  }

  loading.value = true;
  errorMessage.value = '';
  successMessage.value = '';

  try {
    await updateTeacherGrade(studentId, finalGrade);
    successMessage.value = 'Final grade saved.';
    await loadStudents();
  } catch (error) {
    errorMessage.value = describeApiError(error);
  } finally {
    loading.value = false;
  }
}

async function finalizeStudent(studentId) {
  loading.value = true;
  errorMessage.value = '';
  successMessage.value = '';

  try {
    await finalizeTeacherStudent(studentId);
    successMessage.value = 'Student record finalized.';
    await loadStudents();
  } catch (error) {
    errorMessage.value = describeApiError(error);
  } finally {
    loading.value = false;
  }
}

onMounted(loadStudents);
</script>

<template>
  <section class="page">
    <div class="page-header">
      <div>
        <p class="eyebrow">Teacher Workspace</p>
        <h1>Assigned Students</h1>
      </div>
    </div>

    <div class="panel stack">
      <div class="toolbar">
        <label class="field compact">
          <span>Status</span>
          <select v-model="filter">
            <option value="">All</option>
            <option value="ready_to_grade">Ready To Grade</option>
            <option value="finalized">Finalized</option>
          </select>
        </label>
        <button class="button" :disabled="loading" @click="loadStudents">
          {{ loading ? 'Loading...' : 'Refresh' }}
        </button>
      </div>

      <p v-if="successMessage" class="feedback success">{{ successMessage }}</p>
      <p v-if="errorMessage" class="feedback error">{{ errorMessage }}</p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Progress</th>
              <th>Final Report</th>
              <th>Grade</th>
              <th>Finalized</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="student in students" :key="student.studentId">
              <td>
                <strong>{{ student.name }}</strong>
                <div class="table-meta">{{ student.studentNumber }}</div>
              </td>
              <td>
                <a
                  v-if="student.reports.progress"
                  :href="reportDownloadUrl(student.reports.progress.id)"
                  target="_blank"
                  rel="noreferrer"
                >
                  {{ formatDateTime(student.reports.progress.uploadedAt) }}
                </a>
                <span v-else>—</span>
              </td>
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
              <td>
                <div class="inline-form">
                  <input
                    v-model="gradeDrafts[student.studentId]"
                    :disabled="student.assignment?.isFinalized || !student.reports.final || loading"
                    min="0"
                    max="100"
                    step="0.01"
                    type="number"
                  />
                  <button
                    class="button"
                    :disabled="student.assignment?.isFinalized || !student.reports.final || loading"
                    @click="saveGrade(student.studentId)"
                  >
                    Save
                  </button>
                </div>
                <div class="table-meta">Current: {{ formatGrade(student.assignment?.finalGrade) }}</div>
              </td>
              <td>{{ student.assignment?.isFinalized ? formatDateTime(student.assignment.finalizedAt) : '—' }}</td>
              <td>
                <button
                  class="button primary"
                  :disabled="!student.reports.final || student.assignment?.finalGrade == null || student.assignment?.isFinalized || loading"
                  @click="finalizeStudent(student.studentId)"
                >
                  Finalize
                </button>
              </td>
            </tr>
            <tr v-if="students.length === 0">
              <td colspan="6" class="empty-cell">No assigned students found.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
