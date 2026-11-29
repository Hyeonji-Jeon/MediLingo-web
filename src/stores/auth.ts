import { defineStore } from 'pinia'
import { ref } from 'vue'

type AuthStatus = 'pending' | 'authenticated' | 'anonymous' | 'unavailable'

export const useAuthStore = defineStore('auth', () => {
  const status = ref<AuthStatus>('pending')
  let checking: Promise<AuthStatus> | undefined

  function initialize(): Promise<AuthStatus> {
    if (status.value !== 'pending') return Promise.resolve(status.value)
    if (!checking) {
      checking = fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' })
        .then((result) => {
          status.value = result.status === 204 ? 'authenticated'
            : result.status === 401 ? 'anonymous' : 'unavailable'
          return status.value
        })
        .catch(() => {
          status.value = 'unavailable'
          return status.value
        })
    }
    return checking
  }

  function redirectToLogin() {
    status.value = 'anonymous'
    window.location.replace('/login')
  }

  async function authorizeNavigation() {
    const session = await initialize()
    if (session === 'anonymous') redirectToLogin()
    return session === 'authenticated'
  }

  return { status, initialize, authorizeNavigation, redirectToLogin }
})
