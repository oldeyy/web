import { ref } from 'vue'
import { defineStore } from 'pinia'
import api from '@/services/api'
import { apiErrorMessage } from '@/services/errors'

/**
 * Статистика для страницы «Аналитика» (ПР №12).
 * Четыре запроса выполняются параллельно (Promise.all) — страница загружается за время самого долгого из них.
 */
export const useStatsStore = defineStore('stats', () => {
  const overview = ref(null)
  const monthly = ref(null)
  const top = ref(null)
  const activity = ref(null)
  const loading = ref(false)
  const error = ref(null)

  async function load(months = 12, topResource = 'electricity') {
    loading.value = true
    error.value = null
    try {
      const [o, m, t, a] = await Promise.all([
        api.get('/stats/overview'),
        api.get('/stats/monthly', { params: { months } }),
        api.get('/stats/top', { params: { resource: topResource, limit: 10 } }),
        api.get('/stats/activity', { params: { days: 30 } }),
      ])
      overview.value = o.data
      monthly.value = m.data
      top.value = t.data
      activity.value = a.data
    } catch (err) {
      error.value = apiErrorMessage(err, 'Не удалось загрузить статистику')
    } finally {
      loading.value = false
    }
  }

  /** Отдельно перезагрузить топ абонентов при смене ресурса. */
  async function loadTop(resource) {
    const response = await api.get('/stats/top', { params: { resource, limit: 10 } })
    top.value = response.data
  }

  return { overview, monthly, top, activity, loading, error, load, loadTop }
})
