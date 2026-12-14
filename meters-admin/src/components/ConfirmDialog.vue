<script setup>
import BaseModal from '@/components/BaseModal.vue'

/**
 * Диалог подтверждения опасного действия, например удаления (ПР №10).
 * Вместо стандартного confirm() браузера: выглядит в стиле админки и не блокирует страницу.
 *
 * <ConfirmDialog v-if="deleting" title="Удалить?" message="…" @confirm="doDelete" @cancel="deleting = null" />
 */
defineProps({
  title: { type: String, default: 'Подтвердите действие' },
  message: { type: String, required: true },
  confirmLabel: { type: String, default: 'Удалить' },
  busy: { type: Boolean, default: false }, // идёт запрос — кнопки неактивны
})
const emit = defineEmits(['confirm', 'cancel'])
</script>

<template>
  <BaseModal :title="title" @close="emit('cancel')">
    <p class="confirm__text">{{ message }}</p>
    <div class="form-actions">
      <button class="btn btn--secondary" :disabled="busy" @click="emit('cancel')">Отмена</button>
      <button class="btn btn--danger" :disabled="busy" @click="emit('confirm')">
        {{ busy ? 'Подождите…' : confirmLabel }}
      </button>
    </div>
  </BaseModal>
</template>

<style scoped>
.confirm__text {
  color: var(--gray-700);
  line-height: 1.5;
}
</style>
