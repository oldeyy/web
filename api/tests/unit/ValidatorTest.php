<?php
use PHPUnit\Framework\TestCase;

/** Проверка валидатора входных данных. */
final class ValidatorTest extends TestCase
{
    /** Возвращает ошибки по полям или [] если данные корректны. */
    private function errors(callable $rules): array
    {
        try {
            $rules();
            return [];
        } catch (HttpException $e) {
            $this->assertSame(422, $e->getCode());
            return $e->details['fields'];
        }
    }

    public function testValidDataPasses(): void
    {
        $errors = $this->errors(fn () => (new Validator(['price' => '5.5', 'date' => '2026-12-01', 'status' => 'paid']))
            ->required('price', 'date')->number('price', 0)->date('date')->in('status', ['paid', 'unpaid'])->validate());
        $this->assertSame([], $errors);
    }

    public function testRequiredFieldsAreReported(): void
    {
        $errors = $this->errors(fn () => (new Validator(['name' => '  ']))->required('name', 'phone')->validate());
        $this->assertSame(['name', 'phone'], array_keys($errors), 'пустая строка из пробелов тоже считается пустой');
    }

    public function testNumberDateAndEnum(): void
    {
        $errors = $this->errors(fn () => (new Validator(['price' => '-1', 'date' => '2026-02-30', 'status' => 'lost']))
            ->number('price', 0)->date('date')->in('status', ['paid', 'unpaid'])->validate());
        $this->assertArrayHasKey('price', $errors, 'отрицательная цена');
        $this->assertArrayHasKey('date', $errors, '30 февраля не существует');
        $this->assertArrayHasKey('status', $errors, 'значение не из списка');
    }

    public function testFirstErrorOfFieldIsKept(): void
    {
        $errors = $this->errors(fn () => (new Validator([]))->required('price')->number('price', 0)->validate());
        $this->assertSame('Поле обязательно', $errors['price']);
    }
}
