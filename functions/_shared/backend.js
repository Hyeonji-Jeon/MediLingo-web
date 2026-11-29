const sessionCookie = '__Host-medilingo-session'

export function apiError(status, message) {
  return Response.json(
    { code: 1, data: { message }, response_time: Date.now() },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
}

export function sameOrigin(request) {
  return request.headers.get('Origin') === new URL(request.url).origin
}

export async function callBackend({ request, env }, path, { method = request.method, clientIP = false } = {}) {
  const backend = env.RENDER_API_ORIGIN
  const token = env.API_PROXY_TOKEN
  if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(backend) || !token) {
    return apiError(503, 'API 연결 설정이 완료되지 않았습니다.')
  }
  const headers = new Headers({ Accept: 'application/json', Authorization: 'Bearer ' + token })
  const cookies = (request.headers.get('Cookie') || '').split(';').map((part) => part.trim())
    .filter((part) => part.startsWith(sessionCookie + '='))
  if (cookies.length === 1 && /^__Host-medilingo-session=[A-Za-z0-9_.-]{1,128}$/.test(cookies[0])) {
    headers.set('Cookie', cookies[0])
  }
  if (clientIP) {
    // Cloudflare supplies this header at the edge. Do not forward browser-controlled secondary IP headers.
    const ip = request.headers.get('CF-Connecting-IP')
    if (!ip) return apiError(403, '로그인 요청을 확인할 수 없습니다.')
    headers.set('X-MediLingo-Client-IP', ip)
  }
  const hasBody = method === 'POST' || method === 'PUT'
  if (hasBody) headers.set('Content-Type', request.headers.get('Content-Type') || 'application/json')
  try {
    const upstream = await fetch(backend + path, {
      method, headers, body: hasBody ? request.body : undefined,
      redirect: 'manual', signal: AbortSignal.timeout(85_000),
    })
    if (upstream.status === 204 && path.startsWith('/internal/auth/')) {
      const responseHeaders = new Headers({ 'Cache-Control': 'no-store' })
      const cookie = upstream.headers.get('Set-Cookie')
      if (method === 'POST' && cookie?.startsWith(sessionCookie + '=')) responseHeaders.set('Set-Cookie', cookie)
      return new Response(null, { status: 204, headers: responseHeaders })
    }
    if ((upstream.status >= 300 && upstream.status < 400) ||
        !/^application\/json(?:\s*;|$)/i.test(upstream.headers.get('Content-Type') || '')) {
      return apiError(502, '백엔드 응답을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.')
    }
    return new Response(await upstream.arrayBuffer(), {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      return apiError(504, '서버 응답이 지연되고 있습니다. 저장 여부를 먼저 확인한 뒤 다시 시도해 주세요.')
    }
    return apiError(502, '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
  }
}
