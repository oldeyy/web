<?php
use PHPUnit\Framework\TestCase;

/** Проверка собственной реализации JWT (HS256). */
final class JwtTest extends TestCase
{
    protected function setUp(): void
    {
        Jwt::configure('test-secret', 3600); // секрет и срок жизни только для тестов
    }

    public function testTokenHasThreePartsAndDecodesBack(): void
    {
        $token = Jwt::encode(['sub' => 7, 'role' => 'admin']);
        $this->assertCount(3, explode('.', $token), 'токен — три части через точку');

        $payload = Jwt::decode($token);
        $this->assertSame(7, $payload['sub']);
        $this->assertSame('admin', $payload['role']);
        $this->assertArrayHasKey('exp', $payload, 'добавлен срок действия');
        $this->assertArrayHasKey('jti', $payload, 'добавлен уникальный идентификатор');
    }

    public function testTamperedPayloadIsRejected(): void
    {
        [$header, , $signature] = explode('.', Jwt::encode(['sub' => 7, 'role' => 'operator']));
        // Злоумышленник меняет роль в полезной нагрузке, но не может пересчитать подпись без секрета
        $fakePayload = Jwt::base64UrlEncode(json_encode(['sub' => 7, 'role' => 'admin', 'exp' => time() + 60]));

        $this->expectException(HttpException::class);
        $this->expectExceptionCode(401);
        Jwt::decode("$header.$fakePayload.$signature");
    }

    public function testTokenSignedWithAnotherSecretIsRejected(): void
    {
        $token = Jwt::encode(['sub' => 1]);
        Jwt::configure('other-secret', 3600);

        $this->expectException(HttpException::class);
        Jwt::decode($token);
    }

    public function testExpiredTokenIsRejected(): void
    {
        Jwt::configure('test-secret', -10); // токен «истёк» 10 секунд назад
        $token = Jwt::encode(['sub' => 1]);

        $this->expectException(HttpException::class);
        $this->expectExceptionMessage('Срок действия токена истёк');
        Jwt::decode($token);
    }

    public function testMalformedTokenIsRejected(): void
    {
        $this->expectException(HttpException::class);
        Jwt::decode('not-a-jwt');
    }
}
