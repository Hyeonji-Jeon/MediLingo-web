import assert from 'node:assert/strict'
import test from 'node:test'
import { onRequest as api } from './functions/api/[[path]].js'
import { onRequest as page } from './functions/[[page]].js'
import { onRequest as home } from './functions/index.js'

test('Pages preserves the Render session checks and protects writes and login forms', async (t) => {
  const origin = 'https://test.pages.dev'
  const env = { RENDER_API_ORIGIN: 'https://test.onrender.com', API_PROXY_TOKEN: 'server-test-token' }
  const cookie = '__Host-medilingo-session=test.signed.cookie'
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests++
    assert.ok(url.startsWith(env.RENDER_API_ORIGIN + '/'))
    assert.equal(options.redirect, 'manual')
    assert.equal(options.headers.get('Authorization'), 'Bearer server-test-token')
    assert.equal(options.headers.get('Origin'), null)
    if (url.endsWith('/internal/auth/login')) {
      assert.equal(options.headers.get('X-MediLingo-Client-IP'), '192.0.2.10')
      assert.equal(await new Response(options.body).text(), 'password=test')
      return new Response(null, { status: 204, headers: { 'Set-Cookie': cookie + '; Path=/; Secure; HttpOnly; SameSite=Strict' } })
    }
    if (url.endsWith('/internal/auth/logout')) {
      return new Response(null, { status: 204, headers: { 'Set-Cookie': '__Host-medilingo-session=; Max-Age=0' } })
    }
    if (options.headers.get('Cookie') !== cookie) return Response.json({ code: 1 }, { status: 401 })
    if (url.endsWith('/internal/auth/session')) return new Response(null, { status: 204 })
    return Response.json({ code: 0 }, { headers: { 'Set-Cookie': 'unwanted=value' } })
  })
  const context = (path, method = 'GET', signedIn = false, source = origin) => ({
    env,
    request: new Request(origin + path, {
      method, body: method === 'POST' ? 'password=test' : undefined,
      headers: { Origin: source, 'CF-Connecting-IP': '192.0.2.10',
        'X-MediLingo-Client-IP': '198.51.100.20', Authorization: 'Bearer browser-token',
        Cookie: signedIn ? 'browser=private; ' + cookie : 'browser=private' },
    }),
    next: () => new Response('application'),
  })
  assert.equal((await page(context('/login'))).status, 200)
  assert.equal((await page(context('/login', 'POST', false, 'https://other.example'))).status, 403)
  assert.equal((await api(context('/api/medilingo/v1/card/detail', 'POST', true, 'https://other.example'))).status, 403)
  assert.equal(requests, 0)
  assert.equal((await page(context('/cards'))).headers.get('Location'), '/login')
  assert.equal((await page(context('/card'))).headers.get('Location'), '/login')
  for (const path of ['/test', '/unlisted/nested', '/logout']) {
    const anonymous = context(path)
    anonymous.next = () => assert.fail('anonymous requests must not receive the SPA shell')
    assert.equal((await page(anonymous)).headers.get('Location'), '/login')
  }
  assert.equal((await home(context('/'))).headers.get('Location'), '/login')
  assert.equal((await api(context('/api/session'))).status, 401)
  assert.equal((await api(context('/api/session', 'GET', true))).status, 204)
  assert.equal((await api(context('/api/medilingo/v1/card/list'))).status, 401)
  const loggedIn = await page(context('/login', 'POST'))
  assert.equal(loggedIn.status, 303)
  assert.match(loggedIn.headers.get('Set-Cookie'), /HttpOnly/)
  assert.equal(await (await page(context('/cards', 'GET', true))).text(), 'application')
  assert.equal(await (await page(context('/test', 'GET', true))).text(), 'application')
  const result = await api(context('/api/medilingo/v1/card/list', 'GET', true))
  assert.equal(result.status, 200)
  assert.equal(result.headers.get('Set-Cookie'), null)
  const loggedOut = await page(context('/logout', 'POST', true))
  assert.equal(loggedOut.headers.get('Location'), '/login')
  assert.match(loggedOut.headers.get('Set-Cookie'), /Max-Age=0/)
})
