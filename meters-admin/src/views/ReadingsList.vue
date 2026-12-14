<script setup>
import { ref } from 'vue'
import { useReadingsStore } from '@/stores/readings'
import { useListQuery } from '@/composables/useListQuery'
import ResourceBadge from '@/components/ResourceBadge.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import BaseModal from '@/components/BaseModal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import PhotoModal from '@/components/PhotoModal.vue'
import SortableTh from '@/components/SortableTh.vue'
import AppPagination from '@/components/AppPagination.vue'
import { RESOURCES, READING_STATUSES, formatDate, formatMoney, formatNumber } from '@/utils/format'

const store = useReadingsStore()

/*
 * Список загружается с сервера постранично (ПР №10). Параметры живут в адресной строке:
 * /readings?page=2&sort=amount&order=desc&status=pending — фильтрует, сортирует и режет на страницы сервер,
 * поэтому в браузер приходят только 20 записей, даже если в базе их тысячи.
 */
const list = useListQuery(
  { sort: 'date', order: 'desc', status: '', resource: '' },
  (params, options) => store.fetchPage(params, options),
)
const { params } = list

// Модальные окна: отклонение с причиной, подтверждение удаления, просмотр фото
const rejecting = ref(null)
const rejectComment = ref('')
const deleting = ref(null)
const photo = ref(null)
const busy = ref(false)

/** Выполнить изменение и перезагрузить текущую страницу: запись могла уйти из фильтра. */
async function run(action) {
  busy.value = true
  try {
    await action()
    await list.reload()
    return true
  } catch {
    return false // текст ошибки уже в store.actionError и показан над таблицей
  } finally {
    busy.value = false
  }
}

function approve(reading) {
  run(() => store.setStatus(reading.id, 'approved'))
}

function openReject(reading) {
  rejecting.value = reading
  rejectComment.value = ''
}

async function confirmReject() {
  if (await run(() => store.setStatus(rejecting.value.id, 'rejected', rejectComment.value))) {
    rejecting.value = null
  }
}

