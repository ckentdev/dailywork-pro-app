import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { useAiAgents, useProjectRoles } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'

interface Organization {
  id: number
  name: string
  slug: string
  domain: string | null
  logo_url: string | null
  settings: { week_capacity_hours?: number | null; default_currency?: string | null } | null
  owner_id: number
  members_count: number
}

export function OrganizationSettingsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['organization'],
    queryFn: () => api.get<{ data: Organization }>('/organization').then((r) => r.data),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  return <OrganizationSettings key={`${data.id}:${data.name}:${data.slug}:${data.domain ?? ''}:${data.logo_url ?? ''}`} organization={data} />
}

function OrganizationSettings({ organization }: { organization: Organization }) {
  const { can, refresh } = useAuth()
  const session = useSession()
  const queryClient = useQueryClient()
  const canManage = can('settings.manage')
  const isOwner = session.membership?.role.slug === 'owner'
  const { data: projectRoles = [] } = useProjectRoles()
  const { data: agents = [] } = useAiAgents()
  const [name, setName] = useState(organization.name)
  const [domain, setDomain] = useState(organization.domain ?? '')
  const [capacity, setCapacity] = useState(String(organization.settings?.week_capacity_hours ?? 40))
  const [currency, setCurrency] = useState(organization.settings?.default_currency ?? 'USD')
  const fileRef = useRef<HTMLInputElement>(null)

  const uploadLogo = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('logo', file)
      return api.post('/organization/logo', body)
    },
    onSuccess: () => {
      toast.success('Logo updated')
      void queryClient.invalidateQueries({ queryKey: ['organization'] })
      void refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const save = useMutation({
    mutationFn: () => api.patch('/organization', {
      name: name.trim(),
      ...(isOwner ? { domain: domain.trim() } : {}),
      settings: { week_capacity_hours: Number(capacity) || null, default_currency: currency.toUpperCase() },
    }),
    onSuccess: () => {
      toast.success('Organization settings saved')
      void queryClient.invalidateQueries({ queryKey: ['organization'] })
      void queryClient.invalidateQueries({ queryKey: ['workload'] })
      void refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const dirty = name !== organization.name || (isOwner && domain.trim() !== (organization.domain ?? '')) || capacity !== String(organization.settings?.week_capacity_hours ?? 40) || currency !== (organization.settings?.default_currency ?? 'USD')

  return (
    <Page>
      <PageHeader breadcrumbs={[{ label: 'Administration', to: '/admin' }, { label: 'Organization' }]} title="Organization settings" meta={`${organization.members_count} active members · /${organization.slug}`} />
      <div className="space-y-4">
        <Card>
          <CardHeader title="General" />
          <CardBody className="space-y-3">
            <div className="flex items-center gap-4">
              {organization.logo_url ? (
                <img src={organization.logo_url} alt="" className="size-16 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="grid size-16 shrink-0 place-items-center rounded-md bg-primary-subtle text-lg font-bold text-primary">{organization.name.charAt(0)}</span>
              )}
              {canManage && (
                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) uploadLogo.mutate(file)
                      event.target.value = ''
                    }}
                  />
                  <Button size="sm" onClick={() => fileRef.current?.click()} loading={uploadLogo.isPending}>
                    <Upload /> {organization.logo_url ? 'Change logo' : 'Upload logo'}
                  </Button>
                  <p className="mt-1 text-xs text-text-muted">PNG, JPEG, or WebP. Shown in the sidebar.</p>
                </div>
              )}
            </div>
            <Field label="Organization name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} disabled={!canManage} />}</Field>
            <Field label="Domain" hint="Saved by the owner. Shown next to the role. Domain only, for example acme.com.">
              {(id) => <Input id={id} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="acme.com" disabled={!isOwner} />}
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Weekly capacity per person" hint="Hours; used for workload and overload warnings.">
                {(id) => <Input id={id} type="number" min={1} max={80} value={capacity} onChange={(e) => setCapacity(e.target.value)} disabled={!canManage} />}
              </Field>
              <Field label="Default currency" hint="ISO code, e.g. USD, EUR, PHP.">
                {(id) => <Input id={id} value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} disabled={!canManage} className="uppercase" />}
              </Field>
            </div>
            {canManage && (
              <div className="flex justify-end">
                <Button variant="primary" size="sm" disabled={!dirty || !name.trim()} loading={save.isPending} onClick={() => save.mutate()}>
                  Save changes
                </Button>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Project roles" meta="assigned per project, on top of organization roles" />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {projectRoles.map((role) => (
              <li key={role.id} className="px-3 py-2">
                <p className="font-medium">{role.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">{role.permissions.join(', ') || 'No extra permissions'}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="AI agents" meta="separate identities; never counted as people" />
          {agents.length === 0 ? (
            <p className="px-3 py-4 text-sm text-slate-400">No AI agents configured.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {agents.map((agent) => (
                <li key={agent.id} className="flex items-center gap-3 px-3 py-2">
                  <Avatar name={agent.name} isAgent size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{agent.name}</p>
                    <p className="truncate text-xs text-slate-500">{agent.persona ?? agent.description}</p>
                  </div>
                  {agent.model && <span className="font-mono text-xs text-slate-500">{agent.model}</span>}
                  <Badge tone={agent.status === 'active' ? 'success' : 'neutral'}>{agent.status}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800">Agent credentials are stored as secret references and are never shown here.</p>
        </Card>
      </div>
    </Page>
  )
}
