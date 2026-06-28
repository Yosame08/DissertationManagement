import { reactive } from 'vue';
import { fetchCurrentUser, logout } from './api.js';

export const sessionState = reactive({
  ready: false,
  user: null,
});

let bootstrapPromise = null;

export function defaultRouteForRole(role) {
  switch (role) {
    case 'admin':
      return '/admin/overview';
    case 'teacher':
      return '/teacher';
    case 'student':
      return '/student';
    default:
      return '/login';
  }
}

export async function bootstrapSession(force = false) {
  if (bootstrapPromise && !force) {
    return bootstrapPromise;
  }

  bootstrapPromise = (async () => {
    try {
      const data = await fetchCurrentUser();
      sessionState.user = data.user;
    } catch (error) {
      if (error.status !== 401) {
        throw error;
      }
      sessionState.user = null;
    } finally {
      sessionState.ready = true;
    }
  })();

  try {
    return await bootstrapPromise;
  } finally {
    bootstrapPromise = null;
  }
}

export function setSessionUser(user) {
  sessionState.user = user;
  sessionState.ready = true;
}

export async function clearSession() {
  try {
    await logout();
  } catch (error) {
    if (error.status !== 401) {
      throw error;
    }
  } finally {
    sessionState.user = null;
    sessionState.ready = true;
  }
}