async function confirmDelete() {
  if (await run(() => store.remove(deleting.value.id))) {
    deleting.value = null
  }
}
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1>Показания</h1>
        <p>Проверка и корректировка показаний, переданных абонентами</p>
      </div>
      <RouterLink to="/readings/create" class="btn btn--primary">+ Добавить показание</RouterLink>
    </div>

    <div v-if="store.actionError" class="alert alert--error action-error">
      {{ store.actionError }}
    </div>
    <div class="card">
      <!-- Фильтры: каждое изменение записывается в адрес и загружает первую страницу -->
      <div class="filters">
        <input
          :value="params.q"
          class="input"
          type="search"
          placeholder="Абонент, № счётчика или ответственный"
          @input="list.setSearch($event.target.value)"
        />
        <select
          :value="params.resource"
          class="select"
          aria-label="Ресурс"
          @change="list.setFilter('resource', $event.target.value)"
        >
          <option value="">Все ресурсы</option>
          <option v-for="(r, key) in RESOURCES" :key="key" :value="key">{{ r.label }}</option>
        </select>
        <select
          :value="params.status"
          class="select"
          aria-label="Статус"
          @change="list.setFilter('status', $event.target.value)"
        >
          <option value="">Все статусы</option>
          <option v-for="(s, key) in READING_STATUSES" :key="key" :value="key">
            {{ s.label }}
          </option>
        </select>
        <span v-if="store.loading" class="muted loading">Загрузка…</span>
      </div>

      <div v-if="store.error" class="alert alert--error">{{ store.error }}</div>

      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <!-- Сортируемые столбцы: сортирует сервер (?sort=…&order=…) -->
              <SortableTh
                field="date"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Дата
              </SortableTh>
              <SortableTh
                field="userName"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Абонент
              </SortableTh>
              <th>Ресурс</th>
              <SortableTh
                field="meterNumber"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                № счётч.
              </SortableTh>
              <th class="num">Показания</th>
              <SortableTh
                field="consumption"
                :sort="params.sort"
                :order="params.order"
                numeric
                @sort="list.setSort"
              >
                Расход
              </SortableTh>
              <SortableTh
                field="amount"
                :sort="params.sort"
                :order="params.order"
                numeric
                @sort="list.setSort"
              >
                Сумма
              </SortableTh>
              <th>Фото</th>
              <SortableTh
                field="status"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Статус
              </SortableTh>
              <th class="num">Действия</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in store.page.data" :key="r.id">
              <td>{{ formatDate(r.date) }}</td>
              <td>{{ r.userName }}</td>
              <td><ResourceBadge :resource="r.resource" /></td>
              <td>{{ r.meterNumber }}</td>
              <!-- предыдущие → текущие показания в одной ячейке, чтобы таблица помещалась на экран -->
              <td class="num nowrap">{{ formatNumber(r.prev) }} → {{ formatNumber(r.current) }}</td>
              <td class="num">
                {{ formatNumber(r.consumption) }} {{ RESOURCES[r.resource]?.unit }}
              </td>
              <td class="num">{{ formatMoney(r.amount) }}</td>
              <td>
                <!-- Миниатюра фото: клик открывает его крупно -->
                <button
                  v-if="r.photoUrl"
                  type="button"
                  class="thumb"
                  title="Открыть фото"
                  @click="photo = r"
                >
                  <img :src="r.photoUrl" alt="Фото счётчика" loading="lazy" />
                </button>
                <span v-else class="muted">—</span>
              </td>
              <td>
                <StatusBadge :value="r.status" :dictionary="READING_STATUSES" />
                <small v-if="r.comment" class="muted comment">{{ r.comment }}</small>
              </td>
              <td>
                <div class="actions">
                  <template v-if="r.status === 'pending'">
                    <button
                      class="btn btn--sm btn--primary"
                      title="Принять"
                      :disabled="busy"
                      @click="approve(r)"
                    >
                      ✓
                    </button>
                    <button
                      class="btn btn--sm btn--secondary"
                      title="Отклонить"
                      @click="openReject(r)"
                    >
                      ✕
                    </button>
                  </template>
                  <RouterLink
                    :to="`/readings/${r.id}/edit`"
                    class="btn btn--sm btn--ghost"
                    title="Редактировать"
                  >
                    ✎
                  </RouterLink>
                  <button class="btn btn--sm btn--ghost" title="Удалить" @click="deleting = r">
                    🗑
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!store.loading && !store.page.data.length">
              <td colspan="10" class="table-empty">Показания не найдены</td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination
        v-if="store.page.meta"
        :meta="store.page.meta"
        @update:page="list.setPage"
        @update:per-page="list.setPerPage"
      />
    </div>

    <BaseModal v-if="rejecting" title="Отклонить показание" @close="rejecting = null">
      <p class="muted">
        Счётчик № {{ rejecting.meterNumber }}, {{ rejecting.userName }},
        {{ formatDate(rejecting.date) }}
      </p>
      <div class="field" style="margin-top: 1rem">
        <label for="reject-comment">Причина (будет отправлена абоненту)</label>
        <textarea
          id="reject-comment"
          v-model="rejectComment"
          class="textarea"
          rows="3"
          required
        ></textarea>
      </div>
      <div class="form-actions">
        <button class="btn btn--secondary" @click="rejecting = null">Отмена</button>
        <button
          class="btn btn--danger"
          :disabled="!rejectComment.trim() || busy"
          @click="confirmReject"
        >
          Отклонить
        </button>
      </div>
    </BaseModal>

    <ConfirmDialog
      v-if="deleting"
      title="Удалить показание?"
      :message="`Показание счётчика № ${deleting.meterNumber} от ${formatDate(deleting.date)} (${deleting.userName}) будет удалено без возможности восстановления. Фото тоже удалится.`"
      :busy="busy"
      @confirm="confirmDelete"
      @cancel="deleting = null"
    />

    <PhotoModal
      v-if="photo"
      :url="photo.photoUrl"
      :title="`Счётчик № ${photo.meterNumber}, ${formatDate(photo.date)}`"
      @close="photo = null"
    />
  </section>
</template>

<style scoped>
.comment {
  display: block;
  max-width: 200px;
  font-size: 0.75rem;
}

.nowrap {
  white-space: nowrap;
}

.loading {
  align-self: center;
  font-size: 0.875rem;
}

.thumb {
  display: block;
  width: 44px;
  height: 33px;
  padding: 0;
  border: 1px solid var(--gray-200);
  border-radius: 4px;
  overflow: hidden;
  cursor: zoom-in;
  background: var(--gray-100);
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
