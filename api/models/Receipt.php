<?php
/** Квитанции (начисления абонентам за период). */
class Receipt extends Model
{
    protected const TABLE = 'receipts';
    protected const FIELDS = [
        'userId'   => 'user_id',
        'period'   => 'period',
        'amount'   => 'amount',
        'status'   => 'status',
        'issuedAt' => 'issued_at',
    ];
    protected const CASTS = ['userId' => 'int', 'amount' => 'float'];

    public const STATUSES = ['paid', 'unpaid', 'overdue'];

    /** Сортировка постраничного списка (ПР №10). */
    protected const SORTABLE = [
        'period'   => 't.period',
        'userName' => 'u.name',
        'amount'   => 't.amount',
        'status'   => 't.status',
        'issuedAt' => 't.issued_at',
    ];
    /** Поиск ?q= : по ФИО и лицевому счёту. */
    protected const SEARCHABLE = ['u.name', 'u.account'];
    protected const DEFAULT_SORT = 'period';

    /** Условия фильтрации: ?status=&period=&userId= */
    public static function filters(array $q): array
    {
        $where = [];
        $params = [];
        if (in_array($q['status'] ?? '', self::STATUSES, true)) {
            $where[] = 't.status = :status';
            $params['status'] = $q['status'];
        }
        if (!empty($q['period']) && preg_match('/^\d{4}-\d{2}$/', $q['period'])) {
            $where[] = 't.period = :period';
            $params['period'] = $q['period'];
        }
        if (!empty($q['userId'])) {
            $where[] = 't.user_id = :userId';
            $params['userId'] = (int) $q['userId'];
        }
        return [$where, $params];
    }

    /** Сумма квитанций по тем же фильтрам — для строки «Итого» под таблицей. */
    public static function total(array $where, array $params): float
    {
        $sql = 'SELECT COALESCE(SUM(t.amount), 0) FROM receipts t JOIN users u ON u.id = t.user_id'
            . ($where ? ' WHERE ' . implode(' AND ', $where) : '');
        $stmt = static::db()->prepare($sql);
        $stmt->execute($params);
        return (float) $stmt->fetchColumn();
    }

    /** Список периодов (ГГГГ-ММ), за которые есть квитанции, — для фильтра «Период». */
    public static function periods(): array
    {
        return static::db()->query('SELECT DISTINCT period FROM receipts ORDER BY period DESC')->fetchAll(PDO::FETCH_COLUMN);
    }

    protected static function selectSql(): string
    {
        return 'SELECT t.id, t.user_id AS userId, t.period, t.amount, t.status, t.issued_at AS issuedAt,
                       u.name AS userName, u.account
                FROM receipts t JOIN users u ON u.id = t.user_id';
    }
}
