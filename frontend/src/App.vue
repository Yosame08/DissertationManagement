<script setup>
import { computed } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { clearSession, sessionState } from './session.js';

const route = useRoute();
const router = useRouter();

const roleLinks = computed(() => {
  if (!sessionState.user) {
    return [];
  }

  if (sessionState.user.role === 'admin') {
    return [
      { label: 'Overview', to: '/admin/overview' },
      { label: 'Students', to: '/admin/students' },
      { label: 'Teachers', to: '/admin/teachers' },
      { label: 'Assignments', to: '/admin/assignments' },
    ];
  }

  if (sessionState.user.role === 'teacher') {
    return [{ label: 'Assigned Students', to: '/teacher' }];
  }

  return [{ label: 'My Reports', to: '/student' }];
});

async function handleLogout() {
  await clearSession();
  await router.replace('/login');
}
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <RouterLink class="brand" to="/">Dissertation Management MVP</RouterLink>

      <div v-if="sessionState.user" class="header-actions">
        <nav class="header-nav" :aria-label="`${sessionState.user.role} navigation`">
          <RouterLink
            v-for="link in roleLinks"
            :key="link.to"
            class="header-link"
            :class="{ active: route.path === link.to }"
            :to="link.to"
          >
            {{ link.label }}
          </RouterLink>
        </nav>

        <div class="user-chip">
          <span>{{ sessionState.user.username }}</span>
          <small>{{ sessionState.user.role }}</small>
        </div>

        <button class="button" @click="handleLogout">Logout</button>
      </div>
    </header>

    <main class="content">
      <RouterView />
    </main>
  </div>
</template>
