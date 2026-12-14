<?php
/** CRUD показаний счётчиков и модерация (принять / отклонить). */
class ReadingsController
{
    /**
     * GET /api/readings?status=&resource=&meterId=&from=&to=
     * С параметром page — постраничный список с сортировкой и поиском (ПР №10):
     *   ?page=1&perPage=20&sort=date&order=desc&q=Петров  →  { data: [...], meta: {...} }
     * Без page — полный массив, как раньше (так работают дашборд и старые клиенты).
     */
    public function index(Request $request): void
    {
        if (!ListQuery::requested($request->query)) {
            Response::json(Reading::search($request->query));
        }
        [$where, $params] = Reading::filters($request->query);
        Response::json(Reading::paginate(Reading::listQuery($request->query), $where, $params));
    }

    public function show(Request $request): void
    {
        Response::json(Reading::findOrFail($request->id()));
    }

    /** POST /api/readings */
    public function store(Request $request): void
    {
        $data = $this->validated($request->json());
        $reading = Reading::create($data);
        Audit::log((int) $request->user['sub'], 'reading.create', 'readings', $reading['id'], ['meter' => $reading['meterNumber'], 'current' => $reading['current']]);
        Response::created($reading);
    }

    /** PUT /api/readings/{id} */
    public function update(Request $request): void
    {
        $old = Reading::findOrFail($request->id());
        $data = $this->validated($request->json());
        $reading = Reading::update($request->id(), $data);
        Audit::log((int) $request->user['sub'], 'reading.update', 'readings', $reading['id'], ['current' => ['from' => $old['current'], 'to' => $reading['current']]]);
        Response::json($reading);
    }

    /** PATCH /api/readings/{id}/status  { status, comment } */
    public function setStatus(Request $request): void
    {
        $data = $request->json();
        (new Validator($data))
            ->required('status')
            ->in('status', Reading::STATUSES)
            ->custom('comment', ($data['status'] ?? '') !== 'rejected' || trim((string) ($data['comment'] ?? '')) !== '',
                'Укажите причину отклонения')
            ->validate();

        $reading = Reading::update($request->id(), [
            'status'  => $data['status'],
            'comment' => trim((string) ($data['comment'] ?? '')),
        ]);
        // reading.approve / reading.reject / reading.pending — в журнал с причиной отклонения
        $action = ['approved' => 'reading.approve', 'rejected' => 'reading.reject'][$data['status']] ?? 'reading.pending';
        Audit::log((int) $request->user['sub'], $action, 'readings', $reading['id'], array_filter(['comment' => $reading['comment']]));
        Response::json($reading);
    }

    public function destroy(Request $request): void
    {
        $reading = Reading::findOrFail($request->id());
        Reading::delete($request->id());
        Upload::delete($reading['photo']);   // вместе с показанием удаляем и его фото
        Audit::log((int) $request->user['sub'], 'reading.delete', 'readings', $reading['id'], ['meter' => $reading['meterNumber'], 'date' => $reading['date']]);
        Response::noContent();
    }

    /**
     * POST /api/readings/{id}/photo — загрузка фото счётчика (multipart/form-data, поле photo).
     * Старое фото, если было, удаляется с диска.
     */
    public function uploadPhoto(Request $request): void
    {
        $reading = Reading::findOrFail($request->id());
        $path = Upload::saveImage('photo', 'readings', 'r' . $reading['id']);
        Upload::delete($reading['photo']);
        Audit::log((int) $request->user['sub'], 'reading.photo', 'readings', $reading['id'], ['file' => basename($path)]);
        Response::json(Reading::setPhoto($reading['id'], $path));
    }

    /** DELETE /api/readings/{id}/photo — удалить фото показания. */
    public function deletePhoto(Request $request): void
    {
        $reading = Reading::findOrFail($request->id());
        Upload::delete($reading['photo']);
        Audit::log((int) $request->user['sub'], 'reading.photo_delete', 'readings', $reading['id']);
        Response::json(Reading::setPhoto($reading['id'], null));
    }

    /** Общие правила для создания и изменения; тариф по умолчанию — действующий для ресурса. */
    private function validated(array $data): array
    {
        $v = (new Validator($data))
            ->required('meterId', 'date', 'prev', 'current', 'responsible')
            ->number('meterId', 1)->number('prev', 0)->number('current', 0)->number('tariff', 0)
            ->date('date')
            ->in('status', Reading::STATUSES);

        $meter = isset($data['meterId']) && is_numeric($data['meterId']) ? Meter::find((int) $data['meterId']) : null;
        $v->custom('meterId', $meter !== null, 'Счётчик не найден');
        $v->custom('current',
            !is_numeric($data['current'] ?? null) || !is_numeric($data['prev'] ?? null) || $data['current'] >= $data['prev'],
            'Текущие показания не могут быть меньше предыдущих');
        $v->validate();

        if (!isset($data['tariff']) || $data['tariff'] === '') {
            $data['tariff'] = Tariff::current($meter['resource'])['price'] ?? 0;
        }
        $data['status'] ??= 'pending';
        $data['comment'] = trim((string) ($data['comment'] ?? ''));
        return $data;
    }
}
