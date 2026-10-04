import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plug } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { IntegrationConnection, Resource, WebhookEndpoint } from '@/lib/types'
import { humanize } from '@/lib/utils'

const PROVIDERS = [
  { value: 'slack', label: 'Slack' },
  { value: 'discord', label: 'Discord' },
  { value: 'google_calendar', label: 'Google Calendar' },
  { value: 'google_drive', label: 'Google Drive' },
]

export function IntegrationsPage() {
  const queryClient = useQueryClient()
  const [connecting, setConnecting] = useState(false)
  const [webhook, setWebhook] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['integrations'],
    queryFn: () => api.get<Resource<{ connections: IntegrationConnection[]; webhooks: WebhookEndpoint[] }>>('/integrations').then((r) => r.data),
  })
  const test = useMutation({
    mutationFn: (id: number) => api.post<Resource<{ connected_as: string; excerpt: string }>>(`/integrations/${id}/test`),
    onSuccess: ({ data: result }) => toast.success(result.connected_as),
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Page>
      <PageHeader
        title="Integrations"
        meta="Connections store an account label and the name of an environment variable. The secret itself stays out of Dailywork."
        actions={
          <>
            <Button size="sm" onClick={() => setWebhook(true)}>Webhook</Button>
            <Button size="sm" variant="primary" onClick={() => setConnecting(true)}><Plug /> Connect</Button>
          </>
        }
      />
      <Card>
        <CardHeader title="Connected" />
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.connections.length === 0 ? (
          <EmptyState icon={Plug} title="Nothing connected" hint="Connect Slack, Discord, Google Calendar, or Google Drive by label." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.connections.map((connection) => (
              <li key={connection.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <span className="font-medium">{humanize(connection.provider)}</span>
                <Badge tone="success">{connection.connected_as}</Badge>
                <span className="text-xs text-slate-500">{connection.key_path}</span>
                <Button size="sm" className="ml-auto" disabled={test.isPending} onClick={() => test.mutate(connection.id)}>Test</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {data && data.webhooks.length > 0 && (
        <Card>
          <CardHeader title="Webhooks" />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.webhooks.map((endpoint) => (
              <li key={endpoint.id} className="px-3 py-2.5 text-sm">
                <p className="font-medium">{endpoint.url}</p>
                <p className="text-xs text-slate-500">{endpoint.events.join(', ')}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {connecting && <ConnectDialog onClose={() => { setConnecting(false); void queryClient.invalidateQueries({ queryKey: ['integrations'] }) }} />}
      {webhook && <WebhookDialog onClose={() => { setWebhook(false); void queryClient.invalidateQueries({ queryKey: ['integrations'] }) }} />}
    </Page>
  )
}

function ConnectDialog({ onClose }: { onClose: () => void }) {
  const [provider, setProvider] = useState('slack')
  const [label, setLabel] = useState('')
  const [keyPath, setKeyPath] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/integrations', { provider, account_label: label, key_path: keyPath }),
    onSuccess: () => { toast.success(`Connected as ${label}`); onClose() },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }} title="Connect" description="Use the name of an environment variable, not the token." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={save.isPending} disabled={!label || !keyPath} onClick={() => save.mutate()}>Connect</Button></>}>
      <div className="grid gap-3">
        <Field label="Provider">{(id) => <Select id={id} value={provider} onChange={(e) => setProvider(e.target.value)}>{PROVIDERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select>}</Field>
        <Field label="Account label">{(id) => <Input id={id} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="HillBCS" autoFocus />}</Field>
        <Field label="Environment variable">{(id) => <Input id={id} value={keyPath} onChange={(e) => setKeyPath(e.target.value)} placeholder="SLACK_BOT" className="font-mono" />}</Field>
      </div>
    </Dialog>
  )
}

function WebhookDialog({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('')
  const [keyPath, setKeyPath] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/webhooks', { url, events: ['test'], key_path: keyPath }),
    onSuccess: () => { toast.success('Webhook added'); onClose() },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }} title="Outbound webhook" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={save.isPending} disabled={!url || !keyPath} onClick={() => save.mutate()}>Add</Button></>}>
      <div className="grid gap-3">
        <Field label="URL">{(id) => <Input id={id} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/hooks/dailywork" />}</Field>
        <Field label="Environment variable">{(id) => <Input id={id} value={keyPath} onChange={(e) => setKeyPath(e.target.value)} placeholder="WEBHOOK_SECRET" className="font-mono" />}</Field>
      </div>
    </Dialog>
  )
}
