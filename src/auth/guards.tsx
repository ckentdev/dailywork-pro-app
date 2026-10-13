import { Building2, ShieldOff } from 'lucide-react'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { CreateOrganizationDialog } from '@/components/layout/CreateOrganizationDialog'
import { Button } from '@/components/ui/button'
import { EmptyState, PageLoader } from '@/components/ui/feedback'
import { applyAppMeta, applyHomeMeta, usePageDocumentTitle } from '@/lib/page-meta'
import { syncStatusBar } from '@/lib/theme'
import { useAuth } from './AuthProvider'

export function RequireAuth() {
  const { session, isLoading } = useAuth()
  const location = useLocation()

  useLayoutEffect(() => {
    const landing = document.getElementById('seo-landing')
    const apply = (show: boolean) => {
      document.documentElement.classList.toggle('dw-app', !show)
      syncStatusBar()
      if (landing instanceof HTMLElement) landing.inert = !show
      if (show) applyHomeMeta()
      else applyAppMeta()
    }
    if (isLoading && location.pathname === '/') return
    apply(location.pathname === '/' && !session)
    return () => apply(false)
  }, [isLoading, session, location.pathname])

  if (isLoading) return location.pathname === '/' ? null : <PageLoader />
  if (!session) {
    if (location.pathname === '/') return null
    const redirect = `?redirect=${encodeURIComponent(location.pathname + location.search)}`
    return <Navigate to={`/login${redirect}`} replace />
  }
  if (!session.current_organization) return <NoOrganization />
  if (!session.user.onboarded && location.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />

  return <Outlet />
}

export function RequireGuest() {
  const { session, isLoading } = useAuth()
  if (isLoading) return <PageLoader />
  if (session) return <Navigate to="/" replace />
  return <Outlet />
}

/** Renders children only when the user has one of the organization permissions. */
export function Gate({ permissions, internalOnly, children }: { permissions?: string[]; internalOnly?: boolean; children: ReactNode }) {
  const { session, canAny } = useAuth()
  const allowed = (!permissions || canAny(...permissions)) && !(internalOnly && session?.is_external)
  if (!allowed) {
    return <EmptyState icon={ShieldOff} title="You don't have access to this page" hint="Ask an administrator if you think you should." className="py-24" />
  }
  return <>{children}</>
}

function NoOrganization() {
  const { session, logout } = useAuth()
  usePageDocumentTitle('No active organization')
  const [creating, setCreating] = useState(false)
  const suspended = session?.organizations.filter((organization) => organization.status !== 'active') ?? []

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-md text-center">
        <Building2 className="mx-auto mb-3 size-6 text-text-muted" aria-hidden />
        <h1 className="text-lg font-semibold">No active organization</h1>
        <p className="mt-2 text-slate-500">
          {suspended.length > 0
            ? `Your access to ${suspended.map((o) => o.name).join(', ')} is ${suspended[0].status}. Contact an administrator of that organization.`
            : "You aren't a member of any organization yet. Ask for an invitation, or create your own."}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={() => void logout()}>Sign out</Button>
          <Button variant="primary" onClick={() => setCreating(true)}>
            Create organization
          </Button>
        </div>
        <CreateOrganizationDialog open={creating} onOpenChange={setCreating} />
      </div>
    </div>
  )
}
