import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Server } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { BackupRecord, InfraDomain, InfraServer, Resource, SecretRef, Tone } from '@/lib/types'
import { formatDate } from '@/lib/utils'

type Tab = 'servers' | 'domains' | 'backups'

const domainTone: Record<InfraDomain['status'], Tone> = { active: 'success', expiring: 'warning', expired: 'danger' }
const backupTone: Record<BackupRecord['status'], Tone> = { ok: 'success', failed: 'danger', overdue: 'warning' }

export function InfrastructurePage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'servers'
  const manage = can('infrastructure.manage')
  const setTab = (value: Tab) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value === 'servers') next.delete('tab')
      else next.set('tab', value)
      return next
    })

  return (
    <Page>
      <PageHeader title="Infrastructure" meta="Servers, domains and backups. Keys stay in the environment, never in this app." />
      <Toolbar>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'servers', label: 'Servers' }, { value: 'domains', label: 'Domains' }, { value: 'backups', label: 'Backups' }]} />
      </Toolbar>
      {tab === 'servers' && <Servers manage={manage} />}
      {tab === 'domains' && <Domains manage={manage} />}
      {tab === 'backups' && <Backups manage={manage} />}
    </Page>
  )
}

function Servers({ manage }: { manage: boolean }) {
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['servers'],
    queryFn: () => api.get<Resource<InfraServer[]>>('/servers').then((r) => r.data),
  })

  return (
    <>
      <Toolbar>{manage && <Button size="sm" variant="primary" className="ml-auto" onClick={() => setCreating(true)}><Plus /> Server</Button>}</Toolbar>
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState icon={Server} title="No servers" hint="Record where each project runs. Point SSH at an environment variable name." />
        ) : (
          <Table>
            <thead><tr><Th>Name</Th><Th>Address</Th><Th>SSH</Th><Th>Projects</Th><Th>Status</Th></tr></thead>
            <tbody>
              {data.map((server) => (
                <Tr key={server.id}>
                  <Td><span className="font-medium">{server.name}</span>{server.provider && <span className="ml-2 text-xs text-slate-500">{server.provider}</span>}</Td>
                  <Td className="font-mono text-xs">{server.ip_address ?? server.ssh_host ?? '—'}</Td>
                  <Td className="text-xs text-slate-500">{server.ssh_user ? `${server.ssh_user}@` : ''}{server.ssh_secret?.key_path ?? 'No key reference'}</Td>
                  <Td>{server.projects.map((project) => <Link key={project.id} to={`/projects/${project.id}`} className="mr-2 text-xs underline">{project.code}</Link>)}</Td>
                  <Td><Badge tone={server.status === 'active' ? 'success' : server.status === 'maintenance' ? 'warning' : 'neutral'}>{server.status}</Badge></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && <ServerDialog onClose={() => setCreating(false)} />}
    </>
  )
}

function ServerDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [provider, setProvider] = useState('')
  const [ip, setIp] = useState('')
  const [sshUser, setSshUser] = useState('')
  const [sshHost, setSshHost] = useState('')
  const [keyPath, setKeyPath] = useState('')
  const save = useMutation({
    mutationFn: async () => {
      let ssh_secret_ref_id: number | null = null
      if (keyPath.trim()) {
        const secret = await api.post<Resource<SecretRef>>('/secret-references', { key_path: keyPath.trim(), description: `${name} SSH` })
        ssh_secret_ref_id = secret.data.id
      }
      return api.post('/servers', { name: name.trim(), provider: provider || null, ip_address: ip || null, ssh_user: sshUser || null, ssh_host: sshHost || null, ssh_secret_ref_id })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['servers'] })
      toast.success('Server added')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Add server" description="Store the name of the environment variable that holds the key, such as TCC_SSH." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!name.trim()} loading={save.isPending} onClick={() => save.mutate()}>Add</Button></>}>
      <div className="space-y-3">
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}</Field>
        <Field label="Provider" optional>{(id) => <Input id={id} value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="hetzner" />}</Field>
        <Field label="IP address" optional>{(id) => <Input id={id} value={ip} onChange={(e) => setIp(e.target.value)} placeholder="203.0.113.10" />}</Field>
        <Field label="SSH user" optional>{(id) => <Input id={id} value={sshUser} onChange={(e) => setSshUser(e.target.value)} placeholder="deploy" />}</Field>
        <Field label="SSH host" optional>{(id) => <Input id={id} value={sshHost} onChange={(e) => setSshHost(e.target.value)} />}</Field>
        <Field label="Secret reference" hint="An environment variable name. The key itself is never saved.">{(id) => <Input id={id} value={keyPath} onChange={(e) => setKeyPath(e.target.value)} placeholder="TCC_SSH" className="font-mono" />}</Field>
      </div>
    </Dialog>
  )
}

