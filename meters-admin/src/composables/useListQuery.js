import { computed, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * Состояние постраничного списка, синхронизированное с адресной строкой (ПР №10).
 *
 *   /readings?page=2&sort=amount&order=desc&status=pending&q=Петров
 *
 * Зачем хранить параметры в адресе:
 * - кнопки браузера «назад» и «вперёд» возвращают к прежней странице и фильтрам;
 * - ссылку на отфильтрованный список можно скопировать и отправить коллеге;
 * - после перезагрузки страницы фильтры не сбрасываются.
 *
 * @param {object} defaults значения по умолчанию: { sort, order, perPage, ...фильтры }
 * @param {Function} load   функция загрузки данных, получает объект параметров
 */
export function useListQuery(defaults, load) {
  const route = useRoute()
  const router = useRouter()
  const routeName = route.name // страница, к которой привязан список

  const base = { page: 1, perPage: 20, order: 'desc', q: '', ...defaults }

  // Реактивные параметры: значения из адреса, а если их нет — по умолчанию
  const params = reactive({})
  function readFromRoute() {
    for (const [key, value] of Object.entries(base)) {
      const fromUrl = route.query[key]
      params[key] =
        fromUrl === undefined ? value : typeof value === 'number' ? Number(fromUrl) : fromUrl
    }
  }
  readFromRoute()

  /**
   * Записать параметры в адрес (без значений по умолчанию, чтобы адрес был короче).
   * router.push добавляет запись в историю браузера — поэтому «назад» возвращает прежние фильтры.
   */
  function writeToRoute() {
    const query = {}
    for (const [key, value] of Object.entries(params)) {
      if (value !== '' && value !== base[key]) query[key] = String(value)
    }
    router.push({ query })
  }

  // Адрес изменился (переход, кнопка «назад») → перечитать параметры и загрузить данные
  watch(
    () => route.query,
    () => {
      if (route.name !== routeName) return // уходим на другую страницу — её параметры не наши
      readFromRoute()
      load({ ...params })
    },
    { immediate: true },
  )

  /** Изменить фильтр (кроме поиска): сбрасываем на первую страницу. */
  function setFilter(key, value) {
    params[key] = value
    params.page = 1
    writeToRoute()
  }

  // Поиск с задержкой (debounce): запрос уходит через 350 мс после последнего нажатия клавиши,
  // а не на каждую букву — иначе при вводе «Петров» ушло бы 6 запросов
  let timer = null
  function setSearch(value) {
    params.q = value
    clearTimeout(timer)
    timer = setTimeout(() => {
      params.page = 1
      writeToRoute()
    }, 350)
  }

  /** Сортировка по столбцу: повторный клик по тому же столбцу меняет направление. */
  function setSort(field) {
    if (params.sort === field) {
      params.order = params.order === 'asc' ? 'desc' : 'asc'
    } else {
      params.sort = field
      params.order = 'desc'
    }
    params.page = 1
    writeToRoute()
  }

  function setPage(pageNumber) {
    params.page = pageNumber
    writeToRoute()
  }

  function setPerPage(perPage) {
    params.perPage = perPage
    params.page = 1
    writeToRoute()
  }

  /** Перезагрузить текущую страницу с сервера (после изменения данных). */
  function reload() {
    return load({ ...params }, { force: true })
  }

  const hasFilters = computed(
    () =>
      Object.keys(defaults).some(
        (key) => !['sort', 'order', 'perPage'].includes(key) && params[key] !== base[key],
      ) || params.q !== '',
  )

  return { params, setFilter, setSearch, setSort, setPage, setPerPage, reload, hasFilters }
}
