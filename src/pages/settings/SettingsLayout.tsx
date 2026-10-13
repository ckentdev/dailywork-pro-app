import { Navigate, useLocation, useOutlet } from 'react-router-dom'
import { LinkTabs } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'

const SETTINGS_TABS = [
  { to: '/settings/profile', label: 'Profile' },
  { to: '/settings/security', label: 'Security' },
  { to: '/settings/availability', label: 'Availability' },
  { to: '/settings/notifications', label: 'Notifications' },
]

export function SettingsLayout() {
  const outlet = useOutlet()
  const { pathname } = useLocation()
  const current = SETTINGS_TABS.find((tab) => tab.to === pathname)
  if (!outlet) return <Navigate to="/settings/profile" replace />

  return (
    <Page>
      <PageHeader title="Account settings" documentTitle={current?.label ?? 'Account settings'} />
      <LinkTabs
        className="mb-5"
        tabs={SETTINGS_TABS}
      />
      {outlet}
    </Page>
  )
}
