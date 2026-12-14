<?php
/** Квитанции: просмотр и отметка об оплате. */
class ReceiptsController
{
    /** GET /api/receipts?status=&period=&userId= */
    public function index(Request $request): void
    {
        if (!ListQuery::requested($request->query)) {
            Response::json(Receipt::all(array_intersect_key($request->query, array_flip(['status', 'period', 'userId'])), 't.period DESC, t.id'));
        }
        // Постраничный список (ПР №10); дополнительно — итог по фильтру и список периодов для фильтра
        [$where, $params] = Receipt::filters($request->query);
        $result = Receipt::paginate(Receipt::listQuery($request->query), $where, $params);
        $result['meta']['totalAmount'] = Receipt::total($where, $params);
        $result['meta']['periods'] = Receipt::periods();
        Response::json($result);
    }

    public function show(Request $request): void
    {
        Response::json(Receipt::findOrFail($request->id()));
    }

    /** PUT /api/receipts/{id}  { status } */
    public function update(Request $request): void
    {
        $old = Receipt::findOrFail($request->id());
        $data = $request->json();
        (new Validator($data))->required('status')->in('status', Receipt::STATUSES)->validate();
        $receipt = Receipt::update($request->id(), ['status' => $data['status']]);
        Audit::log((int) $request->user['sub'], 'receipt.update', 'receipts', $receipt['id'], ['from' => $old['status'], 'to' => $receipt['status']]);
        Response::json($receipt);
    }
}
