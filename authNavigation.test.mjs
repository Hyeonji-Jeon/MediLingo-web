import assert from 'node:assert/strict'
import test from 'node:test'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, isNavigationFailure, NavigationFailureType } from 'vue-router'
import { useAuthStore } from './src/stores/auth.ts'

test('protected navigation waits for the cookie-backed session and blocks anonymous routes', async (t) => {
  let respond
  let requests = 0
  t.mock.method(globalThis, 'fetch', (path, options) => {
    requests++
    assert.equal(path, '/api/session')
    assert.equal(options.credentials, 'same-origin')
    return new Promise((resolve) => { respond = resolve })
  })
  const redirects = []
  globalThis.window = { location: { replace: (url) => redirects.push(url) } }
  t.after(() => { delete globalThis.window })
  const setup = () => {
    const auth = useAuthStore(createPinia())
    const router = createRouter({ history: createMemoryHistory(),
      routes: [
        { path: '/cards', component: {} },
        { path: '/cards/create', component: {} },
        { path: '/:pathMatch(.*)*', name: 'not-found', component: {} },
      ] })
    router.beforeEach(auth.authorizeNavigation)
    return { auth, router }
  }
  const anonymous = setup()
  const navigating = anonymous.router.push('/test')
  await new Promise(setImmediate)
  assert.equal(anonymous.auth.status, 'pending')
  assert.equal(anonymous.router.currentRoute.value.matched.length, 0)
  const sharedCheck = anonymous.auth.initialize()
  assert.equal(requests, 1)
  respond(new Response(null, { status: 401 }))
  assert.equal(await sharedCheck, 'anonymous')
  assert.ok(isNavigationFailure(await navigating, NavigationFailureType.aborted))
  assert.deepEqual(redirects, ['/login'])
  assert.equal(anonymous.router.currentRoute.value.matched.length, 0)

  const authenticated = setup()
  const refreshing = authenticated.router.push('/cards')
  await new Promise(setImmediate)
  respond(new Response(null, { status: 204 }))
  assert.equal(await refreshing, undefined)
  assert.equal(authenticated.auth.status, 'authenticated')
  assert.equal(authenticated.router.currentRoute.value.path, '/cards')
  assert.equal(await authenticated.router.push('/cards/create'), undefined)
  for (const path of ['/card', '/test']) {
    assert.equal(await authenticated.router.push(path), undefined)
    assert.equal(authenticated.router.currentRoute.value.name, 'not-found')
  }
  assert.equal(requests, 2)

  const unavailable = setup()
  const failing = unavailable.router.push('/cards')
  await new Promise(setImmediate)
  respond(new Response(null, { status: 503 }))
  assert.ok(isNavigationFailure(await failing, NavigationFailureType.aborted))
  assert.equal(unavailable.auth.status, 'unavailable')
  assert.deepEqual(redirects, ['/login'])
})
