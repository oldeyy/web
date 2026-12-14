<?php
use PHPUnit\Framework\TestCase;

/** Номер телефона: приведение к единому виду для входа и красивый вывод. */
final class UserPhoneTest extends TestCase
{
    /** @dataProvider phones */
    public function testNormalizePhone(string $input, string $expected): void
    {
        $this->assertSame($expected, User::normalizePhone($input));
    }

    public static function phones(): array
    {
        return [
            'с +7 и пробелами'  => ['+7 900 000-00-01', '79000000001'],
            'со скобками'       => ['+7 (900) 000-00-01', '79000000001'],
            'через 8'           => ['8 900 000 00 01', '79000000001'],
            'без кода страны'   => ['9000000001', '79000000001'],
        ];
    }

    public function testFormatPhone(): void
    {
        $this->assertSame('+7 912 345-67-89', User::formatPhone('79123456789'));
    }
}
