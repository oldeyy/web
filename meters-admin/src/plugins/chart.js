/**
 * Подключение Chart.js (ПР №12).
 *
 * Chart.js устроен модульно: в сборку попадают только зарегистрированные части
 * (типы графиков, шкалы, легенда, подсказки) — так приложение весит меньше.
 * Регистрация выполняется один раз; компоненты <Bar>, <Line>, <Doughnut> берутся из vue-chartjs.
 */
import {
  Chart,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  CategoryScale,
  LinearScale,
  Filler,
  Legend,
  Tooltip,
} from 'chart.js'

Chart.register(
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  CategoryScale,
  LinearScale,
  Filler,
  Legend,
  Tooltip,
)

// Общие настройки всех графиков: шрифт админки и формат чисел по-русски
Chart.defaults.font.family = "'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif"
Chart.defaults.color = '#4b5563'
Chart.defaults.plugins.legend.labels.boxWidth = 12
Chart.defaults.locale = 'ru-RU'
Chart.defaults.maintainAspectRatio = false // высоту задаёт контейнер графика

/** Цвета ресурсов — те же, что у бейджей «Электричество», «Вода», «Газ». */
export const RESOURCE_COLORS = {
  electricity: '#eab308',
  water: '#0ea5e9',
  gas: '#f97316',
}

/** Название месяца: '2026-07' → 'июл 26' */
export function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number)
  return (
    new Date(y, m - 1).toLocaleString('ru-RU', { month: 'short' }).replace('.', '') +
    ' ' +
    String(y).slice(2)
  )
}
