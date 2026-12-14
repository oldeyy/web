<?php
/** CRUD тарифов (изменение — только администратор, см. routes.php). */
class TariffsController
{
    public function index(Request $request): void
    {
        Response::json(Tariff::all(array_intersect_key($request->query, ['resource' => 1]), 't.valid_to IS NOT NULL, t.resource, t.valid_from DESC'));
    }

    public function show(Request $request): void
    {
        Response::json(Tariff::findOrFail($request->id()));
    }

    public function store(Request $request): void
    {
        $tariff = Tariff::create($this->validated($request->json()));
        Audit::log((int) $request->user['sub'], 'tariff.create', 'tariffs', $tariff['id'], ['name' => $tariff['name'], 'price' => $tariff['price']]);
        Response::created($tariff);
    }

    public function update(Request $request): void
    {
        $old = Tariff::findOrFail($request->id());
        $tariff = Tariff::update($request->id(), $this->validated($request->json()));
        Audit::log((int) $request->user['sub'], 'tariff.update', 'tariffs', $tariff['id'], ['name' => $tariff['name'], 'from' => $old['price'], 'to' => $tariff['price']]);
        Response::json($tariff);
    }

    public function destroy(Request $request): void
    {
        $tariff = Tariff::findOrFail($request->id());
        Tariff::delete($request->id());
        Audit::log((int) $request->user['sub'], 'tariff.delete', 'tariffs', $tariff['id'], ['name' => $tariff['name']]);
        Response::noContent();
    }

    private function validated(array $data): array
    {
        if (($data['validTo'] ?? '') === '') {
            $data['validTo'] = null;
        }
        (new Validator($data))
            ->required('resource', 'name', 'price', 'validFrom')
            ->in('resource', Meter::RESOURCES)
            ->number('price', 0)
            ->date('validFrom')->date('validTo')
            ->custom('validTo', $data['validTo'] === null || $data['validTo'] >= ($data['validFrom'] ?? ''), 'Дата окончания раньше даты начала')
            ->validate();

        $data['unit'] = Tariff::UNITS[$data['resource']];
        return $data;
    }
}
