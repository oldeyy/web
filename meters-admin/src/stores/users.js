import { createCrudStore } from './createCrudStore'

/**
 * Пользователи (абоненты и сотрудники): список, уведомления и управление ролями (ПР №11).
 * Изменения идут через mutate(): ошибка API показывается пользователю, кеш списков сбрасывается.
 */
export const useUsersStore = createCrudStore('users', '/users', ({ mutate, replace }, api) => ({
  /** Отправляет уведомление одному абоненту (userId) или всем (userId = null). */
  async notify(userId, message) {
    return mutate(async () => {
      const response = await api.post('/notifications', { userId, message })
      return response.data
    })
  },

  /** Новый сотрудник: POST /users { name, phone, password, role } (только администратор). */
  async createStaff(data) {
    return mutate(async () => {
      const response = await api.post('/users', data)
      return response.data
    })
  },

  /** Сменить роль: PUT /users/{id}/role { role } (только администратор). */
  async setRole(id, role) {
    return mutate(async () => {
      const response = await api.put(`/users/${id}/role`, { role })
      replace(response.data)
      return response.data
    })
  },

  /** Заблокировать (status = 'blocked') или разблокировать ('active'): PUT /users/{id}. */
  async setStatus(id, status) {
    return mutate(async () => {
      const response = await api.put(`/users/${id}`, { status })
      replace(response.data)
      return response.data
    })
  },
}))
