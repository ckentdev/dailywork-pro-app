import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, KeyRound, MoreHorizontal, Pencil, RotateCcw, Shield, UserMinus, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, InlineAlert, SkeletonRows } from '@/components/ui/feedback'
import { Checkbox, Field, Input, SearchInput, Select } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { useMemberOptions, useRoles, useTeams } from '@/hooks/useData'
import { useDebounce } from '@/hooks/useDebounce'
import { api, ApiError, errorMessage } from '@/lib/api'
import type { Member, MemberStatus, Resource, Tone } from '@/lib/types'
import { humanize, timeAgo } from '@/lib/utils'

const statusTone: Record<MemberStatus, Tone> = { active: 'success', invited: 'info', pending: 'warning', suspended: 'warning', deactivated: 'danger' }

type Action = { kind: 'edit' | 'suspend' | 'deactivate' | 'revoke' | 'reactivate'; member: Member } | null

export function UsersPage() {
  const { can } = useAuth()
  const session = useSession()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(() => params.get('search') ?? '')
  const debounced = useDebounce(search)
  const status = params.get('status') ?? ''
  const roleId = params.get('role_id') ?? ''
  const teamId = params.get('team_id') ?? ''
  const [adding, setAdding] = useState(false)
  const [action, setAction] = useState<Action>(null)
  const { data: roles = [] } = useRoles()
  const { data: teams = [] } = useTeams(can('teams.view'))
  const canEdit = can('users.edit')

  const { data: members, isLoading, error, refetch } = useQuery({
    queryKey: ['members', 'admin', debounced, status, roleId, teamId],
    queryFn: () => api.get<Resource<Member[]>>('/members', { search: debounced, status, role_id: roleId, team_id: teamId }).then((r) => r.data),
  })

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['members'] })
    void queryClient.invalidateQueries({ queryKey: ['admin'] })
    void queryClient.invalidateQueries({ queryKey: ['member'] })
  }

  const memberAction = useMutation({
    mutationFn: ({ member, path, body }: { member: Member; path: string; body?: Record<string, unknown> }) => api.post(`/members/${member.id}/${path}`, body),
    onSuccess: (_, { path }) => {
      refresh()
      setAction(null)
      toast.success({ suspend: 'User suspended', reactivate: 'User reactivated', deactivate: 'User deactivated', 'revoke-sessions': 'Sessions revoked' }[path] ?? 'Done')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const changeRole = useMutation({
    mutationFn: ({ member, role_id }: { member: Member; role_id: number }) => api.patch(`/members/${member.id}/role`, { role_id }),
    onSuccess: () => {
      refresh()
      toast.success('Role changed')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Administration', to: '/admin' }, { label: 'Users' }]}
        title="Users"
        meta={members ? `${members.length} member${members.length === 1 ? '' : 's'}` : undefined}
        actions={
          <>
            {can('users.invite') && (
              <Button size="sm" asChild>
                <Link to="/admin/invitations?new=1">Invite by email</Link>
              </Button>
            )}
            {can('users.create') && (
              <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
                <UserPlus /> Add user
              </Button>
            )}
          </>
        }
      />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, email, username…" className="w-64" />
        <Select value={status} onChange={(e) => set('status', e.target.value)} className="w-36" aria-label="Status">
          <option value="">All statuses</option>
          {(['active', 'invited', 'pending', 'suspended', 'deactivated'] as const).map((s) => (
            <option key={s} value={s}>
              {humanize(s)}
            </option>
          ))}
        </Select>
        <Select value={roleId} onChange={(e) => set('role_id', e.target.value)} className="w-40" aria-label="Role">
          <option value="">All roles</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
        {teams.length > 0 && (
          <Select value={teamId} onChange={(e) => set('team_id', e.target.value)} className="w-40" aria-label="Team">
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !members ? (
          <SkeletonRows rows={8} />
        ) : members.length === 0 ? (
          <EmptyState icon={Users} title="No users match" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>User</Th>
                <Th className="w-44">Role</Th>
                <Th className="w-28">Status</Th>
                <Th className="hidden lg:table-cell">Teams</Th>
                <Th className="hidden w-24 text-right md:table-cell">Projects</Th>
                <Th className="hidden w-32 md:table-cell">Last active</Th>
                {canEdit && <Th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const isSelf = member.user_id === session.user.id
                return (
                  <Tr key={member.id}>
                    <Td>
                      <Link to={`/people/${member.user_id}`} className="flex items-center gap-2.5 hover:underline">
                        <Avatar name={member.name} initials={member.initials} src={member.avatar_url} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {member.name}
                            {isSelf && <span className="ml-1 text-xs font-normal text-slate-500">(you)</span>}
                          </p>
                          <p className="truncate text-xs text-slate-500">{member.email}</p>
                        </div>
                      </Link>
                    </Td>
                    <Td>
                      {canEdit && !isSelf && member.status !== 'deactivated' ? (
                        <Select value={member.role?.id ?? ''} onChange={(e) => changeRole.mutate({ member, role_id: Number(e.target.value) })} className="h-7 text-xs" aria-label={`Role for ${member.name}`}>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                              {r.is_external ? ' (external)' : ''}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          {member.role?.name}
                          {member.role?.is_external && <Badge tone="info">External</Badge>}
                        </span>
                      )}
                    </Td>
                    <Td>
                      <Badge tone={statusTone[member.status]} dot>
                        {humanize(member.status)}
                      </Badge>
                    </Td>
                    <Td className="hidden max-w-60 truncate text-slate-600 lg:table-cell dark:text-slate-400">{member.teams?.map((t) => t.name).join(', ') || '—'}</Td>
                    <Td className="hidden text-right tabular-nums md:table-cell">{member.projects_count ?? member.projects?.length ?? 0}</Td>
                    <Td className="hidden text-xs text-slate-500 md:table-cell">{member.last_active_at ? timeAgo(member.last_active_at) : 'Never'}</Td>
                    {canEdit && (
                      <Td>
                        <DropdownMenu
                          trigger={
                            <Button size="icon" aria-label={`Actions for ${member.name}`}>
                              <MoreHorizontal />
                            </Button>
                          }
                        >
                          <MenuLabel>{member.name}</MenuLabel>
                          <MenuItem icon={<Pencil />} onSelect={() => setAction({ kind: 'edit', member })}>
                            Edit details & teams
                          </MenuItem>
                          {!isSelf && (
                            <>
                              <MenuItem icon={<KeyRound />} onSelect={() => setAction({ kind: 'revoke', member })}>
                                Sign out everywhere
                              </MenuItem>
                              <MenuSeparator />
                              {member.status === 'active' && (
                                <MenuItem icon={<Ban />} onSelect={() => setAction({ kind: 'suspend', member })}>
                                  Suspend
                                </MenuItem>
                              )}
                              {(member.status === 'suspended' || member.status === 'deactivated') && (
                                <MenuItem icon={<RotateCcw />} onSelect={() => setAction({ kind: 'reactivate', member })}>
                                  Reactivate
                                </MenuItem>
                              )}
                              {member.status !== 'deactivated' && can('users.delete') && (
                                <MenuItem icon={<UserMinus />} danger onSelect={() => setAction({ kind: 'deactivate', member })}>
                                  Deactivate…
                                </MenuItem>
                              )}
                            </>
                          )}
                        </DropdownMenu>
                      </Td>
                    )}
                  </Tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {adding && <AddUserDialog onClose={() => setAdding(false)} onSaved={refresh} />}
      {action?.kind === 'edit' && <EditMemberDialog member={action.member} onClose={() => setAction(null)} onSaved={refresh} />}
      {action?.kind === 'deactivate' && (
        <DeactivateDialog member={action.member} loading={memberAction.isPending} onClose={() => setAction(null)} onConfirm={(reassignTo) => memberAction.mutate({ member: action.member, path: 'deactivate', body: { reassign_to: reassignTo } })} />
      )}
      <ConfirmDialog
        open={action?.kind === 'suspend' || action?.kind === 'reactivate' || action?.kind === 'revoke'}
        onOpenChange={(open) => !open && setAction(null)}
        title={action?.kind === 'suspend' ? `Suspend ${action.member.name}?` : action?.kind === 'reactivate' ? `Reactivate ${action.member.name}?` : `Sign ${action?.member.name} out everywhere?`}
        description={
          action?.kind === 'suspend'
            ? 'They are signed out and cannot sign in to this organization until reactivated. Their work stays assigned.'
            : action?.kind === 'reactivate'
              ? 'They can sign in again with their previous role.'
              : 'All of their active sessions end immediately.'
        }
        confirmLabel={action?.kind === 'suspend' ? 'Suspend' : action?.kind === 'reactivate' ? 'Reactivate' : 'Sign out'}
        tone={action?.kind === 'reactivate' ? 'primary' : 'danger'}
        loading={memberAction.isPending}
        onConfirm={() => action && memberAction.mutate({ member: action.member, path: action.kind === 'revoke' ? 'revoke-sessions' : action.kind })}
      />
    </Page>
  )
}

function DeactivateDialog({ member, loading, onClose, onConfirm }: { member: Member; loading: boolean; onClose: () => void; onConfirm: (reassignTo: number | null) => void }) {
  const { data: members = [] } = useMemberOptions()
  const [reassignTo, setReassignTo] = useState('')
  const [typed, setTyped] = useState('')
  const candidates = members.filter((m) => m.id !== member.id && !m.role?.is_external)

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Deactivate ${member.name}?`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={typed !== member.email} loading={loading} onClick={() => onConfirm(reassignTo ? Number(reassignTo) : null)}>
            Deactivate
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <InlineAlert>
          Deactivation removes access to this organization. Their tasks, comments, time entries and activity stay in project history; nothing is deleted.
        </InlineAlert>
        <Field label="Reassign their open tasks to" optional hint="Leave empty to keep tasks assigned to them (shown as deactivated).">
          {(id) => (
            <Select id={id} value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
              <option value="">Don't reassign</option>
              {candidates.map((m) => (
                <option key={m.id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={`Type ${member.email} to confirm`}>{(id) => <Input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}</Field>
      </div>
    </Dialog>
  )
}

function useFieldErrors() {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const handle = (error: unknown) => {
    if (error instanceof ApiError && error.isValidation) setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])))
    else toast.error(errorMessage(error))
  }
  return { errors, handle }
}

function AddUserDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { data: roles = [] } = useRoles()
  const { data: teams = [] } = useTeams()
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', position: '', department: '', role_id: '', send_invitation: true })
  const [teamIds, setTeamIds] = useState<number[]>([])
  const { errors, handle } = useFieldErrors()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const roleId = form.role_id || String(roles.find((r) => r.slug === 'developer')?.id ?? '')

  const save = useMutation({
    mutationFn: () => api.post('/members', { ...form, role_id: Number(roleId), team_ids: teamIds, position: form.position || null, department: form.department || null }),
    onSuccess: () => {
      onSaved()
      toast.success(form.send_invitation ? `Account created and setup email sent to ${form.email}` : 'User created')
      onClose()
    },
    onError: handle,
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add user"
      description="Create the account directly. They set their own password from the setup email; passwords are never shown to admins."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} disabled={!form.first_name || !form.last_name || !form.email || !roleId} onClick={() => save.mutate()}>
            Create user
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" error={errors.first_name}>
          {(id) => <Input id={id} value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} autoFocus />}
        </Field>
        <Field label="Last name" error={errors.last_name}>
          {(id) => <Input id={id} value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />}
        </Field>
        <Field label="Email" className="sm:col-span-2" error={errors.email}>
          {(id) => <Input id={id} type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />}
        </Field>
        <Field label="Position" optional error={errors.position}>
          {(id) => <Input id={id} value={form.position} onChange={(e) => set({ position: e.target.value })} placeholder="Backend developer" />}
        </Field>
        <Field label="Department" optional error={errors.department}>
          {(id) => <Input id={id} value={form.department} onChange={(e) => set({ department: e.target.value })} />}
        </Field>
        <Field label="Role" className="sm:col-span-2" error={errors.role_id}>
          {(id) => (
            <Select id={id} value={roleId} onChange={(e) => set({ role_id: e.target.value })}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.is_external ? ' (external)' : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {teams.length > 0 && (
          <Field label="Teams" optional className="sm:col-span-2">
            <TeamPicker teams={teams} value={teamIds} onChange={setTeamIds} />
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <Checkbox checked={form.send_invitation} onCheckedChange={(send_invitation) => set({ send_invitation })} />
          Email them a link to set their password
        </label>
      </div>
    </Dialog>
  )
}

function TeamPicker({ teams, value, onChange }: { teams: { id: number; name: string }[]; value: number[]; onChange: (value: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {teams.map((team) => (
        <label key={team.id} className="flex items-center gap-1.5 text-sm">
          <Checkbox checked={value.includes(team.id)} onCheckedChange={(checked) => onChange(checked ? [...value, team.id] : value.filter((v) => v !== team.id))} />
          {team.name}
        </label>
      ))}
    </div>
  )
}

function EditMemberDialog({ member, onClose, onSaved }: { member: Member; onClose: () => void; onSaved: () => void }) {
  const { data: teams = [] } = useTeams()
  const [form, setForm] = useState({
    first_name: member.first_name ?? '',
    last_name: member.last_name ?? '',
    phone: member.phone ?? '',
    position: member.position ?? '',
    department: member.department ?? '',
  })
  const [teamIds, setTeamIds] = useState<number[]>(member.teams?.map((t) => t.id) ?? [])
  const { errors, handle } = useFieldErrors()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const save = useMutation({
    mutationFn: async () => {
      await api.patch(`/members/${member.id}`, { ...form, phone: form.phone || null, position: form.position || null, department: form.department || null })
      await api.put(`/members/${member.id}/teams`, { team_ids: teamIds })
    },
    onSuccess: () => {
      onSaved()
      toast.success('Saved')
      onClose()
    },
    onError: handle,
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Edit ${member.name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" error={errors.first_name}>
          {(id) => <Input id={id} value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} />}
        </Field>
        <Field label="Last name" error={errors.last_name}>
          {(id) => <Input id={id} value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />}
        </Field>
        <Field label="Position" optional error={errors.position}>
          {(id) => <Input id={id} value={form.position} onChange={(e) => set({ position: e.target.value })} />}
        </Field>
        <Field label="Department" optional error={errors.department}>
          {(id) => <Input id={id} value={form.department} onChange={(e) => set({ department: e.target.value })} />}
        </Field>
        <Field label="Phone" optional error={errors.phone}>
          {(id) => <Input id={id} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />}
        </Field>
        <Field label="Email">
          {(id) => <Input id={id} value={member.email} disabled />}
        </Field>
        {teams.length > 0 && (
          <Field label="Teams" className="sm:col-span-2">
            <TeamPicker teams={teams} value={teamIds} onChange={setTeamIds} />
          </Field>
        )}
        <p className="flex items-center gap-1.5 text-xs text-slate-500 sm:col-span-2">
          <Shield className="size-3" /> Role changes take effect immediately and are recorded in the audit log.
        </p>
      </div>
    </Dialog>
  )
}
