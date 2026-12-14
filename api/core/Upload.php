<?php
/**
 * Загрузка изображений (ПР №10: фото счётчика к показанию).
 *
 * Меры безопасности:
 * - тип файла определяется по содержимому (finfo), а не по имени или заголовку браузера —
 *   их легко подделать, назвав PHP-скрипт photo.jpg;
 * - дополнительно getimagesize() проверяет, что это действительно картинка;
 * - имя на сервере генерируется случайно: пользователь не может перезаписать чужой файл
 *   или подложить файл с опасным именем;
 * - в каталоге uploads/ выполнение PHP запрещено (uploads/.htaccess).
 */
class Upload
{
    /** Допустимые типы: MIME-тип => расширение сохраняемого файла. */
    public const IMAGE_TYPES = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
    ];

    private static string $dir;         // каталог uploads/ на диске
    private static string $publicUrl;   // адрес этого каталога в браузере
    private static int $maxSize;        // максимальный размер файла, байт

    public static function configure(string $dir, string $publicUrl, int $maxSize): void
    {
        self::$dir = rtrim($dir, '/');
        self::$publicUrl = rtrim($publicUrl, '/');
        self::$maxSize = $maxSize;
    }

    /**
     * Проверяет и сохраняет изображение из поля формы $field в подкаталог $subdir.
     * Возвращает путь относительно uploads/, например "readings/r12_9f3c....jpg".
     */
    public static function saveImage(string $field, string $subdir, string $prefix): string
    {
        $file = $_FILES[$field] ?? null;
        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            throw HttpException::validation([$field => 'Выберите файл изображения']);
        }

        // Ошибки, которые PHP фиксирует ещё до запуска нашего кода
        $errors = [
            UPLOAD_ERR_INI_SIZE   => 'Файл больше, чем разрешено настройкой upload_max_filesize сервера',
            UPLOAD_ERR_FORM_SIZE  => 'Файл слишком большой',
            UPLOAD_ERR_PARTIAL    => 'Файл загружен не полностью, попробуйте ещё раз',
            UPLOAD_ERR_NO_TMP_DIR => 'На сервере нет временного каталога для загрузки',
            UPLOAD_ERR_CANT_WRITE => 'Не удалось записать файл на диск сервера',
        ];
        if ($file['error'] !== UPLOAD_ERR_OK) {
            throw HttpException::validation([$field => $errors[$file['error']] ?? 'Ошибка загрузки файла']);
        }
        if ($file['size'] > self::$maxSize) {
            throw HttpException::validation([$field => 'Размер файла — не более ' . round(self::$maxSize / 1048576) . ' МБ']);
        }

        // Настоящий тип по содержимому файла
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        if (!isset(self::IMAGE_TYPES[$mime]) || @getimagesize($file['tmp_name']) === false) {
            throw HttpException::validation([$field => 'Допустимы только изображения JPEG, PNG или WebP']);
        }

        $dir = self::$dir . '/' . $subdir;
        if (!is_dir($dir) && !mkdir($dir, 0775, true)) {
            throw new RuntimeException("Не удалось создать каталог $dir");
        }

        // Случайное имя: префикс + 16 шестнадцатеричных символов + правильное расширение
        $name = $prefix . '_' . bin2hex(random_bytes(8)) . '.' . self::IMAGE_TYPES[$mime];
        if (!move_uploaded_file($file['tmp_name'], "$dir/$name")) {
            throw new RuntimeException('Не удалось сохранить загруженный файл');
        }

        return "$subdir/$name";
    }

    /** Удаляет ранее сохранённый файл (путь относительно uploads/). Демо-фото из seed не удаляются. */
    public static function delete(?string $relativePath): void
    {
        if (!$relativePath || str_contains($relativePath, '..') || str_contains(basename($relativePath), 'sample')) {
            return;
        }
        $path = self::$dir . '/' . $relativePath;
        if (is_file($path)) {
            unlink($path);
        }
    }

    /** Полный адрес файла для браузера: http://localhost:8080/uploads/readings/... */
    public static function url(?string $relativePath): ?string
    {
        return $relativePath ? self::$publicUrl . '/' . $relativePath : null;
    }
}
