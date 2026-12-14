#!/usr/bin/env python3
"""
Генератор тестовых данных sql/seed.sql для сайта «Все счётчики».

Запуск из корня проекта:  python3 sql/generate_seed.py > sql/seed.sql

Что создаётся:
- 22 пользователя (администратор, оператор, 20 абонентов) и 48 счётчиков — неизменный набор,
  на него опираются smoke-тесты API (api/tests/smoke.sh);
- показания за последние 12 месяцев (по одному в месяц на каждый счётчик);
- квитанции за каждый прошедший месяц, уведомление и записи журнала действий.

Все даты показаний, квитанций и журнала записываются относительно дня импорта (CURDATE(), NOW()),
поэтому демо-данные всегда «свежие»: в любой день импорта есть показания за последние дни
и история за год для графиков аналитики.
Генератор детерминирован (random.seed), повторный запуск даёт тот же файл.
"""
import json
import random

random.seed(2026)

# Пользователи и счётчики (пароли: admin12345, operator123, abonent123 — хранятся как bcrypt-хэши)
USERS_AND_METERS = r"""
INSERT INTO users (id, name, phone, password_hash, account, address, role, status, created_at) VALUES
(1, 'Администратор', '79000000001', '$2y$10$NrhkHNqYIQu8eV4uCBGzwecdARWUMQGDy.ohfxUg17vrEIDPawpr6', NULL, NULL, 'admin', 'active', '2026-01-10 09:00:00'),
(2, 'Дмитрий Соколов', '79161002030', '$2y$10$Y1z/Nw7QkLlKrdubPVZS3eyplX87Avsmud/1rUFp12QQ6i8EHzt7W', NULL, NULL, 'operator', 'active', '2026-03-05 10:00:00'),
(3, 'Иван Петров', '79123456789', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002345', 'ул. Ленина, 10, кв. 41', 'abonent', 'active', '2026-02-14 12:00:00'),
(4, 'Мария Смирнова', '79749586960', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002346', 'пр. Мира, 4, кв. 111', 'abonent', 'active', '2026-06-29 12:00:00'),
(5, 'Алексей Кузнецов', '79234746093', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002347', 'ул. Садовая, 3, кв. 77', 'abonent', 'blocked', '2026-09-01 12:00:00'),
(6, 'Ольга Волкова', '79898056747', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002348', 'ул. Гагарина, 27, кв. 74', 'abonent', 'active', '2026-08-03 12:00:00'),
(7, 'Екатерина Лебедева', '79809236009', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002349', 'ул. Пушкина, 15, кв. 99', 'abonent', 'active', '2026-07-26 12:00:00'),
(8, 'Сергей Новиков', '79858400346', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002350', 'ул. Ленина, 10, кв. 1', 'abonent', 'active', '2026-03-17 12:00:00'),
(9, 'Анна Морозова', '79882354318', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002351', 'пр. Мира, 4, кв. 37', 'abonent', 'active', '2026-02-12 12:00:00'),
(10, 'Павел Козлов', '79228543956', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002352', 'ул. Садовая, 3, кв. 105', 'abonent', 'active', '2026-01-17 12:00:00'),
(11, 'Татьяна Белова', '79979225646', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002353', 'ул. Гагарина, 27, кв. 41', 'abonent', 'active', '2026-07-07 12:00:00'),
(12, 'Николай Орлов', '79367664202', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002354', 'ул. Пушкина, 15, кв. 45', 'abonent', 'active', '2026-03-20 12:00:00'),
(13, 'Дарья Кузнецова', '79557314012', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002355', 'ул. Ленина, 10, кв. 66', 'abonent', 'active', '2026-07-24 12:00:00'),
(14, 'Игорь Никитин', '79912280435', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002356', 'пр. Мира, 4, кв. 44', 'abonent', 'active', '2026-07-19 12:00:00'),
(15, 'Роман Фёдоров', '79215900991', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002357', 'ул. Садовая, 3, кв. 59', 'abonent', 'active', '2026-03-29 12:00:00'),
(16, 'Елена Соколова', '79286184138', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002358', 'ул. Гагарина, 27, кв. 109', 'abonent', 'active', '2026-01-21 12:00:00'),
(17, 'Максим Андреев', '79577099226', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002359', 'ул. Пушкина, 15, кв. 55', 'abonent', 'active', '2026-05-13 12:00:00'),
(18, 'Наталья Егорова', '79217690306', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002360', 'ул. Ленина, 10, кв. 75', 'abonent', 'active', '2026-08-31 12:00:00'),
(19, 'Виктор Павлов', '79809362688', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002361', 'пр. Мира, 4, кв. 15', 'abonent', 'active', '2026-08-25 12:00:00'),
(20, 'Юлия Семёнова', '79649495290', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002362', 'ул. Садовая, 3, кв. 97', 'abonent', 'active', '2026-08-08 12:00:00'),
(21, 'Андрей Голубев', '79869238128', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002363', 'ул. Гагарина, 27, кв. 118', 'abonent', 'active', '2026-04-26 12:00:00'),
(22, 'Светлана Виноградова', '79775339316', '$2y$10$WkyrZy5.89CvRqAfwo7G7.XAWZZRxTgirVkVOlz7BRzfYiZojtQDq', '1002364', 'ул. Пушкина, 15, кв. 54', 'abonent', 'active', '2026-08-19 12:00:00');

INSERT INTO meters (id, number, resource, user_id, installed_at, verified_until, status) VALUES
(1, '53048', 'water', 3, '2022-05-12', '2028-05-12', 'active'),
(2, '56845', 'electricity', 3, '2021-03-01', '2026-12-01', 'active'),
(3, '61002', 'gas', 3, '2020-08-20', '2030-08-20', 'active'),
(4, '69240', 'electricity', 4, '2022-09-17', '2038-09-17', 'active'),
(5, '60415', 'water', 4, '2023-04-25', '2026-11-30', 'verification'),
(6, '60800', 'gas', 4, '2024-09-22', '2034-09-22', 'active'),
(7, '61680', 'electricity', 5, '2024-10-14', '2040-10-14', 'active'),
(8, '67701', 'water', 5, '2020-08-08', '2026-08-08', 'active'),
(9, '61999', 'electricity', 6, '2024-12-15', '2040-12-15', 'active'),
(10, '67690', 'water', 6, '2024-09-09', '2027-01-15', 'active'),
(11, '65040', 'electricity', 7, '2023-11-17', '2039-11-17', 'active'),
(12, '67846', 'water', 7, '2025-07-14', '2031-07-14', 'active'),
(13, '64407', 'gas', 7, '2019-01-05', '2029-01-05', 'disabled'),
(14, '69785', 'electricity', 8, '2022-09-16', '2038-09-16', 'active'),
(15, '65897', 'water', 8, '2020-05-23', '2026-05-23', 'active'),
(16, '68376', 'electricity', 9, '2025-08-26', '2041-08-26', 'active'),
(17, '67114', 'water', 9, '2023-11-02', '2029-11-02', 'active'),
(18, '65188', 'electricity', 10, '2022-02-15', '2038-02-15', 'active'),
(19, '68440', 'water', 10, '2021-08-06', '2027-08-06', 'active'),
(20, '67850', 'electricity', 11, '2019-11-09', '2035-11-09', 'active'),
(21, '68166', 'water', 11, '2021-02-07', '2027-02-07', 'active'),
(22, '66738', 'electricity', 12, '2020-08-01', '2036-08-01', 'active'),
(23, '61510', 'water', 12, '2019-08-19', '2025-08-19', 'active'),
(24, '61360', 'electricity', 13, '2023-04-08', '2039-04-08', 'active'),
(25, '61979', 'water', 13, '2023-01-25', '2029-01-25', 'active'),
(26, '64399', 'electricity', 14, '2024-11-12', '2040-11-12', 'active'),
(27, '62535', 'water', 14, '2019-06-22', '2025-06-22', 'active'),
(28, '68060', 'electricity', 15, '2024-12-05', '2040-12-05', 'active'),
(29, '68942', 'water', 15, '2020-08-19', '2026-08-19', 'active'),
(30, '69799', 'gas', 15, '2024-09-10', '2034-09-10', 'active'),
(31, '61383', 'electricity', 16, '2022-11-06', '2038-11-06', 'active'),
(32, '62217', 'water', 16, '2025-10-10', '2031-10-10', 'active'),
(33, '66396', 'electricity', 17, '2025-03-17', '2041-03-17', 'active'),
(34, '63222', 'water', 17, '2022-01-04', '2028-01-04', 'active'),
(35, '61203', 'gas', 17, '2019-06-21', '2029-06-21', 'active'),
(36, '65790', 'electricity', 18, '2025-01-01', '2041-01-01', 'active'),
(37, '68362', 'water', 18, '2022-06-22', '2028-06-22', 'active'),
(38, '65341', 'gas', 18, '2019-08-15', '2029-08-15', 'active'),
(39, '69365', 'electricity', 19, '2023-03-05', '2039-03-05', 'active'),
(40, '69687', 'water', 19, '2023-04-14', '2029-04-14', 'active'),
(41, '67517', 'electricity', 20, '2023-04-22', '2039-04-22', 'active'),
(42, '61138', 'water', 20, '2023-07-02', '2029-07-02', 'active'),
(43, '62840', 'gas', 20, '2019-11-18', '2029-11-18', 'active'),
(44, '60789', 'electricity', 21, '2022-11-07', '2038-11-07', 'active'),
(45, '67927', 'water', 21, '2024-11-01', '2030-11-01', 'active'),
(46, '68682', 'gas', 21, '2020-09-05', '2030-09-05', 'active'),
(47, '62627', 'electricity', 22, '2024-03-13', '2040-03-13', 'active'),
(48, '64469', 'water', 22, '2022-09-14', '2028-09-14', 'active');
"""

