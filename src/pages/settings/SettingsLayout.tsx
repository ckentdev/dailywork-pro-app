import { Navigate, useOutlet } from 'react-router-dom'
import { LinkTabs } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'

export function SettingsLayout() {
  const outlet = useOutlet()
  if (!outlet) return <Navigate to="/settings/profile" replace />

  return (
    <Page>
      <PageHeader title="Account settings" />
      <LinkTabs
        className="mb-5"
        tabs={[
          { to: '/settings/profile', label: 'Profile' },
          { to: '/settings/security', label: 'Security' },
          { to: '/settings/availability', label: 'Availability' },
          { to: '/settings/notifications', label: 'Notifications' },
        ]}
      />
      {outlet}
    </Page>
  )
}
