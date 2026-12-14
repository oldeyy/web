<?php
/** Аутентификация сотрудников по номеру телефона и паролю с выдачей JWT. */
class AuthController
{
    /** POST /api/auth/login  { phone, password } → { accessToken, tokenType, expiresIn, user } */
    public function login(Request $request): void
    {
        $user = self::checkCredentials($request->json());
        if (!in_array($user['role'], User::STAFF_ROLES, true)) {
            throw new HttpException('Доступ запрещён: вход в админ-панель только для сотрудников', 403);
        }

        Audit::log((int) $user['id'], 'auth.login');   // успешный вход — в журнал (ПР №11)
        Response::json(self::issueToken($user));
    }

    /**
     * Проверка телефона и пароля — общая для админ-панели и личного кабинета абонента.
     * Возвращает запись пользователя из БД (с хэшем пароля) или выбрасывает 400/401/403.
     */
    public static function checkCredentials(array $data): array
    {
        $phone = trim((string) ($data['phone'] ?? ''));
        $password = (string) ($data['password'] ?? '');

        if ($phone === '' || $password === '') {
            throw new HttpException('Номер телефона и пароль обязательны', 400);
        }

        $user = User::findByPhone($phone);

        // Одинаковое сообщение для неизвестного телефона и неверного пароля
        if (!$user || !password_verify($password, $user['password_hash'])) {
            throw new HttpException('Неверный номер телефона или пароль', 401);
        }
        if ($user['status'] !== 'active') {
            throw new HttpException('Учётная запись заблокирована', 403);
        }
        return $user;
    }

    /** Выдача JWT: в токене id, имя и роль пользователя; ответ одинаков для админки и кабинета. */
    public static function issueToken(array $user): array
    {
        $token = Jwt::encode([
            'sub'  => (int) $user['id'],
            'name' => $user['name'],
            'role' => $user['role'],
        ]);
        $payload = Jwt::decode($token);
        return [
            'accessToken' => $token,
            'tokenType'   => 'Bearer',
            'expiresIn'   => $payload['exp'] - $payload['iat'],
            'user'        => User::publicView($user),
        ];
    }

    /** POST /api/auth/logout — токен заносится в список отозванных. */
    public function logout(Request $request): void
    {
        RevokedToken::revoke($request->user['jti'], (int) $request->user['exp']);
        Audit::log((int) $request->user['sub'], 'auth.logout');
        Response::noContent();
    }

    /** GET /api/auth/me — текущий пользователь по токену. */
    public function me(Request $request): void
    {
        Response::json(User::findOrFail((int) $request->user['sub']));
    }
}
