import { hasEnvelopeKey, isEnvelope, openPayload, sealPayload } from './crypto'

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message)
  }
}

async function request(path: string, method: string, body?: unknown, signal?: AbortSignal) {
  const encrypt = hasEnvelopeKey()
  const sealed =
    body === undefined
      ? undefined
      : JSON.stringify(encrypt ? await sealPayload(body) : body)
  return fetch('/api/' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-flowpilot': '1',
      ...(encrypt ? { 'x-fp-enc': '1' } : {}),
    },
    credentials: 'same-origin',
    body: sealed,
    signal,
    cache: 'no-store',
  })
}

let pending: Promise<boolean> | undefined
async function renew() {
  const refresh = async () => (await request('auth/refresh', 'POST')).ok
  // Serialise cross-tab rotation. A tab joining after another refresh uses the new cookies.
  return navigator.locks ? navigator.locks.request('flowpilot-session', refresh) : refresh()
}

function redirectToLogin() {
  if (typeof window === 'undefined') return
  const path = window.location.pathname
  if (/^\/(login|signup|forgot|reset|verify|admin\/login)$/.test(path) || path === '/') return
  window.location.replace(path.startsWith('/admin') ? '/admin/login' : '/login')
}

export async function api<T = unknown>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  let response = await request(path, method, body, signal)
  const isAuthPublic = /^auth\/(login|signup|refresh|forgot|verify|reset)/.test(path)
  if (response.status === 401 && !isAuthPublic) {
    pending ??= renew().finally(() => {
      pending = undefined
    })
    if (await pending) response = await request(path, method, body, signal)
  }
  const raw = await response.json().catch(() => ({ message: 'Invalid response. Try again.' }))
  const data =
    response.headers.get('x-fp-enc') === '1' && isEnvelope(raw)
      ? await openPayload<Record<string, unknown>>(raw).catch(() => ({
          message: 'Unable to decrypt response.',
        }))
      : raw
  if (!response.ok) {
    if (response.status === 401 && !isAuthPublic && path !== 'auth/me') redirectToLogin()
    throw new ApiError(
      String((data as { message?: string }).message || 'Request failed'),
      response.status,
      String((data as { code?: string }).code || 'ERROR'),
    )
  }
  return data as T
}
