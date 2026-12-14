<?php
/**
 * Личный кабинет абонента на публичном сайте: вход, свои счётчики, история показаний,
 * передача новых показаний, квитанции и уведомления.
 *
 * Все маршруты, кроме входа, доступны только с ролью abonent (см. routes.php).
 * Абонент видит и меняет ТОЛЬКО свои данные: id берётся из токена ($request->user['sub']),
 * а не из параметров запроса, поэтому подставить чужой id невозможно — чужой счётчик
 * или показание для него «не найдены» (404).
 */
class CabinetController
{
    /** Рекомендуемый срок передачи показаний: с 15 по 25 число (подсказка на сайте; приём не блокируется). */
    private const DEADLINE_DAY = 25;
    private const WINDOW_FROM_DAY = 15;

    // ---------------------------------------------------------------- вход и выход

    /** POST /api/cabinet/login  { phone, password } → { accessToken, expiresIn, user } */
    public function login(Request $request): void
    {
        $user = AuthController::checkCredentials($request->json());
        if ($user['role'] !== 'abonent') {
            // Сотрудники работают в админ-панели — у них нет счётчиков и личного кабинета
            throw new HttpException('Личный кабинет — для абонентов. Сотрудники входят через админ-панель', 403);
        }
        Audit::log((int) $user['id'], 'cabinet.login');
        Response::json(AuthController::issueToken($user));
    }

    /** POST /api/cabinet/logout — токен заносится в список отозванных. */
    public function logout(Request $request): void
    {
        RevokedToken::revoke($request->user['jti'], (int) $request->user['exp']);
        Audit::log($this->userId($request), 'cabinet.logout');
        Response::noContent();
    }

    /** GET /api/cabinet/me — профиль абонента: ФИО, телефон, лицевой счёт, адрес. */
    public function me(Request $request): void
    {
        Response::json(User::findOrFail($this->userId($request)));
    }

    // ---------------------------------------------------------------- счётчики

    /**
     * GET /api/cabinet/meters — счётчики абонента с данными для формы передачи показаний:
     * действующий тариф, последнее принятое показание (оно станет «предыдущим»),
     * показание на проверке (если есть) и можно ли сейчас передавать показания.
     */
    public function meters(Request $request): void
    {
        Response::json(array_map([$this, 'meterCard'], $this->ownMeters($this->userId($request))));
    }

    // ---------------------------------------------------------------- показания

    /**
     * GET /api/cabinet/readings?page=1&perPage=10&meterId=&resource=&status=&period=2026-11|2026
     * История показаний абонента — постраничный список (тот же формат, что в админке: { data, meta }).
     */
    public function readings(Request $request): void
    {
        $q = $request->query;
        // period=ГГГГ-ММ (месяц) или ГГГГ (год) превращается в фильтры from/to
        if (preg_match('/^(\d{4})-(\d{2})$/', $q['period'] ?? '', $m)) {
            $q['from'] = "$m[1]-$m[2]-01";
            $q['to'] = date('Y-m-t', strtotime($q['from']));
        } elseif (preg_match('/^\d{4}$/', $q['period'] ?? '')) {
            $q['from'] = $q['period'] . '-01-01';
            $q['to'] = $q['period'] . '-12-31';
        }
        [$where, $params] = Reading::filters($q);
        // Главное условие: только счётчики текущего абонента
        $where[] = 'm.user_id = :ownerId';
        $params['ownerId'] = $this->userId($request);

        $q['page'] ??= 1;
        Response::json(Reading::paginate(Reading::listQuery($q), $where, $params));
    }

