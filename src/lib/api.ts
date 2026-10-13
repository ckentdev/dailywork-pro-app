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

/**
 * End the server session without following Fortify's redirect.
 * A followed redirect can drop the Set-Cookie that expires the session.
 */
export async function logoutRequest(): Promise<void> {
  await postLogout(false)
}

async function postLogout(retried: boolean): Promise<void> {
  await ensureCsrfCookie()

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  }
  const xsrf = readCookie('XSRF-TOKEN')
  if (xsrf) headers['X-XSRF-TOKEN'] = xsrf

  const response = await fetch('/auth/logout', {
    method: 'POST',
    headers,
    credentials: 'include',
    redirect: 'manual',
  })

  if (response.status === 419 && !retried) {
    await ensureCsrfCookie(true)
    return postLogout(true)
  }

  // 204 is the JSON logout. 302 and an opaque redirect mean the browser kept the expiring cookies.
  if (response.status === 204 || response.status === 302 || response.type === 'opaqueredirect' || response.status === 401) return

  const contentType = response.headers.get('content-type') ?? ''
  const data: unknown = response.status === 0 ? null : contentType.includes('application/json') ? await response.json() : await response.text()
  const json = (typeof data === 'object' && data !== null ? data : {}) as { message?: string; errors?: Record<string, string[]> }
  throw new ApiError(response.status, json.message || response.statusText || 'Request failed', json.errors ?? {}, data)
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

const MODEL_LABELS: Record<string, string> = {
  AiAgent: 'agent',
  AiConversation: 'conversation',
  AutomationRule: 'automation',
  CalendarEvent: 'event',
  ClientContact: 'contact',
  DocumentTemplate: 'template',
  FileRecord: 'file',
  InvoiceTemplate: 'template',
  KbArticle: 'article',
  LedgerEntry: 'transaction',
  MaintenancePlan: 'maintenance plan',
  ProjectModule: 'module',
  ShareLink: 'share link',
  SupportTicket: 'ticket',
  TestCase: 'test',
  TestRun: 'test run',
  TestSuite: 'test suite',
  TimeEntry: 'time entry',
  VaultAccount: 'saved account',
  WikiPage: 'page',
}

export type ErrorTone = 'missing' | 'denied' | 'offline' | 'failed'

/** Plain-language title, message, and tone for an API or network failure. */
export function errorCopy(error: unknown): { title: string; message: string; tone: ErrorTone } {
  const status = error instanceof ApiError ? error.status : undefined
  const raw = rawErrorText(error)
  const tone = errorTone(status, raw)
  return { title: errorTitle(tone), message: humanizeMessage(raw, status), tone }
}

export function errorMessage(error: unknown): string {
  return errorCopy(error).message
}

function rawErrorText(error: unknown): string {
  if (error instanceof ApiError) return Object.values(error.errors)[0]?.[0] ?? error.message
  if (error instanceof Error) return error.message
  return ''
}

function errorTone(status: number | undefined, message: string): ErrorTone {
  if (/no query results for model/i.test(message) || status === 404) return 'missing'
  if (status === 401 || status === 403 || status === 419 || /^unauthenticated\.?$/i.test(message) || /^this action is unauthorized\.?$/i.test(message)) return 'denied'
  if (/failed to fetch|networkerror|load failed|network request failed|connection refused/i.test(message)) return 'offline'
  return 'failed'
}

function errorTitle(tone: ErrorTone): string {
  if (tone === 'missing') return "We couldn't find this"
  if (tone === 'denied') return "You can't open this"
  if (tone === 'offline') return "Couldn't reach the server"
  return "Couldn't load this"
}

function humanizeMessage(message: string, status?: number): string {
  const trimmed = message.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const model = trimmed.match(/No query results for model \[([^\]]+)\]/i)
  if (model) {
    const label = modelLabel(model[1])
    return `This ${label} isn't available. It may have been removed, or you don't have access to it.`
  }
  if (/^unauthenticated\.?$/i.test(trimmed) || (status === 401 && isStockMessage(trimmed))) return 'Your session ended. Sign in again to continue.'
  if (/^this action is unauthorized\.?$/i.test(trimmed) || (status === 403 && isStockMessage(trimmed))) return "You don't have permission to do that."
  if (/^csrf token mismatch\.?$/i.test(trimmed) || status === 419) return 'This page expired. Refresh it and try again.'
  if (/^too many attempts\.?$/i.test(trimmed) || (status === 429 && isStockMessage(trimmed))) return 'Too many attempts. Wait a moment and try again.'
  if (/^the given data was invalid\.?$/i.test(trimmed)) return 'Check the form and try again.'
  if (/failed to fetch|networkerror|load failed|network request failed|connection refused/i.test(trimmed)) return "We couldn't reach the server. Check your connection and try again."
  if (!trimmed || isStockMessage(trimmed) || isTechnical(trimmed)) return fallbackMessage(status)
  return trimmed
}

function modelLabel(className: string): string {
  const base = className.split(/\\+/).pop() || 'item'
  return MODEL_LABELS[base] ?? base.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
}

function isStockMessage(message: string): boolean {
  return /^(server error|internal server error|not found|forbidden|unauthorized|unauthenticated|request failed|error|bad request|method not allowed|too many requests)\.?$/i.test(message)
}

function isTechnical(message: string): boolean {
  return /sqlstate|app\\|illuminate\\|symfony\\|vendor[\\/]|stack trace|\.php\b|undefined (method|property|variable|index|array)|syntax error|allowed memory|curl error|connection refused|target class \[|pdoexception|errorexception|call to a member function|trying to get property|maximum execution time|<!doctype|<html/i.test(message)
}

function fallbackMessage(status?: number): string {
  if (status === 401) return 'Your session ended. Sign in again to continue.'
  if (status === 403) return "You don't have permission to do that."
  if (status === 404) return "We couldn't find that. It may have been removed, or the link is out of date."
  if (status === 419) return 'This page expired. Refresh it and try again.'
  if (status === 422) return 'Check the form and try again.'
  if (status === 429) return 'Too many attempts. Wait a moment and try again.'
  if (status !== undefined && status >= 500) return 'Something went wrong on our side. Try again in a moment.'
  return 'Something went wrong. Please try again.'
}

/**
 * Map Laravel 422 field errors onto a react-hook-form instance. Returns true when handled.
 */
export function applyFormErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>): boolean {
  if (!(error instanceof ApiError) || !error.isValidation) return false
  for (const [field, messages] of Object.entries(error.errors)) {
    setError(field.split('.')[0] as Path<T>, { type: 'server', message: humanizeMessage(messages[0], 422) })
  }
  return true
}
