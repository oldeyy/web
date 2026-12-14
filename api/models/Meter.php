<?php
/** Приборы учёта абонентов. */
class Meter extends Model
{
    protected const TABLE = 'meters';
    protected const FIELDS = [
        'number'        => 'number',
        'resource'      => 'resource',
        'userId'        => 'user_id',
        'installedAt'   => 'installed_at',
        'verifiedUntil' => 'verified_until',
        'status'        => 'status',
    ];
    protected const CASTS = ['userId' => 'int'];

    public const RESOURCES = ['electricity', 'water', 'gas'];
    public const STATUSES = ['active', 'verification', 'disabled'];

    /** Сортировка постраничного списка (ПР №10). */
    protected const SORTABLE = [
        'number'        => 't.number',
        'resource'      => 't.resource',
        'userName'      => 'u.name',
        'installedAt'   => 't.installed_at',
        'verifiedUntil' => 't.verified_until',
        'status'        => 't.status',
    ];
    /** Поиск ?q= : по номеру счётчика, ФИО и адресу абонента. */
    protected const SEARCHABLE = ['t.number', 'u.name', 'u.address'];
    protected const DEFAULT_SORT = 'number';

    /** Условия фильтрации: ?resource=&status=&userId= */
    public static function filters(array $q): array
    {
        $where = [];
        $params = [];
        if (in_array($q['resource'] ?? '', self::RESOURCES, true)) {
            $where[] = 't.resource = :resource';
            $params['resource'] = $q['resource'];
        }
        if (in_array($q['status'] ?? '', self::STATUSES, true)) {
            $where[] = 't.status = :status';
            $params['status'] = $q['status'];
        }
        if (!empty($q['userId'])) {
            $where[] = 't.user_id = :userId';
            $params['userId'] = (int) $q['userId'];
        }
        return [$where, $params];
    }

    /** К счётчику присоединяются ФИО и адрес абонента. */
    protected static function selectSql(): string
    {
        return 'SELECT t.id, t.number, t.resource, t.user_id AS userId, t.installed_at AS installedAt,
                       t.verified_until AS verifiedUntil, t.status, u.name AS userName, u.address
                FROM meters t JOIN users u ON u.id = t.user_id';
    }

    public static function numberExists(string $number, int $exceptId = 0): bool
    {
        return static::count('t.number = :n AND t.id <> :id', ['n' => $number, 'id' => $exceptId]) > 0;
    }

    /** Счётчики, поверка которых истекает в ближайшие $months месяцев. */
    public static function verificationSoon(int $months = 3): array
    {
        $stmt = static::db()->prepare(static::selectSql()
            . " WHERE t.status <> 'disabled' AND t.verified_until <= CURDATE() + INTERVAL :m MONTH
                ORDER BY t.verified_until");
        $stmt->execute(['m' => $months]);
        return array_map([static::class, 'cast'], $stmt->fetchAll());
    }
}
