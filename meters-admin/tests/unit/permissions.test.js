import { describe, expect, it } from 'vitest'
import { can } from '@/utils/permissions'

// Права в интерфейсе (ПР №11): совпадают с проверками на сервере в api/routes.php
describe('permissions', () => {
  it('администратор управляет пользователями и видит журнал', () => {
    expect(can('admin', 'users.manage')).toBe(true)
    expect(can('admin', 'audit.view')).toBe(true)
  })

  it('оператору управление пользователями и журнал недоступны', () => {
    expect(can('operator', 'users.manage')).toBe(false)
    expect(can('operator', 'audit.view')).toBe(false)
    expect(can('operator', 'users.notify')).toBe(true)
  })

  it('без роли и для неизвестного права — запрещено', () => {
    expect(can(undefined, 'users.view')).toBe(false)
    expect(can('admin', 'unknown.permission')).toBe(false)
  })
})
