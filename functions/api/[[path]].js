import { apiError, callBackend, sameOrigin } from '../_shared/backend.js'

export function onRequest(context) {
  const { request } = context
  const url = new URL(request.url)
  const method = request.method
  const path = url.pathname
  if (method === 'GET' && path === '/api/session') {
    return callBackend(context, '/internal/auth/session')
  }
  const prefix = '/api/medilingo/v1'
  const allowed = (method === 'GET' && [prefix + '/template/list', prefix + '/card/list'].includes(path)) ||
    (method === 'POST' && [prefix + '/card/detail', prefix + '/card/translation'].includes(path)) ||
    (['GET', 'PUT', 'DELETE'].includes(method) && /^\/api\/medilingo\/v1\/card\/detail\/[0-9]+$/.test(path))
  if (!allowed) return apiError(404, 'API 경로를 찾을 수 없습니다.')
  if (method !== 'GET' && !sameOrigin(request)) return apiError(403, '허용되지 않은 출처의 요청입니다.')
  return callBackend(context, path + url.search)
}
