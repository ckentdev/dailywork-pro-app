import { useQuery, useQueryClient, type QueryFunctionContext } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { toast } from 'sonner'
import { api, ApiError, ensureCsrfCookie, errorMessage, getOrganizationId, logoutRequest, setOrganizationId } from '@/lib/api'
import { setMoneyFormat } from '@/lib/money'
import type { Session } from '@/lib/types'

interface AuthValue {
  session: Session | null
  isLoading: boolean
  login: (email: string, password: string, remember: boolean) => Promise<{ twoFactor: boolean }>
  completeTwoFactor: (payload: { code: string } | { recovery_code: string }) => Promise<void>
  logout: (next?: string) => Promise<void>
  refresh: () => Promise<unknown>
  switchOrganization: (organizationId: number) => Promise<void>
  can: (permission: string) => boolean
  canAny: (...permissions: string[]) => boolean
}

const AuthContext = createContext<AuthValue | null>(null)

export const SESSION_KEY = ['session'] as const

async function fetchSession({ signal }: QueryFunctionContext): Promise<Session | null> {
  try {
    return await api.get<Session>('/me', undefined, signal)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { data, isLoading, refetch } = useQuery({
    queryKey: SESSION_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const session = data ?? null
  if (session?.business) setMoneyFormat(session.business)
  else if (!isLoading) setMoneyFormat(null)

  useEffect(() => {
    const current = session?.current_organization?.id
    if (current && getOrganizationId() !== String(current)) setOrganizationId(current)
  }, [session?.current_organization?.id])

  useEffect(() => {
    const onUnauthenticated = () => {
      if (queryClient.getQueryData(SESSION_KEY)) queryClient.setQueryData(SESSION_KEY, null)
    }
    window.addEventListener('dailywork:unauthenticated', onUnauthenticated)
    return () => window.removeEventListener('dailywork:unauthenticated', onUnauthenticated)
  }, [queryClient])

  useEffect(() => {
    if (session) sessionStorage.setItem('dw-signed-in', '1')
    else if (!isLoading) sessionStorage.removeItem('dw-signed-in')
  }, [session, isLoading])

  const login = useCallback(
    async (email: string, password: string, remember: boolean) => {
      await ensureCsrfCookie(true)
      const result = await api.post<{ two_factor?: boolean }>('/auth/login', { email, password, remember })
      if (result?.two_factor) return { twoFactor: true }
      await ensureCsrfCookie(true)
      await refetch()
      return { twoFactor: false }
    },
    [refetch],
  )

  const completeTwoFactor = useCallback(
    async (payload: { code: string } | { recovery_code: string }) => {
      await api.post('/auth/two-factor-challenge', payload)
      await ensureCsrfCookie(true)
      await refetch()
    },
    [refetch],
  )

  const logout = useCallback(async (next = '/login') => {
    const destination = next.startsWith('/') && !next.startsWith('//') ? next : '/login'
    try {
      await logoutRequest()
    } catch (error) {
      toast.error(errorMessage(error))
      return
    }
    sessionStorage.removeItem('dw-signed-in')
    queryClient.clear()
    window.location.replace(destination)
  }, [queryClient])

  const switchOrganization = useCallback(
    async (organizationId: number) => {
      await api.post(`/organizations/${organizationId}/switch`)
      setOrganizationId(organizationId)
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] })
      await refetch()
    },
    [queryClient, refetch],
  )

  const value = useMemo<AuthValue>(() => {
    const permissions = new Set(session?.permissions ?? [])
    return {
      session,
      isLoading,
      login,
      completeTwoFactor,
      logout,
      refresh: refetch,
      switchOrganization,
      can: (permission) => permissions.has(permission),
      canAny: (...keys) => keys.some((key) => permissions.has(key)),
    }
  }, [session, isLoading, login, completeTwoFactor, logout, refetch, switchOrganization])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

/** The signed-in session. Only use below RequireAuth. */
export function useSession(): Session {
  const { session } = useAuth()
  if (!session) throw new Error('useSession requires an authenticated session')
  return session
}
