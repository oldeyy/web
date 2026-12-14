<script setup>
import { ref } from 'vue'
import { useReceiptsStore } from '@/stores/receipts'
import { useListQuery } from '@/composables/useListQuery'
import StatusBadge from '@/components/StatusBadge.vue'
import SortableTh from '@/components/SortableTh.vue'
import AppPagination from '@/components/AppPagination.vue'
import { RECEIPT_STATUSES, formatDate, formatMoney, formatPeriod } from '@/utils/format'

const store = useReceiptsStore()

/*
 * Постраничный список с сервера (ПР №10). Кроме записей страницы сервер присылает в meta:
 * totalAmount — сумму всех квитанций по фильтру (для строки «Итого») и periods — список периодов для фильтра.
 */
const list = useListQuery(
  { sort: 'period', order: 'desc', status: '', period: '' },
  (params, options) => store.fetchPage(params, options),
)
const { params } = list
const busy = ref(false)

async function markPaid(receipt) {
  busy.value = true
  try {
    await store.update(receipt.id, { status: 'paid' })
    await list.reload() // итог и фильтр «не оплачена» должны пересчитаться
  } catch {
    // текст ошибки показан над таблицей
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1>Квитанции</h1>
        <p>Начисления абонентам и контроль оплаты</p>
      </div>
    </div>

    <div v-if="store.actionError" class="alert alert--error action-error">
      {{ store.actionError }}
    </div>
    <div class="card">
      <div class="filters">
        <input
          :value="params.q"
          class="input"
          type="search"
          placeholder="ФИО или лицевой счёт"
          @input="list.setSearch($event.target.value)"
        />
        <select
          :value="params.period"
          class="select"
          aria-label="Период"
          @change="list.setFilter('period', $event.target.value)"
        >
          <option value="">Все периоды</option>
          <option v-for="p in store.page.meta?.periods ?? []" :key="p" :value="p">
            {{ formatPeriod(p) }}
          </option>
        </select>
        <select
          :value="params.status"
          class="select"
          aria-label="Статус оплаты"
          @change="list.setFilter('status', $event.target.value)"
        >
          <option value="">Все статусы</option>
          <option v-for="(s, key) in RECEIPT_STATUSES" :key="key" :value="key">
            {{ s.label }}
          </option>
        </select>
      </div>

      <div v-if="store.error" class="alert alert--error">{{ store.error }}</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>№</th>
              <SortableTh
                field="period"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Период
              </SortableTh>
              <SortableTh
                field="userName"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Абонент
              </SortableTh>
              <th>Лицевой счёт</th>
              <SortableTh
                field="issuedAt"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Выставлена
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
              <td>{{ r.id }}</td>
              <td>{{ formatPeriod(r.period) }}</td>
              <td>{{ r.userName }}</td>
              <td>{{ r.account }}</td>
              <td>{{ formatDate(r.issuedAt) }}</td>
              <td class="num">
                <strong>{{ formatMoney(r.amount) }}</strong>
              </td>
              <td><StatusBadge :value="r.status" :dictionary="RECEIPT_STATUSES" /></td>
              <td>
                <div class="actions">
                  <button
                    v-if="r.status !== 'paid'"
                    class="btn btn--sm btn--secondary"
                    :disabled="busy"
                    @click="markPaid(r)"
                  >
                    Отметить оплату
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!store.loading && !store.page.data.length">
              <td colspan="8" class="table-empty">Квитанции не найдены</td>
            </tr>
          </tbody>
          <!-- Итог считает сервер по всем квитанциям фильтра, а не только по видимой странице -->
          <tfoot v-if="store.page.data.length">
            <tr>
              <td colspan="5"><strong>Итого по фильтру</strong></td>
              <td class="num">
                <strong>{{ formatMoney(store.page.meta.totalAmount) }}</strong>
              </td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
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
