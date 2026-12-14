<?php
/** CRUD приборов учёта. */
class MetersController
{
    /** GET /api/meters?resource=&userId=&status= */
    public function index(Request $request): void
    {
        // Без ?page= — полный список (нужен формам для выпадающего списка счётчиков)
        if (!ListQuery::requested($request->query)) {
            Response::json(Meter::all(array_intersect_key($request->query, array_flip(['resource', 'userId', 'status']))));
        }
        // С ?page= — постраничный список с сортировкой и поиском (ПР №10)
        [$where, $params] = Meter::filters($request->query);
        Response::json(Meter::paginate(Meter::listQuery($request->query, 'asc'), $where, $params));
    }

    public function show(Request $request): void
    {
        Response::json(Meter::findOrFail($request->id()));
    }

    public function store(Request $request): void
    {
        $data = $this->validated($request->json());
        $meter = Meter::create($data);
        Audit::log((int) $request->user['sub'], 'meter.create', 'meters', $meter['id'], ['number' => $meter['number']]);  // журнал (ПР №11)
        Response::created($meter);
    }

    public function update(Request $request): void
    {
        Meter::findOrFail($request->id());
        $data = $this->validated($request->json(), $request->id());
        $meter = Meter::update($request->id(), $data);
        Audit::log((int) $request->user['sub'], 'meter.update', 'meters', $meter['id'], ['number' => $meter['number'], 'status' => $meter['status']]);
        Response::json($meter);
    }

    public function destroy(Request $request): void
    {
        $meter = Meter::findOrFail($request->id());
        if (Reading::count('t.meter_id = :id', ['id' => $request->id()]) > 0) {
            throw new HttpException('По счётчику есть показания: удаление невозможно, выведите его из эксплуатации', 409);
        }
        Meter::delete($request->id());
        Audit::log((int) $request->user['sub'], 'meter.delete', 'meters', $meter['id'], ['number' => $meter['number']]);
        Response::noContent();
    }

    private function validated(array $data, int $id = 0): array
    {
        $data['status'] ??= 'active';
        (new Validator($data))
            ->required('number', 'resource', 'userId', 'installedAt', 'verifiedUntil')
            ->regex('number', '/^\d{5,}$/', 'Заводской номер — не менее 5 цифр')
            ->in('resource', Meter::RESOURCES)
            ->in('status', Meter::STATUSES)
            ->number('userId', 1)
            ->date('installedAt')->date('verifiedUntil')
            ->custom('userId', is_numeric($data['userId'] ?? null) && User::find((int) $data['userId']) !== null, 'Абонент не найден')
            ->custom('verifiedUntil', ($data['verifiedUntil'] ?? '') >= ($data['installedAt'] ?? ''), 'Срок поверки раньше даты установки')
            ->validate();

        if (Meter::numberExists((string) $data['number'], $id)) {
            throw new HttpException('Счётчик с таким номером уже существует', 409);
        }
        return $data;
    }
}
