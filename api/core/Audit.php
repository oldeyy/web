<?php
/**
 * Журнал действий сотрудников (ПР №11).
 *
 * Каждое изменение данных через админ-панель записывается в таблицу audit_log:
 * кто (user_id), что сделал (action), с какой записью (entity + entity_id), подробности (details),
 * с какого IP и когда. По журналу администратор может разобраться, кто отклонил показание
 * или поменял тариф. Дополнительно строка выводится в лог PHP (консоль сервера).
 *
 * Коды действий: auth.login, reading.approve, user.role, tariff.update и т.п. —
 * их русские названия хранятся в админке (src/utils/audit.js).
 */
class Audit
{
    /**
     * @param int|null $userId   кто выполнил действие (из токена: $request->user['sub'])
     * @param string   $action   код действия, например 'reading.reject'
     * @param string   $entity   тип записи: 'readings', 'users', ...
     * @param int|null $entityId id изменённой записи
     * @param array    $details  подробности: было/стало, причина и т.п.
     */
    public static function log(?int $userId, string $action, ?string $entity = null, ?int $entityId = null, array $details = []): void
    {
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        try {
            Database::pdo()->prepare(
                'INSERT INTO audit_log (user_id, action, entity, entity_id, details, ip)
                 VALUES (:user_id, :action, :entity, :entity_id, :details, :ip)'
            )->execute([
                'user_id'   => $userId,
                'action'    => $action,
                'entity'    => $entity,
                'entity_id' => $entityId,
                'details'   => $details ? json_encode($details, JSON_UNESCAPED_UNICODE) : null,
                'ip'        => $ip,
            ]);
        } catch (Throwable $e) {
            // Сбой журнала не должен ломать основное действие пользователя
            error_log('[audit] не удалось записать: ' . $e->getMessage());
        }
        // Та же запись — в лог сервера (при php -S видна прямо в терминале)
        error_log(sprintf('[audit] user#%s %s %s#%s %s', $userId ?? '-', $action, $entity ?? '-', $entityId ?? '-',
            $details ? json_encode($details, JSON_UNESCAPED_UNICODE) : ''));
    }
}
