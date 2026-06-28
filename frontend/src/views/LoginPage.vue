<script setup>
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { login } from '../api.js';
import { defaultRouteForRole, setSessionUser } from '../session.js';
import { describeApiError } from '../utils.js';

const router = useRouter();
const route = useRoute();

const form = reactive({
  username: '',
  password: '',
});

const loading = ref(false);
const errorMessage = ref('');

async function handleSubmit() {
  loading.value = true;
  errorMessage.value = '';

  try {
    const data = await login(form);
    setSessionUser(data.user);
    const redirectPath =
      typeof route.query.redirect === 'string'
        ? route.query.redirect
        : defaultRouteForRole(data.user.role);
    await router.replace(redirectPath);
  } catch (error) {
    errorMessage.value = describeApiError(error);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <section class="page page-login">
    <div class="panel login-panel">
      <p class="eyebrow">Dissertation Management MVP</p>
      <h1>Session Login</h1>
      <p class="muted">
        Admin uses the seeded account. Student and teacher accounts are created from admin imports.
      </p>

      <form class="stack" @submit.prevent="handleSubmit">
        <label class="field">
          <span>Username</span>
          <input v-model="form.username" autocomplete="username" required />
        </label>

        <label class="field">
          <span>Password</span>
          <input
            v-model="form.password"
            type="password"
            autocomplete="current-password"
            required
          />
        </label>

        <p v-if="errorMessage" class="feedback error">{{ errorMessage }}</p>

        <button class="button primary" :disabled="loading" type="submit">
          {{ loading ? 'Signing In...' : 'Sign In' }}
        </button>
      </form>
    </div>
  </section>
</template>