    /**
     * POST /api/cabinet/readings  { meterId, current, date, responsible? }
     *
     * Сервер сам подставляет предыдущее показание (последнее принятое) и действующий тариф —
     * абонент не может их изменить. Новое показание получает статус «На проверке»,
     * оператор принимает или отклоняет его в админ-панели.
     * Если по счётчику уже есть показание на проверке, оно заменяется новым (ответ 200, а не 201).
     */
    public function submit(Request $request): void
    {
        $userId = $this->userId($request);
        $data = $request->json();

        (new Validator($data))
            ->required('meterId', 'current', 'date')
            ->number('meterId', 1)
            ->number('current', 0)
            ->date('date')
            ->validate();

        $meter = $this->ownMeter($userId, (int) $data['meterId']);
        $card = $this->meterCard($meter);
        $current = round((float) $data['current'], 3);
        $date = $data['date'];
        $prev = $card['lastValue'] ?? 0.0;

        $v = new Validator($data);
        // Нельзя передать показания по выведенному из эксплуатации счётчику или с истёкшей поверкой
        $v->custom('meterId', $card['canSubmit'], $card['blockReason'] ?? '');
        $v->custom('date', $date <= date('Y-m-d'), 'Дата снятия не может быть в будущем');
        $v->custom('date', !$card['lastDate'] || $date >= $card['lastDate'],
            'Дата снятия раньше последнего принятого показания (' . $this->ruDate($card['lastDate']) . ')');
        $v->custom('current', $current >= $prev,
            'Показание не может быть меньше предыдущего (' . $this->num($prev) . ')');
        $v->validate();

        $tariff = $card['tariff'];
        if ($tariff === null) {
            throw new HttpException('Для ресурса не задан действующий тариф. Обратитесь в управляющую компанию', 409);
        }

        $user = User::findRaw($userId);
        $fields = [
            'meterId'     => $meter['id'],
            'date'        => $date,
            'prev'        => $prev,
            'current'     => $current,
            'tariff'      => $tariff,
            'responsible' => trim((string) ($data['responsible'] ?? '')) ?: $user['name'],
            'status'      => 'pending',
            'comment'     => '',
        ];

        $pending = $card['pending'];
        if ($pending) {
            // Абонент исправил показание до проверки — обновляем ту же запись
            $reading = Reading::update($pending['id'], $fields);
            Audit::log($userId, 'reading.submit', 'readings', $reading['id'],
                ['meter' => $meter['number'], 'current' => $current, 'replaced' => $pending['current']]);
            Response::json($reading + ['replaced' => true]);
        }

        $reading = Reading::create($fields);
        Audit::log($userId, 'reading.submit', 'readings', $reading['id'], ['meter' => $meter['number'], 'current' => $current]);
        Response::created($reading);
    }

    /**
     * POST /api/cabinet/readings/{id}/photo — фото счётчика к своему показанию на проверке
     * (multipart/form-data, поле photo). Проверки файла — те же, что в админке (класс Upload).
     */
    public function uploadPhoto(Request $request): void
    {
        $userId = $this->userId($request);
        $reading = $this->ownReading($userId, $request->id());
        if ($reading['status'] !== 'pending') {
            throw new HttpException('Фото можно приложить только к показанию на проверке', 409);
        }
        $path = Upload::saveImage('photo', 'readings', 'r' . $reading['id']);
        Upload::delete($reading['photo']);
        Audit::log($userId, 'reading.photo', 'readings', $reading['id'], ['file' => basename($path)]);
        Response::json(Reading::setPhoto($reading['id'], $path));
    }

    // ---------------------------------------------------------------- сводка для главной

