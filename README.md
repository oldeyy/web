# «Все счётчики» — сайт передачи показаний и админ-панель

Учебный проект по дисциплине «Веб-программирование».

| Часть | Технологии | Каталог |
|---|---|---|
| Публичный сайт: обзор потребления, архив, передача показаний, квитанции | HTML, CSS, JavaScript | корень (`index.html`, `assets/`) |
| REST API с JWT-авторизацией | PHP 8.1+, PDO, MySQL/MariaDB | `api/` |
| Админ-панель (SPA) | Vue 3, Vite, Vue Router, Pinia, Axios, Chart.js | `meters-admin/` |
| База данных: схема, тестовые данные, миграции | SQL, генератор на Python | `sql/` |
| Загруженные файлы (фото счётчиков) | — | `uploads/` |
| Сборка релиза и пример настройки Apache | bash | `deploy/` |

Отчёты по работам: `otchet_lr7.docx` … `otchet_pr12.docx`. Пошаговая инструкция для Windows — `Инструкция_по_запуску.docx`.

## Личный кабинет абонента (публичный сайт)

Публичная часть подключена к API: абонент входит по телефону и паролю и работает со своими данными.

- `login.html` — вход (маска телефона, «Запомнить меня», возврат на страницу, с которой отправили на вход).
  Сотрудников УК кабинет не пускает — они входят в админ-панель `/admin/`.
- `index.html` — обзор: расход и сумма за прошлый месяц по каждому ресурсу, график за 12 месяцев,
  последние показания, задолженность, напоминания (срок 15–25 число, истёкшая поверка), сообщения УК.
- `input.html` — передача показаний: свои счётчики, предыдущее показание и тариф подставляет сервер,
  расчёт суммы, проверка «не меньше предыдущего», дата не в будущем, фото счётчика (необязательно).
  Показание получает статус «На проверке»; повторная передача до проверки заменяет прежнее.
- `archive.html` — история показаний с фильтрами (счётчик, ресурс, статус, период), страницами,
  экспортом в Excel и PDF; список квитанций.
- `receipt.html?id=…` — квитанция за месяц для печати.

Скрипты — чистый JavaScript без фреймворков: `assets/js/utils/helpers.js` (форматирование, XSS-экранирование),
`assets/js/utils/api.js` (запросы и JWT-сессия), `assets/js/cabinet.js` (защита страниц, меню профиля),
по одному скрипту на страницу (`login.js`, `dashboard.js`, `input.js`, `archive.js`, `receipt.js`).
Оператор проверяет переданные показания в админ-панели, передача попадает в журнал действий.

## Возможности админ-панели

- Вход по телефону и паролю, JWT с проверкой срока действия, «Запомнить меня», автоматический выход (ПР №9).
- Показания: модерация (принять / отклонить с причиной), фото счётчика, постраничный список с сортировкой, фильтрами и поиском (ПР №10).
- Справочники: счётчики, тарифы, квитанции — CRUD с подтверждением удаления, кеш в Pinia (ПР №10).
- Пользователи и роли: администратор и оператор, создание сотрудников, смена роли, блокировка, удаление, журнал действий (ПР №11).
- Аналитика: графики Chart.js по показаниям, потреблению и оплате (ПР №12).

## Быстрый старт (разработка)

Нужны PHP 8.1+ с `pdo_mysql`, MySQL 8 или MariaDB 10.5+, Node.js 22.18+ или 24.

```sh
# 1. База данных
mysql -u root -p < sql/schema.sql
mysql -u root -p < sql/seed.sql
mysql -u root -p -e "CREATE USER 'meters'@'localhost' IDENTIFIED BY 'meters';
                     GRANT ALL ON meters.* TO 'meters'@'localhost';"

# 2. API и публичный сайт (из корня проекта)
php -S localhost:8080 api/dev-router.php
#    сайт: http://localhost:8080/   API: http://localhost:8080/api

# 3. Админ-панель (второй терминал)
cd meters-admin
npm install
npm run dev
#    http://localhost:5173
```

Тестовые учётные записи:

| Роль | Телефон | Пароль |
|---|---|---|
| Администратор | +7 900 000-00-01 | admin12345 |
| Оператор | +7 916 100-20-30 | operator123 |
| Абонент Иван Петров — личный кабинет на сайте (в админку не допускается) | +7 912 345-67-89 | abonent123 |
| Другие абоненты | см. `sql/seed.sql` | abonent123 |

## Настройка

### API

Настройки читаются из переменных окружения или из файла `api/config.local.php` (образец — `api/config.local.example.php`, в git не попадает):

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | `127.0.0.1`, `3306`, `meters`, `meters`, `meters` | подключение к БД |
| `JWT_SECRET` | dev-ключ | секрет подписи токенов — **на хостинге обязательно свой** |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | адреса админки на другом домене |
| `UPLOADS_DIR`, `UPLOADS_URL` | `uploads/` в корне сайта | где хранить фото и по какому адресу их отдавать |
| `API_DEBUG` | — | `1` — показывать текст исключений в ответе 500 |

### Админ-панель

Файлы `meters-admin/.env` (разработка) и `meters-admin/.env.production` (сборка):

| Переменная | Разработка | Production | Назначение |
|---|---|---|---|
| `VITE_API_URL` | `http://localhost:8080/api` | `/api` | адрес API |
| `VITE_BASE` | `/` | `/admin/` | путь, по которому открывается админка |
| `VITE_PUBLIC_URL` | `http://localhost:8080/` | `/` | ссылка «Публичный сайт» |
| `VITE_USE_MOCKS` | `false` | `false` | `true` — демо-данные без сервера (только базовые функции ЛР №7) |

## REST API