MONTHS = 12                                                                   # глубина истории, месяцев
TARIFF = {'electricity': 5, 'water': 150, 'gas': 640}                         # ₽ за единицу ресурса
INCREMENT = {'electricity': (150, 320), 'water': (4, 12), 'gas': (3, 15)}     # расход за месяц
START = {'electricity': (1000, 9000), 'water': (50, 400), 'gas': (100, 900)}  # начальные показания
# Демо-фото счётчиков (uploads/readings/sample-N.jpg) — к свежим показаниям «абонент приложил фото»
SAMPLE_PHOTO = {'electricity': ['readings/sample-1.jpg', 'readings/sample-4.jpg'],
                'water': ['readings/sample-2.jpg'], 'gas': ['readings/sample-3.jpg']}
# Сезонность: зимой электричества и газа расходуется больше (индекс — сколько месяцев назад)
SEASON = [1.25, 1.2, 1.05, 0.95, 0.85, 0.8, 0.8, 0.85, 0.95, 1.05, 1.15, 1.25]


def parse_rows(sql, table):
    """Разбирает строки VALUES (...) нужной таблицы из блока INSERT."""
    block = sql[sql.index('INSERT INTO ' + table):]
    block = block[:block.index(';\n')]
    rows = []
    for line in block.splitlines()[1:]:
        line = line.strip().rstrip(',')
        if line.startswith('('):
            rows.append([v.strip().strip("'") for v in line[1:-1].split(', ')])
    return rows


