import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

import Dashboard from '@/views/Dashboard.vue'
import ReadingsList from '@/views/ReadingsList.vue'
import ReadingForm from '@/views/ReadingForm.vue'
import MetersList from '@/views/MetersList.vue'
import UsersList from '@/views/UsersList.vue'
import TariffsList from '@/views/TariffsList.vue'
import ReceiptsList from '@/views/ReceiptsList.vue'
import Login from '@/views/Login.vue'
import NotFound from '@/views/NotFound.vue'
import Forbidden from '@/views/Forbidden.vue'
import AuditLog from '@/views/AuditLog.vue'
// Страница с графиками загружается отдельным файлом только при первом переходе на неё (ПР №12):
// Chart.js весит ~200 КБ, и остальным страницам он не нужен
const Analytics = () => import('@/views/Analytics.vue')

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    {
      path: '/',
      redirect: '/dashboard',
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: Dashboard,
      meta: { requiresAuth: true, title: 'Дашборд' },
    },
    {
      path: '/analytics',
      name: 'analytics',
      component: Analytics,
      meta: { requiresAuth: true, title: 'Аналитика' },
    },
    {
      path: '/readings',
      name: 'readings',
      component: ReadingsList,
      meta: { requiresAuth: true, title: 'Показания' },
    },
    {
      path: '/readings/create',
      name: 'reading-create',
      component: ReadingForm,
      meta: { requiresAuth: true, title: 'Новое показание' },
    },
    {
      path: '/readings/:id/edit',
      name: 'reading-edit',
      component: ReadingForm,
      props: true,
      meta: { requiresAuth: true, title: 'Редактирование показания' },
    },
    {
      path: '/meters',
      name: 'meters',
      component: MetersList,
      meta: { requiresAuth: true, title: 'Счётчики' },
    },
    {
      path: '/users',
      name: 'users',
      component: UsersList,
      meta: { requiresAuth: true, title: 'Пользователи', permission: 'users.view' },
    },
    {
      path: '/tariffs',
      name: 'tariffs',
      component: TariffsList,
      meta: { requiresAuth: true, title: 'Тарифы' },
    },
    {
      path: '/receipts',
      name: 'receipts',
      component: ReceiptsList,
      meta: { requiresAuth: true, title: 'Квитанции' },
    },
    {
      // Журнал действий (ПР №11): meta.permission проверяется в beforeEach ниже
      path: '/audit',
      name: 'audit',
      component: AuditLog,
      meta: { requiresAuth: true, title: 'Журнал действий', permission: 'audit.view' },
    },
    {
      path: '/forbidden',
      name: 'forbidden',
      component: Forbidden,
      meta: { requiresAuth: true, title: 'Доступ запрещён' },
    },
    {
      path: '/login',
      name: 'login',
      component: Login,
      meta: { layout: 'blank', title: 'Вход' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: NotFound,
      meta: { layout: 'blank', title: 'Страница не найдена' },
    },
  ],
})

/**
 * Защита маршрутов. Решение принимается по хранилищу авторизации:
 * - при первом переходе сохранённый токен проверяется на сервере (GET /auth/me);
 * - на защищённую страницу без действующего токена — переход на вход с возвратом (?redirect=);
 * - авторизованного пользователя страница входа перенаправляет на дашборд;
 * - страница с meta.permission открывается, только если роль пользователя это разрешает (ПР №11).
 */
router.beforeEach(async (to) => {
  const authStore = useAuthStore()
  const isAuthenticated = await authStore.verify()

  if (to.meta.requiresAuth && !isAuthenticated) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    }
  }

  if (to.name === 'login' && isAuthenticated) {
    return { name: 'dashboard' }
  }

  // Права по роли (ПР №11): страницу с meta.permission видит только тот, кому она разрешена.
  // Оператор, открывший /audit по ссылке, попадёт на страницу «Доступ запрещён».
  if (to.meta.permission && !authStore.can(to.meta.permission)) {
    return { name: 'forbidden', query: { from: to.fullPath } }
  }
})

router.afterEach((to) => {
  document.title = `${to.meta.title ? to.meta.title + ' — ' : ''}Админ-панель «Все счётчики»`
})

export default router
