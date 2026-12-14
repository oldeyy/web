<script setup>
import { computed } from 'vue'

/**
 * Пагинация под таблицей (ПР №10): «Показано 21–40 из 533», номера страниц, выбор «по N на странице».
 * meta — объект meta из ответа API: { page, perPage, total, pages }.
 */
const props = defineProps({
  meta: { type: Object, required: true },
})
const emit = defineEmits(['update:page', 'update:perPage'])

// Номер первой и последней записи на странице
const from = computed(() => (props.meta.total ? (props.meta.page - 1) * props.meta.perPage + 1 : 0))
const to = computed(() => Math.min(props.meta.page * props.meta.perPage, props.meta.total))

/**
 * Какие номера страниц показать: первая, последняя и по две вокруг текущей,
 * пропуски — многоточием. Для 27 страниц на 10-й: 1 … 8 9 10 11 12 … 27
 */
const pages = computed(() => {
  const { page, pages: last } = props.meta
  const result = []
  for (let n = 1; n <= last; n++) {
    if (n === 1 || n === last || Math.abs(n - page) <= 2) {
      result.push(n)
    } else if (result[result.length - 1] !== '…') {
      result.push('…')
    }
  }
  return result
})
</script>

<template>
  <nav class="pagination" aria-label="Страницы списка">
    <span class="pagination__info">Показано {{ from }}–{{ to }} из {{ meta.total }}</span>

    <div class="pagination__pages">
      <button
        class="btn btn--sm btn--ghost"
        :disabled="meta.page <= 1"
        aria-label="Предыдущая страница"
        @click="emit('update:page', meta.page - 1)"
      >
        ‹
      </button>
      <template v-for="(n, i) in pages" :key="i">
        <span v-if="n === '…'" class="pagination__gap">…</span>
        <button
          v-else
          :class="['btn', 'btn--sm', n === meta.page ? 'btn--primary' : 'btn--ghost']"
          :aria-current="n === meta.page ? 'page' : undefined"
          @click="emit('update:page', n)"
        >
          {{ n }}
        </button>
      </template>
      <button
        class="btn btn--sm btn--ghost"
        :disabled="meta.page >= meta.pages"
        aria-label="Следующая страница"
        @click="emit('update:page', meta.page + 1)"
      >
        ›
      </button>
    </div>

    <label class="pagination__per-page">
      по
      <select
        class="select select--sm"
        :value="meta.perPage"
        @change="emit('update:perPage', Number($event.target.value))"
      >
        <option v-for="n in [10, 20, 50]" :key="n" :value="n">{{ n }}</option>
      </select>
      на странице
    </label>
  </nav>
</template>

<style scoped>
.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1rem;
  font-size: 0.875rem;
  color: var(--gray-600);
}

.pagination__pages {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.pagination__gap {
  padding: 0 0.35rem;
}

.pagination__per-page {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.select--sm {
  width: auto;
  padding: 0.25rem 0.5rem;
}
</style>
