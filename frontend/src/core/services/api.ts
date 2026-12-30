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
  return fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-flowpilot': '1' },
    credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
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
export async function api<T = unknown>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  let response = await request(path, method, body, signal)
  if (response.status === 401 && !/^auth\/(login|signup|refresh|forgot|verify|reset)/.test(path)) {
    pending ??= renew().finally(() => {
      pending = undefined
    })
    if (await pending) response = await request(path, method, body, signal)
  }
  const data = await response.json().catch(() => ({ message: 'Invalid response. Try again.' }))
  if (!response.ok) throw new ApiError(data.message || 'Request failed', response.status, data.code)
  return data as T
}
