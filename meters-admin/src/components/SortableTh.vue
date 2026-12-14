<script setup>
/**
 * Заголовок столбца таблицы с сортировкой (ПР №10).
 * Клик — сортировать по этому полю; повторный клик — сменить направление.
 * Стрелка ▲/▼ показывает текущее направление, ⇅ — что по столбцу можно отсортировать.
 */
defineProps({
  field: { type: String, required: true }, // имя поля для API: ?sort=field
  sort: { type: String, required: true }, // текущее поле сортировки
  order: { type: String, required: true }, // текущее направление: asc | desc
  numeric: { type: Boolean, default: false }, // числовой столбец — выравнивание вправо
})
const emit = defineEmits(['sort'])
</script>

<template>
  <th
    :class="['sortable', { num: numeric, 'sortable--active': sort === field }]"
    :aria-sort="sort === field ? (order === 'asc' ? 'ascending' : 'descending') : 'none'"
  >
    <button type="button" class="sortable__btn" @click="emit('sort', field)">
      <slot />
      <span class="sortable__arrow" aria-hidden="true">
        {{ sort === field ? (order === 'asc' ? '▲' : '▼') : '⇅' }}
      </span>
    </button>
  </th>
</template>

<style scoped>
.sortable__btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: inherit;
  text-transform: inherit;
  letter-spacing: inherit;
  cursor: pointer;
}

.sortable__arrow {
  font-size: 0.7rem;
  opacity: 0.45;
}

.sortable--active .sortable__arrow {
  opacity: 1;
  color: var(--primary);
}
</style>