def q(value):
    """Значение в кавычках для SQL (или NULL)."""
    return 'NULL' if value is None else "'" + str(value).replace("'", "''") + "'"


def day(days_ago):
    """Дата относительно дня импорта."""
    return 'CURDATE()' if days_ago == 0 else f'CURDATE() - INTERVAL {days_ago} DAY'


users = parse_rows(USERS_AND_METERS, 'users')
meters = parse_rows(USERS_AND_METERS, 'meters')
names = {int(u[0]): u[1] for u in users}

# ---------- Показания: на каждый работающий счётчик по одному в месяц ----------
# кортеж: (meter_id, days_ago, prev, current, tariff, responsible, status, comment, months_ago, photo)
readings = []
for m in meters:
    meter_id, resource, user_id, status = int(m[0]), m[2], int(m[3]), m[6]
    if status == 'disabled':
        continue                                   # выведенный счётчик показаний не передаёт
    value = random.randint(*START[resource])
    for months_ago in range(MONTHS - 1, -1, -1):
        # «месяц» = блок из 30 дней; внутри блока показание передано в случайный день
        days_ago = months_ago * 30 + random.randint(0, 9)
        if months_ago == 0 and random.random() < 0.55:
            continue                               # в текущем месяце показания передали ещё не все
        low, high = INCREMENT[resource]
        factor = SEASON[months_ago] if resource != 'water' else 1
        new = value + round(random.randint(low, high) * factor)
        state, comment = 'approved', ''
        if months_ago == 0:
            state = 'pending' if random.random() < 0.7 else 'approved'
        elif months_ago == 1 and random.random() < 0.08:
            state, comment = 'rejected', 'Фото счётчика не соответствует переданным показаниям'
        # фото есть у большинства показаний за последний месяц и у всех отклонённых
        photo = None
        if (months_ago == 0 and random.random() < 0.85) or state == 'rejected':
            photo = random.choice(SAMPLE_PHOTO[resource])
        readings.append((meter_id, days_ago, value, new, TARIFF[resource], names[user_id],
                         state, comment, months_ago, photo))
        if state != 'rejected':
            value = new                            # следующее показание продолжает от принятого

# ---------- Квитанции: сумма принятых показаний абонента за каждый прошедший месяц ----------
meter_user = {int(m[0]): int(m[3]) for m in meters}
amounts = {}
for r in readings:
    if r[6] == 'approved' and r[8] >= 1:
        key = (meter_user[r[0]], r[8])
        amounts[key] = amounts.get(key, 0) + (r[3] - r[2]) * r[4]
