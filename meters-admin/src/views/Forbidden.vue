<script setup>
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { USER_ROLES } from '@/utils/format'

// Страница 403 (ПР №11): роутер отправляет сюда, если роли не хватает прав на страницу
const route = useRoute()
const authStore = useAuthStore()
</script>

<template>
  <section class="forbidden card">
    <p class="forbidden__code">403</p>
    <h1>Доступ запрещён</h1>
    <p class="muted">
      Страница <code>{{ route.query.from || '' }}</code> доступна только администратору. Ваша роль —
      «{{ USER_ROLES[authStore.user?.role] }}».
    </p>
    <RouterLink to="/dashboard" class="btn btn--primary">На дашборд</RouterLink>
  </section>
</template>

<style scoped>
.forbidden {
  max-width: 520px;
  margin: 3rem auto;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.forbidden__code {
  font-size: 4rem;
  font-weight: 800;
  line-height: 1;
  color: var(--error);
}
</style>
