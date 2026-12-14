<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { Bar, Doughnut, Line } from 'vue-chartjs'
// Импорт plugins/chart регистрирует модули Chart.js; он попадает только в файл этой страницы
import { RESOURCE_COLORS, monthLabel } from '@/plugins/chart'
import { useStatsStore } from '@/stores/stats'
import StatCard from '@/components/StatCard.vue'
import {
  RESOURCES,
  READING_STATUSES,
  RECEIPT_STATUSES,
  formatMoney,
  formatNumber,
} from '@/utils/format'

/*
 * Страница «Аналитика» (ПР №12). Данные готовит сервер (/api/stats/*), а графики рисует Chart.js
 * через компоненты vue-chartjs: каждому передаются data (подписи и наборы значений) и options (настройки).
 * data описаны через computed — при смене периода или ресурса графики перерисовываются сами.
 */
const stats = useStatsStore()
const months = ref(12) // период графиков: 6 или 12 месяцев
const consumptionResource = ref('electricity') // ресурс для графика потребления
const topResource = ref('electricity') // ресурс для топа абонентов

onMounted(() => stats.load(months.value, topResource.value))
watch(months, (value) => stats.load(value, topResource.value))
watch(topResource, (value) => stats.loadTop(value))

const labels = computed(() => stats.monthly?.labels.map(monthLabel) ?? [])
const STATUS_COLORS = {
  pending: '#f59e0b',
  approved: '#10b981',
  rejected: '#ef4444',
  paid: '#10b981',
  unpaid: '#f59e0b',
  overdue: '#ef4444',
}

// 1) Принятые показания по месяцам: столбцы, сложенные по ресурсам (stacked)
const readingsChart = computed(() => ({
  labels: labels.value,
  datasets: Object.keys(RESOURCES).map((key) => ({
    label: RESOURCES[key].label,
    data: stats.monthly?.readings[key] ?? [],
    backgroundColor: RESOURCE_COLORS[key],
    borderRadius: 4,
  })),
}))
const stackedOptions = {
  plugins: { legend: { position: 'bottom' } },
  scales: {
    x: { stacked: true, grid: { display: false } },
    y: { stacked: true, beginAtZero: true },
  },
}

// 2) Потребление выбранного ресурса: линия с заливкой (у ресурсов разные единицы — по одному)
const consumptionChart = computed(() => ({
  labels: labels.value,
  datasets: [
    {
      label: `${RESOURCES[consumptionResource.value].label}, ${RESOURCES[consumptionResource.value].unit}`,
      data: stats.monthly?.consumption[consumptionResource.value] ?? [],
      borderColor: RESOURCE_COLORS[consumptionResource.value],
      backgroundColor: RESOURCE_COLORS[consumptionResource.value] + '33', // 33 — прозрачность 20%
      fill: true,
      tension: 0.35, // сглаживание линии
    },
  ],
}))
const lineOptions = {
  plugins: { legend: { display: false } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true } },
}

// 3) Начислено и оплачено, ₽: две группы столбцов рядом
const moneyChart = computed(() => ({
  labels: labels.value,
  datasets: [
    {
      label: 'Начислено',
      data: stats.monthly?.accrued ?? [],
      backgroundColor: '#93c5fd',
      borderRadius: 4,
    },
    {
      label: 'Оплачено',
      data: stats.monthly?.paid ?? [],
      backgroundColor: '#2563eb',
      borderRadius: 4,
    },
  ],
}))
const moneyOptions = {
  plugins: {
    legend: { position: 'bottom' },
    tooltip: {
      callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}` },
    },
  },
  scales: {
    x: { grid: { display: false } },
    y: { beginAtZero: true, ticks: { callback: (v) => formatNumber(v / 1000) + ' тыс.' } },
  },
}

// 4) Кольцевые диаграммы: статусы показаний и квитанции по статусу оплаты (в рублях)
const readingStatusChart = computed(() => ({
  labels: Object.values(READING_STATUSES).map((s) => s.label),
  datasets: [
    {
      data: Object.keys(READING_STATUSES).map((k) => stats.overview?.readingsByStatus[k] ?? 0),
      backgroundColor: Object.keys(READING_STATUSES).map((k) => STATUS_COLORS[k]),
    },
  ],
}))
const receiptStatusChart = computed(() => ({
  labels: Object.values(RECEIPT_STATUSES).map((s) => s.label),
  datasets: [
    {
      data: Object.keys(RECEIPT_STATUSES).map(
        (k) => stats.overview?.receiptsByStatus[k].amount ?? 0,
      ),
      backgroundColor: Object.keys(RECEIPT_STATUSES).map((k) => STATUS_COLORS[k]),
    },
  ],
}))
const doughnutOptions = { cutout: '62%', plugins: { legend: { position: 'bottom' } } }
const moneyDoughnutOptions = {
  ...doughnutOptions,
  plugins: {
    ...doughnutOptions.plugins,
    tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatMoney(ctx.parsed)}` } },
  },
}

// 5) Топ-10 абонентов: горизонтальные столбцы (indexAxis: 'y')
const topChart = computed(() => ({
  labels: stats.top?.items.map((i) => i.name) ?? [],
  datasets: [
    {
      label: `Потребление за 12 месяцев, ${stats.top?.unit ?? ''}`,
      data: stats.top?.items.map((i) => i.consumption) ?? [],
      backgroundColor: RESOURCE_COLORS[topResource.value],
      borderRadius: 4,
    },
  ],
}))
const topOptions = {
  indexAxis: 'y',
  plugins: { legend: { display: false } },
  scales: { x: { beginAtZero: true }, y: { grid: { display: false } } },
}

