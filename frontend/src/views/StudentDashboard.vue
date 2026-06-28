<script setup>
import { computed, onMounted, ref } from 'vue';
import { API_BASE_URL, fetchStudentDashboard, uploadStudentReport } from '../api.js';
import { describeApiError, formatDateTime, formatGrade } from '../utils.js';

const student = ref(null);
const errorMessage = ref('');
const successMessage = ref('');
const loading = ref(false);
const progressFile = ref(null);
const finalFile = ref(null);
const canUploadFinalReport = computed(() => Boolean(student.value?.reports.progress));

function reportDownloadUrl(reportId) {
  return `${API_BASE_URL}/reports/${reportId}/download`;
}

async function loadStudent() {
  loading.value = true;
  errorMessage.value = '';

  try {
    const data = await fetchStudentDashboard();
    student.value = data.student;
  } catch (error) {
    errorMessage.value = describeApiError(error);
  } finally {
    loading.value = false;
  }
}

async function submitReport(type) {
  if (type === 'final' && !canUploadFinalReport.value) {
    errorMessage.value = 'Upload a progress report before uploading the final report.';
    return;
  }

  const file = type === 'progress' ? progressFile.value : finalFile.value;
  if (!file) {
    errorMessage.value = `Choose a ${type} report first.`;
    return;
  }

  const formData = new FormData();
  formData.append('type', type);
  formData.append('file', file);

  loading.value = true;
  errorMessage.value = '';
  successMessage.value = '';

  try {
    await uploadStudentReport(formData);
    successMessage.value = `${type === 'progress' ? 'Progress' : 'Final'} report uploaded.`;
    if (type === 'progress') {
      progressFile.value = null;
    } else {
      finalFile.value = null;
    }
    await loadStudent();
  } catch (error) {
    errorMessage.value = describeApiError(error);
  } finally {
    loading.value = false;
  }
}

onMounted(loadStudent);
</script>

<template>
  <section class="page">
    <div class="page-header">
      <div>
        <p class="eyebrow">Student Workspace</p>
        <h1>Reports And Final Grade</h1>
      </div>
    </div>

    <p v-if="successMessage" class="feedback success">{{ successMessage }}</p>
    <p v-if="errorMessage" class="feedback error">{{ errorMessage }}</p>

    <div v-if="student" class="stack-lg">
      <div class="summary-grid">
        <article class="summary-card">
          <span>Teacher</span>
          <strong>{{ student.assignment?.teacherName || 'Not Assigned' }}</strong>
        </article>
        <article class="summary-card">
          <span>Final Grade</span>
          <strong>{{ formatGrade(student.assignment?.finalGrade) }}</strong>
        </article>
        <article class="summary-card">
          <span>Finalized</span>
          <strong>{{ student.assignment?.isFinalized ? 'Yes' : 'No' }}</strong>
        </article>
      </div>

      <div class="grid-two">
        <article class="panel stack">
          <h2>Progress Report</h2>
          <p class="muted">
            First upload: {{ formatDateTime(student.reports.progress?.firstUploadedAt) }}
          </p>
          <p class="muted">Latest upload: {{ formatDateTime(student.reports.progress?.uploadedAt) }}</p>
          <a
            v-if="student.reports.progress"
            :href="reportDownloadUrl(student.reports.progress.id)"
            target="_blank"
            rel="noreferrer"
          >
            {{ student.reports.progress.originalName }}
          </a>
          <input
            accept=".pdf,.doc,.docx"
            :disabled="!student.assignment || student.assignment.isFinalized || loading"
            type="file"
            @change="progressFile = $event.target.files?.[0] || null"
          />
          <button
            class="button primary"
            :disabled="!student.assignment || student.assignment.isFinalized || loading"
            @click="submitReport('progress')"
          >
            Upload Progress Report
          </button>
        </article>

        <article class="panel stack">
          <h2>Final Report</h2>
          <p v-if="!canUploadFinalReport" class="muted">Upload a progress report before uploading the final report.</p>
          <p class="muted">First upload: {{ formatDateTime(student.reports.final?.firstUploadedAt) }}</p>
          <p class="muted">Latest upload: {{ formatDateTime(student.reports.final?.uploadedAt) }}</p>
          <a
            v-if="student.reports.final"
            :href="reportDownloadUrl(student.reports.final.id)"
            target="_blank"
            rel="noreferrer"
          >
            {{ student.reports.final.originalName }}
          </a>
          <input
            accept=".pdf,.doc,.docx"
            :disabled="!student.assignment || student.assignment.isFinalized || loading || !canUploadFinalReport"
            type="file"
            @change="finalFile = $event.target.files?.[0] || null"
          />
          <button
            class="button primary"
            :disabled="!student.assignment || student.assignment.isFinalized || loading || !canUploadFinalReport"
            @click="submitReport('final')"
          >
            Upload Final Report
          </button>
        </article>
      </div>
    </div>

    <div v-else-if="loading" class="panel">Loading student record...</div>
  </section>
</template>