Все ответы — JSON. Ошибки: `{ "error": "текст" }`, для 422 дополнительно `"fields": { "поле": "сообщение" }`.
Защищённые маршруты требуют заголовок `Authorization: Bearer <токен>`.

| Метод и путь | Доступ | Назначение |
|---|---|---|
| `POST /api/auth/login` | все | вход `{ phone, password }` → `{ accessToken, expiresIn, user }` |
| `POST /api/auth/logout`, `GET /api/auth/me` | сотрудник | выход (токен отзывается), текущий пользователь |
| `GET /api/dashboard` | сотрудник | сводка для дашборда |
| `GET /api/stats/overview`, `/monthly`, `/top`, `/activity` | сотрудник | статистика для аналитики |
| `GET, POST /api/readings`; `GET, PUT, DELETE /api/readings/{id}` | сотрудник | показания |
| `PATCH /api/readings/{id}/status` | сотрудник | модерация `{ status, comment }` |
| `POST, DELETE /api/readings/{id}/photo` | сотрудник | фото счётчика (multipart, поле `photo`) |
| `GET, POST /api/meters`; `GET, PUT, DELETE /api/meters/{id}` | сотрудник | счётчики |
| `GET /api/users`, `GET /api/users/{id}`, `PUT /api/users/{id}` | сотрудник | пользователи (блокировка и роль — только admin) |
| `POST /api/users`, `PUT /api/users/{id}/role`, `DELETE /api/users/{id}` | admin | сотрудники и роли |
| `GET /api/audit-log` | admin | журнал действий |
| `GET /api/tariffs`; `POST, PUT, DELETE /api/tariffs[/{id}]` | сотрудник / admin | тарифы |
| `GET /api/receipts`; `PUT /api/receipts/{id}` | сотрудник | квитанции |
| `GET, POST /api/notifications` | сотрудник | уведомления абонентам |
| `POST /api/cabinet/login` | все | вход абонента в личный кабинет (сотрудникам — 403) |
| `POST /api/cabinet/logout`, `GET /api/cabinet/me` | абонент | выход, профиль |
| `GET /api/cabinet/summary` | абонент | сводка для главной: потребление за 12 мес., долг, напоминания |
| `GET /api/cabinet/meters` | абонент | свои счётчики: последнее показание, тариф, можно ли передавать |
| `GET, POST /api/cabinet/readings` | абонент | своя история (`?period=2026-11\|2026`) и передача показания |
| `POST /api/cabinet/readings/{id}/photo` | абонент | фото к своему показанию на проверке |
| `GET /api/cabinet/receipts`, `/api/cabinet/receipts/{id}` | абонент | свои квитанции, квитанция со строками |
| `GET /api/cabinet/notifications` | абонент | сообщения УК |

Списки поддерживают постраничный вывод: `?page=2&perPage=20&sort=amount&order=desc&q=Петров` плюс фильтры
(`status`, `resource`, `role`, `period` и др.). Ответ: `{ data: [...], meta: { page, perPage, total, pages } }`.
Без параметра `page` возвращается полный массив. Подробнее — `api/README.md`.

## Сборка админки

```sh
cd meters-admin
npm run build        # production-сборка в meters-admin/dist (base = /admin/)
npm run preview      # локальный просмотр сборки
```

## Деплой на хостинг (Apache + PHP + MySQL)

```sh
bash deploy/build.sh            # собирает build/site (сайт + api + uploads + admin) и build/sql
```

1. Загрузить содержимое `build/site` в корень сайта (FTP, rsync, панель хостинга).
2. Создать базу и импортировать `build/sql/schema.sql` и `build/sql/seed.sql` (или только схему — для «чистого» сайта).
3. Создать `api/config.local.php` по образцу `config.local.example.php`: пароль БД и **свой** `JWT_SECRET`
   (`php -r "echo bin2hex(random_bytes(32));"`). Либо задать переменные через `SetEnv` (пример — `deploy/apache-vhost.conf`).
4. Дать PHP права на запись в каталог `uploads/readings`.
5. Проверить: `https://сайт/api/` отвечает JSON, `https://сайт/admin/` открывает вход.

Что уже настроено в `.htaccess`:

- `api/.htaccess` — все запросы `/api/*` в `index.php`, передача заголовка `Authorization`, запрет доступа к `core/`, `models/`, `controllers/`, `tests/` и файлам настроек, параметры PHP (лимиты загрузки, ошибки только в лог); для PHP-FPM те же параметры в `api/.user.ini`;
- `admin/.htaccess` (из `meters-admin/public/`) — маршруты Vue Router (`/admin/readings` → `index.html`), кеширование файлов сборки;
- `uploads/.htaccess` — запрет выполнения скриптов в каталоге загрузок;
- корневой `.htaccess` — запрет доступа к скрытым файлам, `sql/`, `deploy/`, исходникам админки, заголовки безопасности.

Админка и API работают на одном домене, поэтому CORS на хостинге не нужен.
Если админка размещается на другом домене, укажите его в `CORS_ALLOWED_ORIGINS`.

## Тесты

```sh
bash api/tests/smoke.sh                 # 102 проверки REST API, включая личный кабинет (нужны curl, jq и запущенный API)
cd api && phpunit                       # unit-тесты PHP: JWT, валидатор, пагинация, телефоны
cd meters-admin && npm test             # unit-тесты Vue (Vitest): маска телефона, JWT, права, форматирование
```

## Тестовые данные

`sql/seed.sql` создаётся скриптом `python3 sql/generate_seed.py > sql/seed.sql`: 22 пользователя, 48 счётчиков,
показания за 12 месяцев, квитанции и журнал действий. Даты отсчитываются от дня импорта, поэтому данные всегда «свежие».
Для базы, созданной до ПР №10, есть миграция `sql/migrations/2026-12_pr10_pr11.sql`.