    /**
     * GET /api/cabinet/summary — всё для главной страницы одним запросом:
     * потребление и начисления по месяцам за год (для карточек и графика), задолженность,
     * показания на проверке, счётчики без показаний в этом месяце и уведомления.
     */
    public function summary(Request $request): void
    {
        $userId = $this->userId($request);
        $db = Database::pdo();

        // Месяцы ГГГГ-ММ от старого к новому: 12 завершённых месяцев + текущий (последний элемент).
        // График строится по 12 завершённым, текущий нужен для подсказки «в этом месяце принято»
        $labels = [];
        for ($i = 12; $i >= 0; $i--) {
            $labels[] = date('Y-m', strtotime("first day of -$i month"));
        }
        $resources = array_values(array_unique(array_column($this->ownMeters($userId), 'resource')));
        $empty = array_fill_keys($labels, 0.0);
        $consumption = array_fill_keys($resources, $empty);
        $amount = array_fill_keys($resources, $empty);

        // Принятые показания абонента, сгруппированные по месяцу и ресурсу
        $stmt = $db->prepare("SELECT DATE_FORMAT(r.reading_date, '%Y-%m') ym, m.resource,
                       SUM(GREATEST(r.current_value - r.prev_value, 0)) c,
                       SUM(ROUND(GREATEST(r.current_value - r.prev_value, 0) * r.tariff, 2)) s
                FROM readings r JOIN meters m ON m.id = r.meter_id
                WHERE m.user_id = :uid AND r.status = 'approved' AND r.reading_date >= :from
                GROUP BY ym, m.resource");
        $stmt->execute(['uid' => $userId, 'from' => $labels[0] . '-01']);
        foreach ($stmt as $row) {
            if (isset($consumption[$row['resource']][$row['ym']])) {
                $consumption[$row['resource']][$row['ym']] = round((float) $row['c'], 3);
                $amount[$row['resource']][$row['ym']] = round((float) $row['s'], 2);
            }
        }

        $one = function (string $sql) use ($db, $userId) {
            $st = $db->prepare($sql);
            $st->execute(['uid' => $userId]);
            return $st->fetchColumn();
        };

        // Счётчики, по которым в текущем месяце ещё нет показаний (кроме отклонённых)
        $missing = [];
        foreach ($this->ownMeters($userId) as $meter) {
            $card = $this->meterCard($meter);
            if ($card['canSubmit'] && !$card['submittedThisMonth']) {
                $missing[] = ['id' => $card['id'], 'number' => $card['number'], 'resource' => $card['resource']];
            }
        }

        Response::json([
            'labels'      => $labels,
            'units'       => Tariff::UNITS,
            'consumption' => array_map('array_values', $consumption),
            'amount'      => array_map('array_values', $amount),
            'debt'        => (float) $one("SELECT COALESCE(SUM(amount), 0) FROM receipts WHERE user_id = :uid AND status <> 'paid'"),
            'pending'     => (int) $one("SELECT COUNT(*) FROM readings r JOIN meters m ON m.id = r.meter_id
                                         WHERE m.user_id = :uid AND r.status = 'pending'"),
            'missing'     => $missing,
            'windowFrom'  => self::WINDOW_FROM_DAY,
            'deadlineDay' => self::DEADLINE_DAY,
            'notifications' => $this->notificationsFor($userId, 3),
        ]);
    }

    // ---------------------------------------------------------------- квитанции

    /** GET /api/cabinet/receipts — квитанции абонента, новые первыми. */
    public function receipts(Request $request): void
    {
        $stmt = Database::pdo()->prepare('SELECT id, period, amount, status, issued_at AS issuedAt
                                          FROM receipts WHERE user_id = :uid ORDER BY period DESC');
        $stmt->execute(['uid' => $this->userId($request)]);
        Response::json(array_map(fn ($r) => ['id' => (int) $r['id'], 'amount' => (float) $r['amount']] + $r, $stmt->fetchAll()));
    }

    /**
     * GET /api/cabinet/receipts/{id} — квитанция для печати: реквизиты абонента и строки
     * по каждому принятому показанию за расчётный период.
     */
    public function receipt(Request $request): void
    {
        $userId = $this->userId($request);
        $stmt = Database::pdo()->prepare('SELECT id, period, amount, status, issued_at AS issuedAt
                                          FROM receipts WHERE id = :id AND user_id = :uid');
        $stmt->execute(['id' => $request->id(), 'uid' => $userId]);
        $receipt = $stmt->fetch();
        if (!$receipt) {
            throw new HttpException('Квитанция не найдена', 404);
        }
        $from = $receipt['period'] . '-01';
        [$where, $params] = Reading::filters(['status' => 'approved', 'from' => $from, 'to' => date('Y-m-t', strtotime($from))]);
        $where[] = 'm.user_id = :ownerId';
        $params['ownerId'] = $userId;
        $lines = Reading::paginate(Reading::listQuery(['perPage' => 100, 'sort' => 'date', 'order' => 'asc']), $where, $params)['data'];

        Response::json([
            'id'       => (int) $receipt['id'],
            'period'   => $receipt['period'],
            'amount'   => (float) $receipt['amount'],
            'status'   => $receipt['status'],
            'issuedAt' => $receipt['issuedAt'],
            'user'     => User::findOrFail($userId),
            'units'    => Tariff::UNITS,
            'lines'    => $lines,
        ]);
    }

    /** GET /api/cabinet/notifications — уведомления абоненту лично и общие рассылки. */
    public function notifications(Request $request): void
    {
        Response::json($this->notificationsFor($this->userId($request), 20));
    }

    // ---------------------------------------------------------------- вспомогательное

    private function userId(Request $request): int
    {
        return (int) $request->user['sub'];
    }

    /** Счётчики абонента (кроме выведенных из эксплуатации — в конце списка). */
    private function ownMeters(int $userId): array
    {
        $stmt = Database::pdo()->prepare("SELECT id, number, resource, installed_at AS installedAt,
                       verified_until AS verifiedUntil, status
                FROM meters WHERE user_id = :uid
                ORDER BY status = 'disabled', FIELD(resource, 'electricity', 'water', 'gas'), number");
        $stmt->execute(['uid' => $userId]);
        return $stmt->fetchAll();
    }

    /** Счётчик абонента по id или 404 — чужой счётчик выглядит как несуществующий. */
    private function ownMeter(int $userId, int $meterId): array
    {
        foreach ($this->ownMeters($userId) as $meter) {
            if ((int) $meter['id'] === $meterId) {
                return $meter;
            }
        }
        throw new HttpException('Счётчик не найден', 404);
    }

    /** Показание абонента по id или 404. */
    private function ownReading(int $userId, int $id): array
    {
        $reading = Reading::find($id);
        if (!$reading || !in_array($reading['meterId'], array_map('intval', array_column($this->ownMeters($userId), 'id')), true)) {
            throw new HttpException('Показание не найдено', 404);
        }
        return $reading;
    }

    /** Карточка счётчика: тариф, последнее принятое показание, показание на проверке, можно ли передавать. */
    private function meterCard(array $meter): array
    {
        $id = (int) $meter['id'];
        $tariff = Tariff::current($meter['resource']);
        $last = Reading::lastApproved($id);
        $pending = Reading::search(['meterId' => $id, 'status' => 'pending', 'limit' => 1])[0] ?? null;

        $blockReason = null;
        if ($meter['status'] === 'disabled') {
            $blockReason = 'Счётчик выведен из эксплуатации';
        } elseif ($meter['status'] === 'verification') {
            $blockReason = 'Счётчик на поверке — показания временно не принимаются';
        } elseif ($meter['verifiedUntil'] < date('Y-m-d')) {
            $blockReason = 'Истёк срок поверки (' . $this->ruDate($meter['verifiedUntil'])
                . '). Закажите поверку — до её проведения начисления идут по нормативу';
        }

        // Есть ли в этом месяце показание (принятое или на проверке)
        $stmt = Database::pdo()->prepare("SELECT COUNT(*) FROM readings WHERE meter_id = :id AND status <> 'rejected'
                                          AND reading_date >= :from");
        $stmt->execute(['id' => $id, 'from' => date('Y-m-01')]);

        return [
            'id'            => $id,
            'number'        => $meter['number'],
            'resource'      => $meter['resource'],
            'unit'          => Tariff::UNITS[$meter['resource']],
            'installedAt'   => $meter['installedAt'],
            'verifiedUntil' => $meter['verifiedUntil'],
            'status'        => $meter['status'],
            'tariff'        => $tariff['price'] ?? null,
            'lastValue'     => $last['current'] ?? null,
            'lastDate'      => $last['date'] ?? null,
            'pending'       => $pending ? [
                'id' => $pending['id'], 'current' => $pending['current'], 'date' => $pending['date'], 'photoUrl' => $pending['photoUrl'],
            ] : null,
            'submittedThisMonth' => (int) $stmt->fetchColumn() > 0,
            'canSubmit'     => $blockReason === null,
            'blockReason'   => $blockReason,
        ];
    }

    private function notificationsFor(int $userId, int $limit): array
    {
        $stmt = Database::pdo()->prepare('SELECT id, message, sent_at AS sentAt, user_id IS NULL AS broadcast
                FROM notifications WHERE user_id = :uid OR user_id IS NULL
                ORDER BY sent_at DESC, id DESC LIMIT ' . max(1, $limit));
        $stmt->execute(['uid' => $userId]);
        return array_map(fn ($n) => ['id' => (int) $n['id'], 'broadcast' => (bool) $n['broadcast']] + $n, $stmt->fetchAll());
    }

    private function ruDate(?string $date): string
    {
        return $date ? date('d.m.Y', strtotime($date)) : '';
    }

    private function num(float $value): string
    {
        return rtrim(rtrim(number_format($value, 3, ',', ' '), '0'), ',');
    }
}
