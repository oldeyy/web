import { describe, expect, it } from 'vitest'
import { decodeJwt, tokenExpiresAt } from '@/services/session'

/** Собирает токен вида header.payload.signature с нужной полезной нагрузкой (подпись не важна). */
function makeToken(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  return `${b64({ typ: 'JWT', alg: 'HS256' })}.${b64(payload)}.signature`
}

// Чтение полезной нагрузки JWT на клиенте (ПР №9)
describe('decodeJwt', () => {
  it('читает поля, включая кириллицу', () => {
    const token = makeToken({ sub: 1, name: 'Администратор', role: 'admin', exp: 2000000000 })
    expect(decodeJwt(token)).toMatchObject({ sub: 1, name: 'Администратор', role: 'admin' })
  })

  it('возвращает null для испорченного токена', () => {
    expect(decodeJwt('abc')).toBeNull()
    expect(decodeJwt('a.%%%.c')).toBeNull()
  })

  it('tokenExpiresAt переводит секунды в миллисекунды', () => {
    expect(tokenExpiresAt(makeToken({ exp: 1700000000 }))).toBe(1700000000000)
    expect(tokenExpiresAt(makeToken({ sub: 1 }))).toBeNull()
  })
})
