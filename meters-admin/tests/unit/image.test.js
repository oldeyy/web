import { describe, expect, it } from 'vitest'
import { MAX_SOURCE_SIZE, validateImage } from '@/utils/image'

// Проверка файла фото до отправки на сервер (ПР №10)
describe('validateImage', () => {
  it('принимает JPEG, PNG и WebP', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validateImage({ type, size: 1000 })).toBe('')
    }
  })

  it('отклоняет другие типы и слишком большие файлы', () => {
    expect(validateImage({ type: 'application/pdf', size: 1000 })).toMatch('Допустимы')
    expect(validateImage({ type: 'image/jpeg', size: MAX_SOURCE_SIZE + 1 })).toMatch('большой')
    expect(validateImage(null)).toBe('Выберите файл')
  })
})
