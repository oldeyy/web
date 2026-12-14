import { describe, expect, it } from 'vitest'
import { formatPhone, isPhoneComplete, phoneDigits } from '@/utils/phone'

// Маска телефона на странице входа и в форме сотрудника (ПР №9, №11)
describe('phone', () => {
  it('приводит 8… и 9… к виду 7…', () => {
    expect(phoneDigits('8 900 000 00 01')).toBe('79000000001')
    expect(phoneDigits('9000000001')).toBe('79000000001')
  })

  it('форматирует номер по мере ввода', () => {
    expect(formatPhone('7900')).toBe('+7 (900)')
    expect(formatPhone('79000000001')).toBe('+7 (900) 000-00-01')
  })

  it('отрезает лишние цифры', () => {
    expect(phoneDigits('7900000000199')).toBe('79000000001')
  })

  it('номер полный, только если в нём 11 цифр', () => {
    expect(isPhoneComplete('+7 (900) 000-00-01')).toBe(true)
    expect(isPhoneComplete('+7 (900) 000')).toBe(false)
  })
})
