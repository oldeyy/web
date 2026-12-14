<?php
/**
 * Статистика для страницы «Аналитика» (ПР №12). Доступ: любой сотрудник.
 *
 *   GET /api/stats/overview              — ключевые показатели (карточки)
 *   GET /api/stats/monthly?months=12     — помесячно: показания, потребление, начислено и оплачено
 *   GET /api/stats/top?resource=&limit=  — абоненты с наибольшим потреблением
 *   GET /api/stats/activity?days=30      — активность сотрудников по журналу действий
 *
 * Все расчёты делает база данных (COUNT, SUM, GROUP BY): в браузер уходят уже готовые
 * цифры для графиков, а не тысячи записей.
 */
class StatsController
{
    private function db(): PDO
    {
        return Database::pdo();
    }

    /** Ключевые показатели. */
    public function overview(Request $request): void
    {
        $db = $this->db();
        $one = fn (string $sql) => $db->query($sql)->fetchColumn();

        $readingsByStatus = array_fill_keys(Reading::STATUSES, 0);
        foreach ($db->query('SELECT status, COUNT(*) c FROM readings GROUP BY status') as $row) {
            $readingsByStatus[$row['status']] = (int) $row['c'];
        }
        $receiptsByStatus = array_fill_keys(Receipt::STATUSES, ['count' => 0, 'amount' => 0.0]);
        foreach ($db->query('SELECT status, COUNT(*) c, SUM(amount) s FROM receipts GROUP BY status') as $row) {
            $receiptsByStatus[$row['status']] = ['count' => (int) $row['c'], 'amount' => (float) $row['s']];
        }
        $metersByResource = array_fill_keys(Meter::RESOURCES, 0);
        foreach ($db->query("SELECT resource, COUNT(*) c FROM meters WHERE status <> 'disabled' GROUP BY resource") as $row) {
            $metersByResource[$row['resource']] = (int) $row['c'];
        }

        $checked = $readingsByStatus['approved'] + $readingsByStatus['rejected'];
        Response::json([
            'abonents'         => (int) $one("SELECT COUNT(*) FROM users WHERE role = 'abonent'"),
            'staff'            => (int) $one("SELECT COUNT(*) FROM users WHERE role <> 'abonent'"),
            'meters'           => array_sum($metersByResource),
            'metersByResource' => $metersByResource,
            'readingsTotal'    => array_sum($readingsByStatus),
            'readingsByStatus' => $readingsByStatus,
            // Доля принятых среди проверенных, %
            'approvalRate'     => $checked ? round($readingsByStatus['approved'] / $checked * 100, 1) : 0,
            'receiptsByStatus' => $receiptsByStatus,
            // Собираемость: оплачено / начислено, %
            'collectionRate'   => ($total = array_sum(array_column($receiptsByStatus, 'amount')))
                ? round($receiptsByStatus['paid']['amount'] / $total * 100, 1) : 0,
            'withPhoto'        => (int) $one('SELECT COUNT(*) FROM readings WHERE photo IS NOT NULL'),
        ]);
    }

