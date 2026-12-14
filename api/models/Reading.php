<?php
/**
 * Показания счётчиков. При чтении присоединяются номер и ресурс счётчика, ФИО абонента,
 * а расход и сумма вычисляются в SQL: consumption = current - prev, amount = consumption * tariff.
 */
class Reading extends Model
{
    protected const TABLE = 'readings';
    protected const FIELDS = [
        'meterId'     => 'meter_id',
        'date'        => 'reading_date',
        'prev'        => 'prev_value',
        'current'     => 'current_value',
        'tariff'      => 'tariff',
        'responsible' => 'responsible',
        'status'      => 'status',
        'comment'     => 'comment',
    ];
    protected const CASTS = [
        'meterId' => 'int', 'prev' => 'float', 'current' => 'float', 'tariff' => 'float',
        'consumption' => 'float', 'amount' => 'float',
    ];

    public const STATUSES = ['pending', 'approved', 'rejected'];

    /** Сортировка списка (ПР №10): поле в запросе ?sort= => SQL-выражение. */
    protected const SORTABLE = [
        'date'        => 't.reading_date',
        'userName'    => 'u.name',
        'meterNumber' => 'm.number',
        'consumption' => 'consumption',
        'amount'      => 'amount',
        'status'      => 't.status',
    ];
    /** Поиск ?q= : по ФИО абонента, номеру счётчика и ответственному. */
    protected const SEARCHABLE = ['u.name', 'm.number', 't.responsible'];
    protected const DEFAULT_SORT = 'date';

    protected static function selectSql(): string
    {
        return 'SELECT t.id, t.meter_id AS meterId, t.reading_date AS date, t.prev_value AS prev,
                       t.current_value AS current, t.tariff, t.responsible, t.status, t.comment, t.photo,
                       m.number AS meterNumber, m.resource, u.name AS userName,
                       GREATEST(t.current_value - t.prev_value, 0) AS consumption,
                       ROUND(GREATEST(t.current_value - t.prev_value, 0) * t.tariff, 2) AS amount
                FROM readings t
                JOIN meters m ON m.id = t.meter_id
                JOIN users u ON u.id = m.user_id';
    }

    /** К записи добавляется полный адрес фото для браузера (или null, если фото нет). */
    protected static function cast(array $row): array
    {
        $row = parent::cast($row);
        $row['photoUrl'] = Upload::url($row['photo'] ?? null);
        return $row;
    }

    /**
     * Условия фильтрации списка из параметров запроса: ?status=&resource=&meterId=&from=&to=
     * Возвращает [условия WHERE, значения параметров] для Model::paginate().
     */
    public static function filters(array $q): array
    {
        $where = [];
        $params = [];
        if (in_array($q['status'] ?? '', self::STATUSES, true)) {
            $where[] = 't.status = :status';
            $params['status'] = $q['status'];
        }
        if (in_array($q['resource'] ?? '', Meter::RESOURCES, true)) {
            $where[] = 'm.resource = :resource';
            $params['resource'] = $q['resource'];
        }
        if (!empty($q['meterId'])) {
            $where[] = 't.meter_id = :meterId';
            $params['meterId'] = (int) $q['meterId'];
        }
        if (!empty($q['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $q['from'])) {
            $where[] = 't.reading_date >= :from';
            $params['from'] = $q['from'];
        }
        if (!empty($q['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $q['to'])) {
            $where[] = 't.reading_date <= :to';
            $params['to'] = $q['to'];
        }
        return [$where, $params];
    }

    /** Записывает путь к фото (поле photo не входит в FIELDS, поэтому меняется только здесь). */
    public static function setPhoto(int $id, ?string $path): array
    {
        static::db()->prepare('UPDATE readings SET photo = :photo WHERE id = :id')->execute(['photo' => $path, 'id' => $id]);
        return static::find($id);
    }

    /** Список с фильтрами по статусу, ресурсу и счётчику; новые записи первыми. */
    public static function search(array $f): array
    {
        $where = [];
        $params = [];
        if (!empty($f['status'])) {
            $where[] = 't.status = :status';
            $params['status'] = $f['status'];
        }
        if (!empty($f['resource'])) {
            $where[] = 'm.resource = :resource';
            $params['resource'] = $f['resource'];
        }
        if (!empty($f['meterId'])) {
            $where[] = 't.meter_id = :meterId';
            $params['meterId'] = (int) $f['meterId'];
        }
        $sql = static::selectSql() . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
            . ' ORDER BY t.reading_date DESC, t.id DESC';
        if (!empty($f['limit'])) {
            $sql .= ' LIMIT ' . max(1, (int) $f['limit']);
        }
        $stmt = static::db()->prepare($sql);
        $stmt->execute($params);
        return array_map([static::class, 'cast'], $stmt->fetchAll());
    }

    /** Последнее принятое показание счётчика — источник «предыдущих показаний». */
    public static function lastApproved(int $meterId): ?array
    {
        $rows = static::search(['meterId' => $meterId, 'status' => 'approved', 'limit' => 1]);
        return $rows[0] ?? null;
    }
}
