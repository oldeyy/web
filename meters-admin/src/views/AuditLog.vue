<script setup>
import { useAuditStore } from '@/stores/audit'
import { useListQuery } from '@/composables/useListQuery'
import SortableTh from '@/components/SortableTh.vue'
import AppPagination from '@/components/AppPagination.vue'
import { AUDIT_ACTIONS, AUDIT_GROUPS, auditTone } from '@/utils/audit'
import { USER_ROLES, RECEIPT_STATUSES } from '@/utils/format'

/*
 * Журнал действий сотрудников (ПР №11). Доступен только администратору:
 * маршрут /audit имеет meta.permission = 'audit.view', а сервер отвечает 403 всем, кроме admin.
 */
const store = useAuditStore()
const list = useListQuery(
  { sort: 'createdAt', order: 'desc', action: '', from: '', to: '' },
  (params, options) => store.fetchPage(params, options),
)
const { params } = list

/** Названия типов записей. */
const ENTITIES = {
  readings: 'Показание',
  meters: 'Счётчик',
  users: 'Пользователь',
  tariffs: 'Тариф',
  receipts: 'Квитанция',
  notifications: 'Уведомление',
}

/** Дата и время: 2026-12-13 15:38:07 → 13.12.2026 15:38 */
function formatDateTime(value) {
  const [date, time] = value.split(' ')
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y} ${time.slice(0, 5)}`
}

/** Подробности действия человеческим языком: «Абонент → Оператор», «Причина: …». */
function describe(entry) {
  const d = entry.details || {}
  switch (entry.action) {
    case 'user.role':
      return `${USER_ROLES[d.from] ?? d.from} → ${USER_ROLES[d.to] ?? d.to}`
    case 'user.create':
    case 'user.delete':
    case 'user.block':
    case 'user.unblock':
      return [d.name, USER_ROLES[d.role]].filter(Boolean).join(', ')
    case 'meter.create':
    case 'meter.update':
    case 'meter.delete':
      return d.number ? `№ ${d.number}` : ''
    case 'tariff.update':
      return d.from !== undefined ? `${d.name}: ${d.from} → ${d.to} ₽` : `Цена: ${d.price} ₽`
    case 'receipt.update':
      return d.from
        ? `${RECEIPT_STATUSES[d.from]?.label} → ${RECEIPT_STATUSES[d.to]?.label}`
        : `Статус: ${RECEIPT_STATUSES[d.status]?.label}`
    case 'reading.reject':
      return d.comment ? `Причина: ${d.comment}` : ''
    case 'reading.update':
      return d.current ? `Показания: ${d.current.from} → ${d.current.to}` : ''
    case 'reading.submit':
      // Показание из личного кабинета; replaced — абонент исправил ещё не проверенное показание
      return `Счётчик № ${d.meter}: ${d.current}` + (d.replaced !== undefined ? ` (было ${d.replaced})` : '')
    case 'notification.send':
      return d.userId ? `Абоненту #${d.userId}` : 'Всем абонентам'
    default:
      // Остальное — «ключ: значение» через запятую
      return Object.entries(d)
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join(', ')
  }
}
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1>Журнал действий</h1>
        <p>Кто, что и когда изменил в админ-панели. Записи журнала изменить или удалить нельзя.</p>
      </div>
    </div>

    <div class="card">
      <div class="filters">
        <input
          :value="params.q"
          class="input"
          type="search"
          placeholder="Сотрудник, код действия или IP"
          @input="list.setSearch($event.target.value)"
        />
        <select
          :value="params.action"
          class="select"
          aria-label="Действие"
          @change="list.setFilter('action', $event.target.value)"
        >
          <option value="">Все действия</option>
          <option v-for="(label, key) in AUDIT_GROUPS" :key="key" :value="key">{{ label }}</option>
        </select>
        <label class="date-filter">
          с
          <input
            :value="params.from"
            class="input"
            type="date"
            @change="list.setFilter('from', $event.target.value)"
          />
        </label>
        <label class="date-filter">
          по
          <input
            :value="params.to"
            class="input"
            type="date"
            @change="list.setFilter('to', $event.target.value)"
          />
        </label>
      </div>

      <div v-if="store.error" class="alert alert--error">{{ store.error }}</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <SortableTh
                field="createdAt"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Время
              </SortableTh>
              <SortableTh
                field="userName"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Сотрудник
              </SortableTh>
              <SortableTh
                field="action"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Действие
              </SortableTh>
              <th>Объект</th>
              <th>Подробности</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in store.page.data" :key="e.id">
              <td class="nowrap">{{ formatDateTime(e.createdAt) }}</td>
              <td>
                {{ e.userName ?? 'удалён' }}
                <small class="muted block">{{ USER_ROLES[e.userRole] ?? '' }}</small>
              </td>
              <td>
                <span :class="['badge', `badge--${auditTone(e.action)}`]">
                  {{ AUDIT_ACTIONS[e.action] ?? e.action }}
                </span>
              </td>
              <td class="nowrap">
                <template v-if="e.entity"
                  >{{ ENTITIES[e.entity] ?? e.entity }} #{{ e.entityId }}</template
                >
                <span v-else class="muted">—</span>
              </td>
              <td class="details">{{ describe(e) }}</td>
              <td class="muted nowrap">{{ e.ip }}</td>
            </tr>
            <tr v-if="!store.loading && !store.page.data.length">
              <td colspan="6" class="table-empty">Записей нет</td>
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
  </section>
</template>

<style scoped>
.nowrap {
  white-space: nowrap;
}

.block {
  display: block;
}

.details {
  max-width: 320px;
  font-size: 0.85rem;
  color: var(--gray-700);
}

.date-filter {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.875rem;
  color: var(--gray-600);
}

.date-filter .input {
  width: auto;
}
</style>
