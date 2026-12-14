import { ref } from 'vue'
import { defineStore } from 'pinia'
import api from '@/services/api'
import { apiErrorMessage } from '@/services/errors'

/** Сколько живёт кеш полного списка (справочника), мс: 5 минут. */
const ALL_TTL = 5 * 60 * 1000
/** Сколько живёт кеш одной страницы списка, мс: 1 минута. */
const PAGE_TTL = 60 * 1000

/**
 * Фабрика Pinia-хранилищ для сущностей с типовыми CRUD-операциями.
 *
 * ПР №10 — кеширование:
 * - fetchAll() — полный список (справочник для выпадающих списков, например счётчики в форме показания).
 *   Повторный вызов в течение 5 минут не отправляет запрос: данные уже в хранилище.
 * - fetchPage(params) — одна страница списка с сервера (?page=&perPage=&sort=&order=&q=...).
 *   Страницы кешируются по набору параметров: при возврате на уже открытую страницу
 *   таблица показывается мгновенно, без запроса.
 * - Любое изменение (create / update / remove) сбрасывает кеш — после правки данные всегда свежие.
 *
 * @param {string} id       идентификатор хранилища
 * @param {string} endpoint путь ресурса в API, например '/meters'
 * @param {Function} [extend] функция, добавляющая специфичные действия: (state, api) => ({...})
 */
export function createCrudStore(id, endpoint, extend = () => ({})) {
  return defineStore(id, () => {
    const items = ref([]) // полный список (fetchAll)
    const page = ref({ data: [], meta: null }) // текущая страница (fetchPage)
    const loading = ref(false)
    const error = ref(null)
    const actionError = ref(null) // ошибка последней операции изменения данных

    let allLoadedAt = 0 // когда полный список загружен в последний раз (0 — не загружен)
    const pageCache = new Map() // ключ — параметры запроса в виде строки, значение — { data, meta, time }

    /** Сброс кеша: следующий запрос пойдёт на сервер. */
    function invalidate() {
      allLoadedAt = 0
      pageCache.clear()
    }

    /** Выполняет операцию изменения; при ошибке сохраняет текст из ответа API и пробрасывает её. */
    async function mutate(action) {
      actionError.value = null
      try {
        const result = await action()
        invalidate() // данные на сервере изменились — кеш больше не актуален
        return result
      } catch (err) {
        actionError.value = apiErrorMessage(err, 'Не удалось сохранить изменения')
        throw err
      }
    }

    /** Полный список. force = true — загрузить с сервера, даже если кеш ещё свежий. */
    async function fetchAll({ force = false } = {}) {
      if (!force && allLoadedAt && Date.now() - allLoadedAt < ALL_TTL) {
        return items.value // берём из кеша
      }
      loading.value = true
      error.value = null

      try {
        const response = await api.get(endpoint)
        items.value = response.data
        allLoadedAt = Date.now()
      } catch (err) {
        error.value = apiErrorMessage(err, 'Не удалось загрузить данные')
      } finally {
        loading.value = false
      }
      return items.value
    }

    /**
     * Одна страница списка с сервера.
     * @param {object} params параметры запроса: page, perPage, sort, order, q и фильтры
     */
    async function fetchPage(params, { force = false } = {}) {
      // Пустые фильтры не отправляем: ?status=&resource= лишние в адресе и ключе кеша
      const clean = Object.fromEntries(
        Object.entries(params).filter(([, value]) => value !== '' && value != null),
      )
      const key = JSON.stringify(clean)
      const cached = pageCache.get(key)

      if (!force && cached && Date.now() - cached.time < PAGE_TTL) {
        page.value = cached // мгновенно из кеша
        return
      }

      loading.value = true
      error.value = null
      try {
        const response = await api.get(endpoint, { params: clean })
        page.value = { ...response.data, time: Date.now() }
        pageCache.set(key, page.value)
      } catch (err) {
        error.value = apiErrorMessage(err, 'Не удалось загрузить данные')
      } finally {
        loading.value = false
      }
    }

    async function fetchOne(itemId) {
      const response = await api.get(`${endpoint}/${itemId}`)
      return response.data
    }

    async function create(payload) {
      return mutate(async () => {
        const response = await api.post(endpoint, payload)
        items.value.push(response.data)
        return response.data
      })
    }

    /** Заменяет запись в полном списке и на текущей странице (после изменения на сервере). */
    function replace(item) {
      for (const list of [items.value, page.value.data]) {
        const index = list.findIndex((i) => i.id === item.id)
        if (index !== -1) list[index] = item
      }
    }

    async function update(itemId, payload) {
      return mutate(async () => {
        const response = await api.put(`${endpoint}/${itemId}`, payload)
        replace(response.data)
        return response.data
      })
    }

    async function remove(itemId) {
      return mutate(async () => {
        await api.delete(`${endpoint}/${itemId}`)
        items.value = items.value.filter((i) => i.id !== itemId)
        page.value.data = page.value.data.filter((i) => i.id !== itemId)
      })
    }

    const state = { items, page, loading, error, replace, mutate, invalidate }

    return {
      items,
      page,
      loading,
      error,
      actionError,
      fetchAll,
      fetchPage,
      fetchOne,
      create,
      update,
      remove,
      invalidate,
      ...extend(state, api),
    }
  })
}
