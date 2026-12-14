<?php
/**
 * Пользователи и роли (ПР №11).
 *
 * Права доступа (проверяются в routes.php и здесь):
 * - смотреть список пользователей — любой сотрудник (администратор и оператор);
 * - создавать сотрудников, менять роли, блокировать и удалять — только администратор.
 * Каждое изменение записывается в журнал действий (Audit::log).
 */
class UsersController
{
    /** GET /api/users?role=&status=  (с ?page= — постраничный список с поиском ?q=) */
    public function index(Request $request): void
    {
        if (!ListQuery::requested($request->query)) {
            Response::json(User::all(array_intersect_key($request->query, array_flip(['role', 'status']))));
        }
        [$where, $params] = User::filters($request->query);
        Response::json(User::paginate(User::listQuery($request->query, 'asc'), $where, $params));
    }

    public function show(Request $request): void
    {
        Response::json(User::findOrFail($request->id()));
    }

    /** POST /api/users { name, phone, password, role } — новый сотрудник (только администратор). */
    public function store(Request $request): void
    {
        $data = $request->json();
        $phone = User::normalizePhone((string) ($data['phone'] ?? ''));
        (new Validator($data))
            ->required('name', 'phone', 'password', 'role')
            ->in('role', User::STAFF_ROLES)
            ->custom('phone', strlen($phone) === 11, 'Номер телефона — 11 цифр')
            ->custom('password', strlen((string) ($data['password'] ?? '')) >= 8, 'Пароль — не менее 8 символов')
            ->validate();

        if (User::findByPhone($phone)) {
            throw new HttpException('Пользователь с таким номером телефона уже есть', 409);
        }
        $user = User::createStaff(trim($data['name']), $phone, $data['password'], $data['role']);
        Audit::log((int) $request->user['sub'], 'user.create', 'users', $user['id'], ['name' => $user['name'], 'role' => $user['role']]);
        Response::created($user);
    }

    /** PUT /api/users/{id} — статус (блокировка) и профиль; роль меняет только администратор. */
    public function update(Request $request): void
    {
        $user = User::findOrFail($request->id());
        $data = $request->json();

        (new Validator($data))
            ->in('role', User::ROLES)
            ->in('status', User::STATUSES)
            ->validate();

        $roleChanged = isset($data['role']) && $data['role'] !== $user['role'];
        $statusChanged = isset($data['status']) && $data['status'] !== $user['status'];

        // Блокировать и менять роль может только администратор; оператор — лишь править профиль
        if ($roleChanged || $statusChanged) {
            Auth::requireRole($request->user, ['admin']);
        }
        $this->guardSelf($request, $data);

        // Телефон, лицевой счёт и дата регистрации через этот метод не меняются
        $allowed = array_intersect_key($data, array_flip(['name', 'address', 'role', 'status']));
        $updated = User::update($request->id(), $allowed);

        $me = (int) $request->user['sub'];
        if ($roleChanged) {
            Audit::log($me, 'user.role', 'users', $user['id'], ['from' => $user['role'], 'to' => $data['role']]);
        }
        if ($statusChanged) {
            Audit::log($me, $data['status'] === 'blocked' ? 'user.block' : 'user.unblock', 'users', $user['id'], ['name' => $user['name']]);
        }
        if (!$roleChanged && !$statusChanged && $allowed) {
            Audit::log($me, 'user.update', 'users', $user['id'], array_intersect_key($allowed, array_flip(['name', 'address'])));
        }
        Response::json($updated);
    }

    /** PUT /api/users/{id}/role  { role } — смена роли (только администратор). */
    public function setRole(Request $request): void
    {
        $user = User::findOrFail($request->id());
        $data = $request->json();
        (new Validator($data))->required('role')->in('role', User::ROLES)->validate();
        $this->guardSelf($request, $data);

        $updated = User::update($request->id(), ['role' => $data['role']]);
        if ($data['role'] !== $user['role']) {
            Audit::log((int) $request->user['sub'], 'user.role', 'users', $user['id'], ['from' => $user['role'], 'to' => $data['role']]);
        }
        Response::json($updated);
    }

    /** DELETE /api/users/{id} — удаление (только администратор, нельзя удалить себя и абонента со счётчиками). */
    public function destroy(Request $request): void
    {
        if ($request->id() === (int) $request->user['sub']) {
            throw new HttpException('Нельзя удалить собственную учётную запись', 409);
        }
        $user = User::findOrFail($request->id());
        if (Meter::count('t.user_id = :id', ['id' => $request->id()]) > 0) {
            throw new HttpException('У пользователя есть счётчики: удаление невозможно, заблокируйте его', 409);
        }
        User::delete($request->id());
        Audit::log((int) $request->user['sub'], 'user.delete', 'users', $user['id'], ['name' => $user['name'], 'role' => $user['role']]);
        Response::noContent();
    }

    /** Администратор не может заблокировать себя или лишить себя прав — иначе можно остаться без администратора. */
    private function guardSelf(Request $request, array $data): void
    {
        if ($request->id() !== (int) $request->user['sub']) {
            return;
        }
        if (($data['status'] ?? 'active') !== 'active' || (isset($data['role']) && $data['role'] !== $request->user['role_actual'])) {
            throw new HttpException('Нельзя заблокировать себя или изменить собственную роль', 409);
        }
    }
}
