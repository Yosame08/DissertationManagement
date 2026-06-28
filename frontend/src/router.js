import { createRouter, createWebHistory } from 'vue-router';
import LoginPage from './views/LoginPage.vue';
import AdminDashboard from './views/AdminDashboard.vue';
import StudentDashboard from './views/StudentDashboard.vue';
import TeacherDashboard from './views/TeacherDashboard.vue';
import { bootstrapSession, defaultRouteForRole, sessionState } from './session.js';

const routes = [
  {
    path: '/',
    redirect: '/login',
  },
  {
    path: '/login',
    component: LoginPage,
    meta: { guestOnly: true },
  },
  {
    path: '/admin',
    redirect: '/admin/overview',
  },
  {
    path: '/admin/overview',
    component: AdminDashboard,
    meta: { requiresAuth: true, role: 'admin', tab: 'overview' },
  },
  {
    path: '/admin/students',
    component: AdminDashboard,
    meta: { requiresAuth: true, role: 'admin', tab: 'students' },
  },
  {
    path: '/admin/teachers',
    component: AdminDashboard,
    meta: { requiresAuth: true, role: 'admin', tab: 'teachers' },
  },
  {
    path: '/admin/assignments',
    component: AdminDashboard,
    meta: { requiresAuth: true, role: 'admin', tab: 'assignments' },
  },
  {
    path: '/student',
    component: StudentDashboard,
    meta: { requiresAuth: true, role: 'student' },
  },
  {
    path: '/teacher',
    component: TeacherDashboard,
    meta: { requiresAuth: true, role: 'teacher' },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/login',
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  await bootstrapSession();

  if (to.path === '/') {
    return sessionState.user ? defaultRouteForRole(sessionState.user.role) : '/login';
  }

  if (to.meta.guestOnly && sessionState.user) {
    return defaultRouteForRole(sessionState.user.role);
  }

  if (to.meta.requiresAuth && !sessionState.user) {
    return {
      path: '/login',
      query: { redirect: to.fullPath },
    };
  }

  if (to.meta.role && sessionState.user && to.meta.role !== sessionState.user.role) {
    return defaultRouteForRole(sessionState.user.role);
  }

  return true;
});

export default router;