function Domains({ manage }: { manage: boolean }) {
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['domains'],
    queryFn: () => api.get<Resource<InfraDomain[]>>('/domains').then((r) => r.data),
  })

  return (
    <>
      <Toolbar>{manage && <Button size="sm" variant="primary" className="ml-auto" onClick={() => setCreating(true)}><Plus /> Domain</Button>}</Toolbar>
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState title="No domains" hint="Track registrar and SSL expiry. The dashboard warns when a certificate is inside 14 days." />
        ) : (
          <Table>
            <thead><tr><Th>Domain</Th><Th>Project</Th><Th>SSL expires</Th><Th>Domain expires</Th><Th>Status</Th></tr></thead>
            <tbody>
              {data.map((domain) => (
                <Tr key={domain.id}>
                  <Td className="font-medium">{domain.name}</Td>
                  <Td>{domain.project?.name ?? '—'}</Td>
                  <Td>{formatDate(domain.ssl_expires_at)}{domain.ssl_issuer ? <span className="ml-1 text-xs text-slate-500">{domain.ssl_issuer}</span> : null}</Td>
                  <Td>{formatDate(domain.expires_at)}</Td>
                  <Td><Badge tone={domainTone[domain.status]}>{domain.status}</Badge></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && <DomainDialog onClose={() => setCreating(false)} />}
    </>
  )
}

function DomainDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [ssl, setSsl] = useState('')
  const [expires, setExpires] = useState('')
  const [issuer, setIssuer] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/domains', { name: name.trim(), ssl_expires_at: ssl || null, expires_at: expires || null, ssl_issuer: issuer || null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['domains'] })
      toast.success('Domain added')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Add domain" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!name.trim()} loading={save.isPending} onClick={() => save.mutate()}>Add</Button></>}>
      <div className="space-y-3">
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="app.example.com" autoFocus />}</Field>
        <Field label="SSL expires" optional>{(id) => <Input id={id} type="date" value={ssl} onChange={(e) => setSsl(e.target.value)} />}</Field>
        <Field label="Domain expires" optional>{(id) => <Input id={id} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />}</Field>
        <Field label="SSL issuer" optional>{(id) => <Input id={id} value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="Let's Encrypt" />}</Field>
      </div>
    </Dialog>
  )
}

function Backups({ manage }: { manage: boolean }) {
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['backups'],
    queryFn: () => api.get<Resource<BackupRecord[]>>('/backups').then((r) => r.data),
  })
  const mark = useMutation({
    mutationFn: ({ id, status }: { id: number; status: BackupRecord['status'] }) => api.patch(`/backups/${id}`, { status, last_run_at: new Date().toISOString() }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['backups'] }),
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <>
      <Toolbar>{manage && <Button size="sm" variant="primary" className="ml-auto" onClick={() => setCreating(true)}><Plus /> Backup</Button>}</Toolbar>
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState title="No backup records" hint="Record the last run. This app does not start backups itself." />
        ) : (
          <Table>
            <thead><tr><Th>Where</Th><Th>Type</Th><Th>Last run</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {data.map((backup) => (
                <Tr key={backup.id}>
                  <Td>{backup.server?.name ?? backup.project?.name ?? backup.location_ref ?? '—'}</Td>
                  <Td className="capitalize">{backup.type}</Td>
                  <Td>{formatDate(backup.last_run_at)}</Td>
                  <Td><Badge tone={backupTone[backup.status]}>{backup.status}</Badge></Td>
                  <Td className="text-right">{manage && backup.status !== 'ok' && <Button size="sm" onClick={() => mark.mutate({ id: backup.id, status: 'ok' })}>Mark ok</Button>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && <BackupDialog onClose={() => setCreating(false)} />}
    </>
  )
}

function BackupDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [type, setType] = useState('database')
  const [location, setLocation] = useState('')
  const [notes, setNotes] = useState('')
  const servers = useQuery({ queryKey: ['servers'], queryFn: () => api.get<Resource<InfraServer[]>>('/servers').then((r) => r.data) })
  const [serverId, setServerId] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/backups', { type, location_ref: location || null, notes: notes || null, server_id: serverId ? Number(serverId) : null, status: 'ok', last_run_at: new Date().toISOString() }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['backups'] })
      toast.success('Backup recorded')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Record a backup" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="space-y-3">
        <Field label="Server" optional>
          {(id) => (
            <Select id={id} value={serverId} onChange={(e) => setServerId(e.target.value)}>
              <option value="">None</option>
              {(servers.data ?? []).map((server) => <option key={server.id} value={server.id}>{server.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Type">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="database">Database</option>
              <option value="files">Files</option>
              <option value="full">Full</option>
            </Select>
          )}
        </Field>
        <Field label="Location reference" optional hint="A bucket or path name, not credentials.">{(id) => <Input id={id} value={location} onChange={(e) => setLocation(e.target.value)} />}</Field>
        <Field label="Notes" optional>{(id) => <Textarea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </div>
    </Dialog>
  )
}
