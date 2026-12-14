<?php
/** GET /api/audit-log — журнал действий сотрудников (ПР №11). Доступ: только администратор (см. routes.php). */
class AuditController
{
    public function index(Request $request): void
    {
        [$where, $params] = AuditLog::filters($request->query);
        Response::json(AuditLog::paginate(AuditLog::listQuery($request->query), $where, $params));
    }
}