receipts = []
for (user_id, months_ago), amount in sorted(amounts.items()):
    if months_ago == 1:
        state = 'unpaid' if random.random() < 0.6 else 'paid'
    elif months_ago == 2:
        state = 'overdue' if random.random() < 0.15 else 'paid'
    else:
        state = 'paid'
    receipts.append((user_id, months_ago, round(amount, 2), state))

# ---------- Журнал действий сотрудников (ПР №11) ----------
approved_ids = [i + 1 for i, r in enumerate(readings) if r[8] == 1 and r[6] == 'approved']
rejected_ids = [i + 1 for i, r in enumerate(readings) if r[6] == 'rejected'] or approved_ids
ACTIONS = [
    # (кто, действие, сущность, id, подробности)
    (1, 'auth.login', None, None, {}),
    (1, 'tariff.update', 'tariffs', 1, {'price': 5}),
    (2, 'auth.login', None, None, {}),
    (2, 'reading.approve', 'readings', approved_ids[0], {}),
    (2, 'reading.approve', 'readings', approved_ids[1], {}),
    (2, 'reading.reject', 'readings', rejected_ids[0], {'comment': 'Фото счётчика не соответствует переданным показаниям'}),
    (1, 'user.role', 'users', 4, {'from': 'abonent', 'to': 'operator'}),
    (1, 'user.role', 'users', 4, {'from': 'operator', 'to': 'abonent'}),
    (1, 'user.block', 'users', 5, {}),
    (2, 'meter.create', 'meters', 48, {'number': '64469'}),
    (2, 'notification.send', 'notifications', 1, {'userId': None}),
    (1, 'receipt.update', 'receipts', 3, {'status': 'paid'}),
]
audit = []
for n, (user_id, action, entity, entity_id, details) in enumerate(ACTIONS):
    minutes_ago = (len(ACTIONS) - n) * 1440 + random.randint(0, 600)   # по одному действию в сутки
    audit.append((user_id, action, entity, entity_id, details, minutes_ago))

# ---------- Вывод SQL ----------
out = [
    '-- Тестовые данные. Файл создан скриптом sql/generate_seed.py — правьте генератор, а не этот файл.',
    '-- Пароли: admin12345 (администратор, +7 900 000-00-01), operator123 (оператор, +7 916 100-20-30),',
    '-- abonent123 (абоненты). Даты показаний, квитанций и журнала отсчитываются от дня импорта.',
    'USE meters;',
    'SET NAMES utf8mb4;',
    '',
    USERS_AND_METERS.strip(),
    '',
    "INSERT INTO tariffs (resource, name, price, unit, valid_from, valid_to) VALUES\n"
    "('electricity', 'Электроэнергия (однотарифный)', 5.00, 'кВт·ч', '2026-01-01', NULL),\n"
    "('water', 'Водоснабжение', 150.00, 'м³', '2026-01-01', NULL),\n"
    "('gas', 'Газоснабжение', 640.00, 'м³', '2026-01-01', NULL),\n"
    "('electricity', 'Электроэнергия (2025)', 4.60, 'кВт·ч', '2025-01-01', '2025-12-31');\n",
    'INSERT INTO readings (meter_id, reading_date, prev_value, current_value, tariff, responsible, status, comment, photo) VALUES\n'
    + ',\n'.join(f'({r[0]}, {day(r[1])}, {r[2]}, {r[3]}, {r[4]}, {q(r[5])}, {q(r[6])}, {q(r[7])}, {q(r[9])})'
                 for r in readings) + ';\n',
    'INSERT INTO receipts (user_id, period, amount, status, issued_at) VALUES\n'
    + ',\n'.join(f"({r[0]}, DATE_FORMAT(CURDATE() - INTERVAL {r[1]} MONTH, '%Y-%m'), {r[2]}, {q(r[3])}, "
                 f"DATE_FORMAT(CURDATE() - INTERVAL {r[1] - 1} MONTH, '%Y-%m-01'))" for r in receipts) + ';\n',
    "INSERT INTO notifications (user_id, message, sender_id, sent_at) VALUES\n"
    "(NULL, 'Напоминаем: показания счётчиков принимаются с 15 по 25 число месяца.', 1, NOW() - INTERVAL 19 DAY);\n",
    'INSERT INTO audit_log (user_id, action, entity, entity_id, details, ip, created_at) VALUES\n'
    + ',\n'.join(f"({a[0]}, {q(a[1])}, {q(a[2])}, {a[3] if a[3] is not None else 'NULL'}, "
                 f"{q(json.dumps(a[4], ensure_ascii=False))}, '127.0.0.1', NOW() - INTERVAL {a[5]} MINUTE)"
                 for a in audit) + ';\n',
]
print('\n'.join(out))
