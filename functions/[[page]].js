import { callBackend, sameOrigin } from './_shared/backend.js'

function authPage(logout, status = 200, message = '') {
  const title = logout ? '로그아웃' : '로그인'
  return new Response(`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>MediLingo | ${title}</title>
<style>body{margin:0;background:#f4f7f8;color:#172b32;font:16px system-ui,sans-serif}
main{max-width:24rem;margin:12vh auto;padding:2rem;background:white;border:1px solid #d5e2e4;border-radius:1rem}
h1{margin-top:.4rem} label,input{display:block}input,button{box-sizing:border-box;width:100%;font:inherit;padding:.75rem;margin-top:.5rem}
button{background:#126568;color:white;border:0;border-radius:.5rem;cursor:pointer}p{color:#8a302b}</style>
<main><strong>MediLingo</strong><h1>${title}</h1><p role="status">${message}</p>
<form method="post" action="/${logout ? 'logout' : 'login'}">
${logout ? '' : '<label for="password">공용 비밀번호</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus>'}
<button type="submit">${title}</button></form></main></html>`, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    },
  })
}

function redirect(location, cookie) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return new Response(null, { status: 303, headers })
}

export async function onRequest(context) {
  const { request } = context
  const path = new URL(request.url).pathname
  const logout = path === '/logout'
  if (path === '/login' || (logout && request.method === 'POST')) {
    if (request.method === 'GET') return authPage(false)
    if (request.method !== 'POST') return authPage(logout, 405)
    if (!sameOrigin(request)) return authPage(logout, 403, '허용되지 않은 출처의 요청입니다.')
    const upstream = await callBackend(context, '/internal/auth' + path, { clientIP: !logout })
    const cookie = upstream.headers.get('Set-Cookie')
    if (upstream.status === 204 && cookie) return redirect(logout ? '/login' : '/', cookie)
    if (upstream.status === 429) return authPage(logout, 429, '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.')
    if (upstream.status === 400 || upstream.status === 401) return authPage(logout, upstream.status, '비밀번호를 확인해 주세요.')
    return authPage(logout, 503, '인증 서비스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
  const session = await callBackend(context, '/internal/auth/session', { method: 'GET' })
  if (session.status === 401) return redirect('/login')
  if (session.status !== 204) return authPage(false, 503, '인증 서비스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
  if (logout) return authPage(true)
  const page = await context.next()
  const headers = new Headers(page.headers)
  headers.set('Cache-Control', 'private, no-store')
  return new Response(page.body, { status: page.status, headers })
}
