import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, MoreHorizontal, RefreshCw, Send, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { ActorName } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, InlineAlert, SkeletonRows } from '@/components/ui/feedback'
import { Checkbox, Field, Select, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th } from '@/components/ui/page'
import { useProjectOptions, useRoles, useTeams } from '@/hooks/useData'
import { api, ApiError, errorMessage } from '@/lib/api'
import type { Invitation, Resource, Tone } from '@/lib/types'
import { formatDate, humanize, timeAgo } from '@/lib/utils'

const statusTone: Record<Invitation['status'], Tone> = { pending: 'info', accepted: 'success', expired: 'neutral', revoked: 'danger' }
type Filter = '' | Invitation['status']

export function InvitationsPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('pending')
  const [revoking, setRevoking] = useState<Invitation | null>(null)
  const inviting = params.get('new') === '1'
  const canInvite = can('users.invite')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['invitations', filter],
    queryFn: () => api.get<Resource<Invitation[]>>('/invitations', { status: filter }).then((r) => r.data),
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['invitations'] })
    void queryClient.invalidateQueries({ queryKey: ['admin'] })
  }

  const resend = useMutation({
    mutationFn: (inv: Invitation) => api.post(`/invitations/${inv.id}/resend`),
    onSuccess: (_, inv) => {
      refresh()
      toast.success(`Invitation resent to ${inv.email}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const revoke = useMutation({
    mutationFn: (inv: Invitation) => api.post(`/invitations/${inv.id}/revoke`),
    onSuccess: () => {
      refresh()
      setRevoking(null)
      toast.success('Invitation revoked')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const setInviting = (open: boolean) => {
    const next = new URLSearchParams(params)
    if (open) next.set('new', '1')
    else next.delete('new')
    setParams(next, { replace: true })
  }

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Administration', to: '/admin' }, { label: 'Invitations' }]}
        title="Invitations"
        actions={
          canInvite && (
            <Button variant="primary" size="sm" onClick={() => setInviting(true)}>
              <Send /> Invite people
            </Button>
          )
        }
      />
      <div className="mb-3">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'pending', label: 'Pending' },
            { value: 'accepted', label: 'Accepted' },
            { value: 'expired', label: 'Expired' },
            { value: 'revoked', label: 'Revoked' },
            { value: '', label: 'All' },
          ]}
        />
      </div>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={6} />
        ) : data.length === 0 ? (
          <EmptyState
            icon={Mail}
            title={filter ? `No ${filter} invitations` : 'No invitations yet'}
            action={
              canInvite && (
                <Button size="sm" onClick={() => setInviting(true)}>
                  Invite people
                </Button>
              )
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Email</Th>
                <Th className="w-36">Role</Th>
                <Th className="hidden lg:table-cell">Access</Th>
                <Th className="hidden w-40 md:table-cell">Invited by</Th>
                <Th className="w-28">Status</Th>
                <Th className="hidden w-28 sm:table-cell">Expires</Th>
                {canInvite && <Th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {data.map((inv) => (
                <tr key={inv.id}>
                  <Td>
                    <p className="font-medium">{inv.email}</p>
                    <p className="text-xs text-slate-500">Sent {timeAgo(inv.sent_at)}</p>
                  </Td>
                  <Td>{inv.role?.name ?? '—'}</Td>
                  <Td className="hidden max-w-64 truncate text-xs text-slate-600 lg:table-cell dark:text-slate-400">
                    {[...inv.teams.map((t) => t.name), ...inv.projects.map((p) => p.code)].join(', ') || '—'}
                  </Td>
                  <Td className="hidden md:table-cell">
                    <ActorName actor={inv.invited_by} fallback="—" />
                  </Td>
                  <Td>
                    <Badge tone={statusTone[inv.status]} dot>
                      {humanize(inv.status)}
                    </Badge>
                  </Td>
                  <Td className="hidden text-xs text-slate-500 sm:table-cell">{inv.status === 'accepted' ? `Joined ${formatDate(inv.accepted_at)}` : formatDate(inv.expires_at)}</Td>
                  {canInvite && (
                    <Td>
                      {inv.status !== 'accepted' && (
                        <DropdownMenu
                          trigger={
                            <Button size="icon" aria-label={`Actions for ${inv.email}`}>
                              <MoreHorizontal />
                            </Button>
                          }
                        >
                          <MenuItem icon={<RefreshCw />} onSelect={() => resend.mutate(inv)}>
                            Resend {inv.status !== 'pending' && '(new link)'}
                          </MenuItem>
                          {inv.status === 'pending' && (
                            <MenuItem icon={<XCircle />} danger onSelect={() => setRevoking(inv)}>
                              Revoke
                            </MenuItem>
                          )}
                        </DropdownMenu>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {inviting && <InviteDialog onClose={() => setInviting(false)} onSent={refresh} />}
      <ConfirmDialog
        open={Boolean(revoking)}
        onOpenChange={(open) => !open && setRevoking(null)}
        title="Revoke invitation?"
        description={`The link sent to ${revoking?.email} stops working immediately.`}
        confirmLabel="Revoke"
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking)}
      />
    </Page>
  )
}

function InviteDialog({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const { data: roles = [] } = useRoles()
  const { data: teams = [] } = useTeams()
  const { data: projects = [] } = useProjectOptions()
  const [emails, setEmails] = useState('')
  const [roleId, setRoleId] = useState('')
  const [teamIds, setTeamIds] = useState<number[]>([])
  const [projectIds, setProjectIds] = useState<number[]>([])
  const [message, setMessage] = useState('')
  const [expires, setExpires] = useState('7')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const list = emails
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean)
  const effectiveRole = roleId || String(roles.find((r) => r.slug === 'developer')?.id ?? roles[0]?.id ?? '')
  const role = roles.find((r) => String(r.id) === effectiveRole)

  const send = useMutation({
    mutationFn: () =>
      api.post('/invitations', { emails: list, role_id: Number(effectiveRole), team_ids: teamIds, project_ids: projectIds, message: message || null, expires_in_days: Number(expires) }),
    onSuccess: () => {
      onSent()
      toast.success(`${list.length} invitation${list.length === 1 ? '' : 's'} sent`)
      onClose()
    },
    onError: (error) => {
      if (error instanceof ApiError && error.isValidation) setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k.startsWith('emails.') ? 'emails' : k, v[0]])))
      else toast.error(errorMessage(error))
    },
  })

  const toggle = (list: number[], set: (v: number[]) => void, id: number) => set(list.includes(id) ? list.filter((v) => v !== id) : [...list, id])

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Invite people"
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={list.length === 0 || !effectiveRole} loading={send.isPending} onClick={() => send.mutate()}>
            <Send /> Send {list.length > 1 ? `${list.length} invitations` : 'invitation'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Email addresses" hint="Separate several addresses with commas or new lines (up to 20)." error={errors.emails}>
          {(id) => <Textarea id={id} value={emails} onChange={(e) => setEmails(e.target.value)} rows={3} autoFocus placeholder="jane@company.com, dev@company.com" />}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Role" error={errors.role_id}>
            {(id) => (
              <Select id={id} value={effectiveRole} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.is_external ? ' (external)' : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Link expires after">
            {(id) => (
              <Select id={id} value={expires} onChange={(e) => setExpires(e.target.value)}>
                {['1', '3', '7', '14', '30'].map((d) => (
                  <option key={d} value={d}>
                    {d} day{d === '1' ? '' : 's'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {role?.is_external && <InlineAlert tone="info">External users (clients) only see projects they're added to, and only items explicitly shared with them.</InlineAlert>}
        {teams.length > 0 && (
          <Field label="Add to teams" optional>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {teams.map((t) => (
                <label key={t.id} className="flex items-center gap-1.5 text-sm">
                  <Checkbox checked={teamIds.includes(t.id)} onCheckedChange={() => toggle(teamIds, setTeamIds, t.id)} />
                  {t.name}
                </label>
              ))}
            </div>
          </Field>
        )}
        {projects.length > 0 && (
          <Field label="Add to projects" optional>
            <div className="grid max-h-36 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {projects.map((p) => (
                <label key={p.id} className="flex items-center gap-1.5 text-sm">
                  <Checkbox checked={projectIds.includes(p.id)} onCheckedChange={() => toggle(projectIds, setProjectIds, p.id)} />
                  <span className="mono-id text-xs text-slate-500">{p.code}</span>
                  <span className="truncate">{p.name}</span>
                </label>
              ))}
            </div>
          </Field>
        )}
        <Field label="Personal message" optional error={errors.message}>
          {(id) => <Textarea id={id} value={message} onChange={(e) => setMessage(e.target.value)} rows={2} placeholder="Welcome aboard! You'll be working on…" />}
        </Field>
      </div>
    </Dialog>
  )
}
