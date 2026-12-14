import { createCrudStore } from './createCrudStore'

/**
 * Показания счётчиков: CRUD + модерация (принять / отклонить) + фото счётчика (ПР №10).
 * Все изменения идут через mutate(): он показывает ошибку API и сбрасывает кеш списков.
 */
export const useReadingsStore = createCrudStore(
  'readings',
  '/readings',
  ({ replace, mutate }, api) => ({
    /** Принять или отклонить показание: PATCH /readings/{id}/status. */
    async setStatus(id, status, comment = '') {
      return mutate(async () => {
        const response = await api.patch(`/readings/${id}/status`, { status, comment })
        replace(response.data)
        return response.data
      })
    },

    /**
     * Загрузить фото счётчика: POST /readings/{id}/photo.
     * Файл отправляется как multipart/form-data — так браузер передаёт файлы из форм.
     */
    async uploadPhoto(id, file) {
      return mutate(async () => {
        const form = new FormData()
        form.append('photo', file, file.name || 'photo.jpg')
        // Content-Type: undefined — браузер сам поставит multipart/form-data с границей (boundary)
        const response = await api.post(`/readings/${id}/photo`, form, {
          headers: { 'Content-Type': undefined },
        })
        replace(response.data)
        return response.data
      })
    },

    /** Удалить фото: DELETE /readings/{id}/photo. */
    async deletePhoto(id) {
      return mutate(async () => {
        const response = await api.delete(`/readings/${id}/photo`)
        replace(response.data)
        return response.data
      })
    },

    /**
     * Последнее принятое показание счётчика — для автоподстановки «предыдущих показаний».
     * Сервер сам отбирает и сортирует: возвращается одна запись, а не весь список.
     */
    async lastApproved(meterId) {
      const response = await api.get('/readings', {
        params: { meterId, status: 'approved', page: 1, perPage: 1, sort: 'date', order: 'desc' },
      })
      return response.data.data[0] ?? null
    },
  }),
)
