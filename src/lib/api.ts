import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

const ORGANIZATION_KEY = 'dailywork.organization'

export class ApiError extends Error {
  readonly status: number
  readonly errors: Record<string, string[]>
  readonly data: unknown

  constructor(status: number, message: string, errors: Record<string, string[]> = {}, data: unknown = null) {
    super(message)
    this.status = status
    this.errors = errors
    this.data = data
  }

  get isValidation(): boolean {
    return this.status === 422
  }
}

export function getOrganizationId(): string | null {
  return localStorage.getItem(ORGANIZATION_KEY)
}

export function setOrganizationId(id: number | null): void {
  if (id === null) localStorage.removeItem(ORGANIZATION_KEY)
  else localStorage.setItem(ORGANIZATION_KEY, String(id))
}

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null
}

export async function ensureCsrfCookie(force = false): Promise<void> {
  if (!force && readCookie('XSRF-TOKEN')) return
  await fetch('/sanctum/csrf-cookie', { credentials: 'include', headers: { Accept: 'application/json' } })
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>

export function toQueryString(params?: QueryParams): string {
  if (!params) return ''
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

function resolveUrl(path: string): string {
  if (path.startsWith('/auth') || path.startsWith('/sanctum')) return path
  return `/api/v1${path}`
}

interface RequestOptions {
  query?: QueryParams
  signal?: AbortSignal
}

async function send<T>(method: string, path: string, body?: unknown, options: RequestOptions = {}, retried = false): Promise<T> {
  const isWrite = method !== 'GET'
  if (isWrite) await ensureCsrfCookie()

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  }
  const xsrf = readCookie('XSRF-TOKEN')
  if (xsrf) headers['X-XSRF-TOKEN'] = xsrf
  const organization = getOrganizationId()
  if (organization) headers['X-Organization'] = organization

  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const response = await fetch(resolveUrl(path) + toQueryString(options.query), {
    method,
    headers,
    body: payload,
    credentials: 'include',
    signal: options.signal,
  })

  if (response.status === 419 && !retried) {
    await ensureCsrfCookie(true)
    return send<T>(method, path, body, options, true)
  }

  if (response.status === 204) return undefined as T

  const contentType = response.headers.get('content-type') ?? ''
  const data: unknown = contentType.includes('application/json') ? await response.json() : await response.text()

  if (!response.ok) {
    const json = (typeof data === 'object' && data !== null ? data : {}) as { message?: string; errors?: Record<string, string[]> }
    if (response.status === 401) window.dispatchEvent(new CustomEvent('dailywork:unauthenticated'))
    throw new ApiError(response.status, json.message || response.statusText || 'Request failed', json.errors ?? {}, data)
  }

  return data as T
}

export async function streamPost(
  path: string,
  body: unknown,
  onEvent: (event: Record<string, unknown>) => void,
  signal?: AbortSignal,
): Promise<void> {
  await ensureCsrfCookie()
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  }
  const xsrf = readCookie('XSRF-TOKEN')
  if (xsrf) headers['X-XSRF-TOKEN'] = xsrf
  const organization = getOrganizationId()
  if (organization) headers['X-Organization'] = organization

  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    credentials: 'include',
    signal,
  })

  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null)
    const json = (typeof data === 'object' && data !== null ? data : {}) as { message?: string; errors?: Record<string, string[]> }
    throw new ApiError(response.status, json.message || response.statusText || 'Request failed', json.errors ?? {}, data)
  }

  const reader = response.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const chunks = buffer.split('\n\n')
    buffer = chunks.pop() ?? ''
    for (const chunk of chunks) {
      const line = chunk.split('\n').find((item) => item.startsWith('data: '))
      if (!line) continue
      onEvent(JSON.parse(line.slice(6)) as Record<string, unknown>)
    }
  }
}

export const api = {
  get: <T>(path: string, query?: QueryParams, signal?: AbortSignal) => send<T>('GET', path, undefined, { query, signal }),
  post: <T>(path: string, body?: unknown) => send<T>('POST', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => send<T>('PUT', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => send<T>('PATCH', path, body ?? {}),
  delete: <T = void>(path: string) => send<T>('DELETE', path),
  putRaw: <T>(path: string, body: Blob, signal?: AbortSignal) => sendRaw<T>('PUT', path, body, signal),
}

async function sendRaw<T>(method: string, path: string, body: Blob, signal?: AbortSignal, retried = false): Promise<T> {
  await ensureCsrfCookie()
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/octet-stream',
    'X-Requested-With': 'XMLHttpRequest',
  }
  const xsrf = readCookie('XSRF-TOKEN')
  if (xsrf) headers['X-XSRF-TOKEN'] = xsrf
  const organization = getOrganizationId()
  if (organization) headers['X-Organization'] = organization

  const response = await fetch(resolveUrl(path), { method, headers, body, credentials: 'include', signal })

  if (response.status === 419 && !retried) {
    await ensureCsrfCookie(true)
    return sendRaw<T>(method, path, body, signal, true)
  }

  const data: unknown = (response.headers.get('content-type') ?? '').includes('application/json') ? await response.json() : await response.text()
  if (!response.ok) {
    const json = (typeof data === 'object' && data !== null ? data : {}) as { message?: string; errors?: Record<string, string[]> }
    throw new ApiError(response.status, json.message || response.statusText || 'Request failed', json.errors ?? {}, data)
  }
  return data as T
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const first = Object.values(error.errors)[0]?.[0]
    return first ?? error.message
  }
  if (error instanceof Error) return error.message
  return 'Something went wrong'
}

/**
 * Map Laravel 422 field errors onto a react-hook-form instance. Returns true when handled.
 */
export function applyFormErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>): boolean {
  if (!(error instanceof ApiError) || !error.isValidation) return false
  for (const [field, messages] of Object.entries(error.errors)) {
    setError(field.split('.')[0] as Path<T>, { type: 'server', message: messages[0] })
  }
  return true
}