// 6) Активность сотрудников за 30 дней по журналу действий
const activityChart = computed(() => ({
  labels: stats.activity?.labels.map((d) => d.slice(8, 10) + '.' + d.slice(5, 7)) ?? [],
  datasets: [
    {
      label: 'Входы',
      data: stats.activity?.logins ?? [],
      borderColor: '#9ca3af',
      backgroundColor: '#9ca3af',
    },
    {
      label: 'Проверка показаний',
      data: stats.activity?.moderation ?? [],
      borderColor: '#10b981',
      backgroundColor: '#10b981',
    },
    {
      label: 'Другие изменения',
      data: stats.activity?.changes ?? [],
      borderColor: '#2563eb',
      backgroundColor: '#2563eb',
    },
  ].map((d) => ({ ...d, tension: 0, pointRadius: 2 })), // без сглаживания: значения целые
}))
const activityOptions = {
  plugins: { legend: { position: 'bottom' } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } },
}

const debt = computed(() =>
  stats.overview
    ? stats.overview.receiptsByStatus.unpaid.amount + stats.overview.receiptsByStatus.overdue.amount
    : 0,
)
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1>Аналитика</h1>
        <p>Показания, потребление и оплата по данным базы</p>
      </div>
      <label class="period">
        Период
        <select v-model.number="months" class="select">
          <option :value="6">6 месяцев</option>
          <option :value="12">12 месяцев</option>
        </select>
      </label>
    </div>

    <div v-if="stats.error" class="alert alert--error">{{ stats.error }}</div>
    <p v-else-if="!stats.overview" class="muted">Загрузка…</p>

    <div v-else class="stack">
      <div class="grid grid--stats">
        <StatCard
          label="Абоненты"
          :value="formatNumber(stats.overview.abonents)"
          icon="☺"
          :hint="`сотрудников: ${stats.overview.staff}`"
        />
        <StatCard
          label="Счётчики в работе"
          :value="formatNumber(stats.overview.meters)"
          icon="⏲"
          :hint="`⚡ ${stats.overview.metersByResource.electricity} · 💧 ${stats.overview.metersByResource.water} · 🔥 ${stats.overview.metersByResource.gas}`"
        />
        <StatCard
          label="Показаний принято"
          :value="`${stats.overview.approvalRate} %`"
          icon="✓"
          tone="success"
          :hint="`из ${formatNumber(stats.overview.readingsTotal)} переданных`"
        />
        <StatCard
          label="Собираемость платежей"
          :value="`${stats.overview.collectionRate} %`"
          icon="₽"
          tone="warning"
          :hint="`долг ${formatMoney(debt)}`"
        />
      </div>

      <div class="grid grid--main">
        <article class="card">
          <div class="card__header">
            <h2>Принятые показания по месяцам</h2>
            <span class="muted">текущий месяц — неполный</span>
          </div>
          <div class="chart"><Bar :data="readingsChart" :options="stackedOptions" /></div>
        </article>
        <article class="card">
          <div class="card__header"><h2>Статусы показаний</h2></div>
          <div class="chart">
            <Doughnut :data="readingStatusChart" :options="doughnutOptions" />
          </div>
        </article>
      </div>

      <div class="grid grid--main">
        <article class="card">
          <div class="card__header">
            <h2>Потребление по месяцам</h2>
            <div class="tabs" role="tablist">
              <button
                v-for="(r, key) in RESOURCES"
                :key="key"
                type="button"
                :class="['tab', { 'tab--active': consumptionResource === key }]"
                @click="consumptionResource = key"
              >
                {{ r.label }}
              </button>
            </div>
          </div>
          <div class="chart"><Line :data="consumptionChart" :options="lineOptions" /></div>
        </article>
        <article class="card">
          <div class="card__header"><h2>Квитанции по оплате, ₽</h2></div>
          <div class="chart">
            <Doughnut :data="receiptStatusChart" :options="moneyDoughnutOptions" />
          </div>
        </article>
      </div>

      <div class="grid grid--2">
        <article class="card">
          <div class="card__header"><h2>Начислено и оплачено</h2></div>
          <div class="chart"><Bar :data="moneyChart" :options="moneyOptions" /></div>
        </article>
        <article class="card">
          <div class="card__header">
            <h2>Топ-10 по потреблению</h2>
            <select v-model="topResource" class="select select--inline" aria-label="Ресурс">
              <option v-for="(r, key) in RESOURCES" :key="key" :value="key">{{ r.label }}</option>
            </select>
          </div>
          <div class="chart chart--tall"><Bar :data="topChart" :options="topOptions" /></div>
        </article>
      </div>

      <article class="card">
        <div class="card__header">
          <h2>Активность сотрудников</h2>
          <span class="muted">последние 30 дней, по журналу действий</span>
        </div>
        <div class="chart chart--low">
          <Line :data="activityChart" :options="activityOptions" />
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
/* Chart.js занимает всю высоту контейнера (maintainAspectRatio: false) */
.chart {
  position: relative;
  height: 280px;
}

.chart--tall {
  height: 340px;
}

.chart--low {
  height: 220px;
}

.period {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--gray-600);
}

.tabs {
  display: flex;
  gap: 0.25rem;
}

.tab {
  padding: 0.3rem 0.7rem;
  border: 1px solid var(--gray-200);
  border-radius: 999px;
  background: #fff;
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}

.tab--active {
  background: var(--primary);
  border-color: var(--primary);
  color: #fff;
}

.select--inline {
  width: auto;
  padding: 0.3rem 0.5rem;
}
</style>
