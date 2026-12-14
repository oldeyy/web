<?php
use PHPUnit\Framework\TestCase;

/** Проверка разбора параметров постраничного списка (ПР №10). */
final class ListQueryTest extends TestCase
{
    public function testDefaults(): void
    {
        $q = ListQuery::from([], ['date', 'amount'], 'date');
        $this->assertSame([1, 20, 'date', 'desc', ''], [$q->page, $q->perPage, $q->sort, $q->order, $q->q]);
        $this->assertSame(0, $q->offset());
    }

    public function testOffsetForThirdPage(): void
    {
        $q = ListQuery::from(['page' => '3', 'perPage' => '20'], ['date'], 'date');
        $this->assertSame(40, $q->offset(), 'на 3-й странице пропускаем 40 записей');
    }

    public function testUnknownSortFieldFallsBackToDefault(): void
    {
        // Попытка подставить SQL в ORDER BY: поле не из белого списка — берётся поле по умолчанию
        $q = ListQuery::from(['sort' => 'id; DROP TABLE users', 'order' => 'sideways'], ['date', 'amount'], 'date');
        $this->assertSame('date', $q->sort);
        $this->assertSame('desc', $q->order);
    }

    public function testLimitsArePutInRange(): void
    {
        $q = ListQuery::from(['page' => '-5', 'perPage' => '100000'], ['date'], 'date');
        $this->assertSame(1, $q->page);
        $this->assertSame(ListQuery::MAX_PER_PAGE, $q->perPage);
    }

    public function testRequested(): void
    {
        $this->assertTrue(ListQuery::requested(['page' => '1']));
        $this->assertFalse(ListQuery::requested(['status' => 'pending']));
    }
}
