export function makeTestJwt(payloadOverrides = {}) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  const payload = btoa(
    JSON.stringify({
      sub: 'user@example.com',
      userId: 1,
      role: 'CUSTOMER',
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...payloadOverrides,
    })
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  return `${header}.${payload}.test-signature`
}

export function seedAuthSession({ userId = 1, name = 'Test User', email = 'user@example.com', role = 'CUSTOMER', expired = false } = {}) {
  const exp = expired
    ? Math.floor(Date.now() / 1000) - 60
    : Math.floor(Date.now() / 1000) + 3600
  const token = makeTestJwt({ userId, sub: email, role, exp })
  const session = { userId, name, email, role, token, tokenType: 'Bearer' }
  localStorage.setItem('supportUser', JSON.stringify(session))
  return session
}