    /** Помесячная статистика за последние N месяцев (по умолчанию 12, не больше 24). */
    public function monthly(Request $request): void
    {
        $months = min(24, max(1, (int) ($request->query['months'] ?? 12)));
        $db = $this->db();

        // Список месяцев ГГГГ-ММ от старого к новому — чтобы на графике не было «дыр» в пустые месяцы
        $labels = [];
        for ($i = $months - 1; $i >= 0; $i--) {
            $labels[] = date('Y-m', strtotime("first day of -$i month"));
        }
        $empty = array_fill_keys($labels, 0);
        $byResource = fn () => array_fill_keys(Meter::RESOURCES, $empty);

        // Показания и потребление по месяцам и ресурсам (только принятые — их сумма идёт в начисления)
        $stmt = $db->prepare("SELECT DATE_FORMAT(r.reading_date, '%Y-%m') ym, m.resource,
                       COUNT(*) cnt,
                       SUM(GREATEST(r.current_value - r.prev_value, 0)) consumption,
                       SUM(ROUND(GREATEST(r.current_value - r.prev_value, 0) * r.tariff, 2)) amount
                FROM readings r JOIN meters m ON m.id = r.meter_id
                WHERE r.status = 'approved' AND r.reading_date >= :from
                GROUP BY ym, m.resource");
        $stmt->execute(['from' => $labels[0] . '-01']);
        $readings = $byResource();
        $consumption = $byResource();
        $accrued = $empty;
        foreach ($stmt as $row) {
            if (!isset($empty[$row['ym']])) {
                continue;
            }
            $readings[$row['resource']][$row['ym']] = (int) $row['cnt'];
            $consumption[$row['resource']][$row['ym']] = (float) $row['consumption'];
            $accrued[$row['ym']] += (float) $row['amount'];
        }

        // Оплачено по периодам квитанций
        $stmt = $db->prepare("SELECT period, SUM(amount) s FROM receipts WHERE status = 'paid' AND period >= :from GROUP BY period");
        $stmt->execute(['from' => $labels[0]]);
        $paid = $empty;
        foreach ($stmt as $row) {
            if (isset($paid[$row['period']])) {
                $paid[$row['period']] = (float) $row['s'];
            }
        }

        $values = fn (array $a) => array_values(array_map(fn ($v) => is_float($v) ? round($v, 2) : $v, $a));
        Response::json([
            'labels'      => $labels,
            'readings'    => array_map($values, $readings),
            'consumption' => array_map($values, $consumption),
            'accrued'     => $values($accrued),
            'paid'        => $values($paid),
        ]);
    }

    /** Топ абонентов по потреблению ресурса за последние 12 месяцев. */
    public function top(Request $request): void
    {
        $resource = in_array($request->query['resource'] ?? '', Meter::RESOURCES, true) ? $request->query['resource'] : 'electricity';
        $limit = min(20, max(1, (int) ($request->query['limit'] ?? 10)));

        $stmt = $this->db()->prepare("SELECT u.id, u.name, u.address,
                       SUM(GREATEST(r.current_value - r.prev_value, 0)) consumption,
                       SUM(ROUND(GREATEST(r.current_value - r.prev_value, 0) * r.tariff, 2)) amount
                FROM readings r JOIN meters m ON m.id = r.meter_id JOIN users u ON u.id = m.user_id
                WHERE r.status = 'approved' AND m.resource = :resource
                  AND r.reading_date >= CURDATE() - INTERVAL 12 MONTH
                GROUP BY u.id, u.name, u.address
                ORDER BY consumption DESC
                LIMIT $limit");
        $stmt->execute(['resource' => $resource]);

        Response::json([
            'resource' => $resource,
            'unit'     => Tariff::UNITS[$resource],
            'items'    => array_map(fn ($r) => [
                'id'          => (int) $r['id'],
                'name'        => $r['name'],
                'address'     => $r['address'],
                'consumption' => (float) $r['consumption'],
                'amount'      => (float) $r['amount'],
            ], $stmt->fetchAll()),
        ]);
    }

    /**
     * Активность сотрудников за N дней по журналу действий (ПР №11):
     * сколько было входов, проверок показаний и прочих изменений в каждый день.
     */
    public function activity(Request $request): void
    {
        $days = min(90, max(7, (int) ($request->query['days'] ?? 30)));
        $labels = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $labels[] = date('Y-m-d', strtotime("-$i day"));
        }
        $series = ['logins' => array_fill_keys($labels, 0), 'moderation' => array_fill_keys($labels, 0), 'changes' => array_fill_keys($labels, 0)];

        // Только действия сотрудников: вход абонентов в личный кабинет и их показания сюда не входят
        $stmt = $this->db()->prepare("SELECT DATE(a.created_at) d, a.action, COUNT(*) c FROM audit_log a
                JOIN users u ON u.id = a.user_id AND u.role <> 'abonent'
                WHERE a.created_at >= CURDATE() - INTERVAL :days DAY GROUP BY d, a.action");
        $stmt->execute(['days' => $days - 1]);
        foreach ($stmt as $row) {
            if (!isset($series['logins'][$row['d']])) {
                continue;
            }
            $group = match (true) {
                str_starts_with($row['action'], 'auth.') => 'logins',
                in_array($row['action'], ['reading.approve', 'reading.reject'], true) => 'moderation',
                default => 'changes',
            };
            $series[$group][$row['d']] += (int) $row['c'];
        }

        Response::json(['labels' => $labels] + array_map('array_values', $series));
    }
}
