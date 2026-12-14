<script setup>
import BaseModal from '@/components/BaseModal.vue'

/** Просмотр фото счётчика в модальном окне (ПР №10). */
defineProps({
  url: { type: String, required: true },
  title: { type: String, default: 'Фото счётчика' },
})
const emit = defineEmits(['close'])
</script>

<template>
  <BaseModal :title="title" @close="emit('close')">
    <img :src="url" :alt="title" class="photo" />
    <a :href="url" target="_blank" rel="noopener" class="photo__open">Открыть в полном размере ↗</a>
  </BaseModal>
</template>

<style scoped>
.photo {
  display: block;
  width: 100%;
  max-height: 70vh;
  object-fit: contain;
  border-radius: var(--radius-md);
  background: var(--gray-100);
}

.photo__open {
  display: inline-block;
  margin-top: 0.75rem;
  font-size: 0.875rem;
}
</style>
