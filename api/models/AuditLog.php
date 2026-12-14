<?php
/** Записи журнала действий (ПР №11) — только чтение: журнал нельзя менять через API. */
class AuditLog extends Model
{
    protected const TABLE = 'audit_log';
    protected const CASTS = ['userId' => 'int', 'entityId' => 'int'];

    protected const SORTABLE = [
        'createdAt' => 't.created_at',
        'action'    => 't.action',
        'userName'  => 'u.name',
    ];
    /** Поиск ?q= : по ФИО сотрудника, коду действия и IP. */
    protected const SEARCHABLE = ['u.name', 't.action', 't.ip'];
    protected const DEFAULT_SORT = 'createdAt';

    protected static function selectSql(): string
    {
        return 'SELECT t.id, t.user_id AS userId, u.name AS userName, u.role AS userRole, t.action, t.entity,
                       t.entity_id AS entityId, t.details, t.ip, t.created_at AS createdAt
                FROM audit_log t LEFT JOIN users u ON u.id = t.user_id';
    }

    /** details хранится в БД как JSON-текст — отдаём клиенту объектом. */
    protected static function cast(array $row): array
    {
        $row = parent::cast($row);
        $row['details'] = $row['details'] ? json_decode($row['details'], true) : new stdClass();
        return $row;
    }

    /** Фильтры: ?action=reading.approve | ?action=reading (все действия с показаниями) | ?userId= | ?from=&to= */
    public static function filters(array $q): array
    {
        $where = [];
        $params = [];
        if (!empty($q['action']) && preg_match('/^[a-z._]+$/', $q['action'])) {
            $where[] = '(t.action = :action OR t.action LIKE :actionPrefix)';
            $params['action'] = $q['action'];
            $params['actionPrefix'] = $q['action'] . '.%';
        }
        if (!empty($q['userId'])) {
            $where[] = 't.user_id = :userId';
            $params['userId'] = (int) $q['userId'];
        }
        if (!empty($q['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $q['from'])) {
            $where[] = 't.created_at >= :from';
            $params['from'] = $q['from'] . ' 00:00:00';
        }
        if (!empty($q['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $q['to'])) {
            $where[] = 't.created_at <= :to';
            $params['to'] = $q['to'] . ' 23:59:59';
        }
        return [$where, $params];
    }
}
