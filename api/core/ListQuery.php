<?php
/**
 * Параметры постраничного списка из строки запроса (ПР №10).
 *
 *   GET /api/readings?page=2&perPage=20&sort=date&order=desc&q=Петров
 *
 * page    — номер страницы, начиная с 1;
 * perPage — сколько записей на странице (от 1 до 100, по умолчанию 20);
 * sort    — поле сортировки; допускаются только поля из белого списка модели,
 *           иначе в ORDER BY можно было бы подставить произвольный SQL;
 * order   — направление: asc (по возрастанию) или desc (по убыванию);
 * q       — строка поиска.
 */
class ListQuery
{
    public const MAX_PER_PAGE = 100;

    private function __construct(
        public readonly int $page,
        public readonly int $perPage,
        public readonly string $sort,
        public readonly string $order,
        public readonly string $q,
    ) {
    }

    /**
     * @param array  $query       параметры запроса ($_GET)
     * @param array  $sortable    допустимые поля сортировки (ключи белого списка модели)
     * @param string $defaultSort поле сортировки по умолчанию
     */
    public static function from(array $query, array $sortable, string $defaultSort, string $defaultOrder = 'desc'): self
    {
        $page = max(1, (int) ($query['page'] ?? 1));
        $perPage = (int) ($query['perPage'] ?? 20);
        $perPage = min(self::MAX_PER_PAGE, max(1, $perPage));

        // Неизвестное поле сортировки не вызывает ошибку, а заменяется полем по умолчанию
        $sort = in_array($query['sort'] ?? '', $sortable, true) ? $query['sort'] : $defaultSort;
        $order = strtolower((string) ($query['order'] ?? $defaultOrder)) === 'asc' ? 'asc' : 'desc';
        $q = trim((string) ($query['q'] ?? ''));

        return new self($page, $perPage, $sort, $order, mb_substr($q, 0, 100));
    }

    /** Сколько записей пропустить: для 3-й страницы по 20 записей — 40. */
    public function offset(): int
    {
        return ($this->page - 1) * $this->perPage;
    }

    /** Нужна ли постраничная выдача: клиент передал параметр page. */
    public static function requested(array $query): bool
    {
        return isset($query['page']);
    }
}
