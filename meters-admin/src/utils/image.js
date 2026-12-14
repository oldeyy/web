/**
 * Работа с изображениями на клиенте (ПР №10: фото счётчика).
 */

/** Допустимые типы — те же, что принимает сервер. */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
/** Максимальный размер исходного файла до сжатия: 15 МБ (фото с телефона). */
export const MAX_SOURCE_SIZE = 15 * 1024 * 1024

/**
 * Проверка файла до отправки (валидация на клиенте).
 * Возвращает текст ошибки или пустую строку, если файл подходит.
 * Сервер всё равно проверит файл сам: клиентской проверке нельзя доверять.
 */
export function validateImage(file) {
  if (!file) return 'Выберите файл'
  if (!IMAGE_TYPES.includes(file.type)) return 'Допустимы только изображения JPEG, PNG или WebP'
  if (file.size > MAX_SOURCE_SIZE) return 'Файл слишком большой (больше 15 МБ)'
  return ''
}

/**
 * Уменьшает фото перед загрузкой: длинная сторона — не больше maxSide пикселей, формат JPEG.
 * Фото с телефона весит 3–8 МБ, после сжатия — около 200–400 КБ:
 * загрузка быстрее, на сервере меньше места, и не упираемся в лимит upload_max_filesize.
 *
 * Как работает: картинка рисуется на невидимом <canvas> нужного размера,
 * а canvas сохраняется в JPEG с качеством quality (0..1).
 */
export function compressImage(file, maxSide = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file) // временная ссылка на файл в памяти браузера
    const img = new Image()

    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height)) // не увеличиваем маленькие фото
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url) // освобождаем память

      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Не удалось обработать изображение'))
          // Новый файл с тем же именем, но расширением .jpg
          resolve(
            new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }),
          )
        },
        'image/jpeg',
        quality,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Файл повреждён или это не изображение'))
    }
    img.src = url
  })
}
