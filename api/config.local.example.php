<?php
/**
 * Пример локальных настроек API (ПР №12).
 * Скопируйте в config.local.php и впишите свои значения. config.local.php не попадает в git.
 * Вместо файла можно задать переменные окружения (DB_HOST, DB_NAME, DB_USER, DB_PASSWORD,
 * JWT_SECRET, CORS_ALLOWED_ORIGINS) — например, директивой SetEnv в настройках Apache.
 */
return [
    'db' => [
        'host'     => 'localhost',
        'name'     => 'meters',
        'user'     => 'meters_user',
        'password' => 'надёжный-пароль-базы',
    ],
    'jwt' => [
        // Длинная случайная строка: php -r "echo bin2hex(random_bytes(32));"
        'secret' => 'вставьте-сюда-64-случайных-символа',
    ],
    'cors' => [
        // Если админка на том же домене (/admin/) — CORS не нужен, список можно оставить пустым.
        'allowed_origins' => [],
    ],
];
