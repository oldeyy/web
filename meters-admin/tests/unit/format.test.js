import { describe, expect, it } from 'vitest'
import { formatDate, formatMoney, formatNumber, formatPeriod } from '@/utils/format'

// Intl.NumberFormat('ru-RU') разделяет разряды неразрывным пробелом —  
describe('format', () => {
  it('числа и деньги по-русски', () => {
    expect(formatNumber(1234.5)).toBe('1 234,5')
    expect(formatMoney(32235)).toBe('32 235 ₽')
  })

  it('даты и периоды', () => {
    expect(formatDate('2026-12-14')).toBe('14.12.2026')
    expect(formatDate(null)).toBe('—')
    expect(formatPeriod('2026-11')).toBe('Ноябрь 2026')
  })
})
