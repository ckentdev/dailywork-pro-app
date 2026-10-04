import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, Pencil, Plus, Trash2, UsersRound, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { ActorName, AvatarStack } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'
import { useAiAgents, useMemberOptions, useTeams } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import type { Resource, Team } from '@/lib/types'

export function TeamsPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canManage = can('teams.manage')
  const { data: teams, isLoading, error, refetch } = useTeams()
  const [editing, setEditing] = useState<{ team: Team | null } | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<Team | null>(null)
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['teams'] })
    void queryClient.invalidateQueries({ queryKey: ['team'] })
  }

  const remove = useMutation({
    mutationFn: (team: Team) => api.delete(`/teams/${team.id}`),
    onSuccess: () => {
      refresh()
      setDeleting(null)
      setSelected(null)
      toast.success('Team deleted')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const activeId = selected ?? teams?.[0]?.id ?? null

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Administration', to: '/admin' }, { label: 'Teams' }]}
        title="Teams"
        meta="Group people by discipline. Teams can be given access to whole projects."
        actions={
          canManage && (
            <Button variant="primary" size="sm" onClick={() => setEditing({ team: null })}>
              <Plus /> New team
            </Button>
          )
        }
      />
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading || !teams ? (
        <Card>
          <SkeletonRows rows={5} />
        </Card>
      ) : teams.length === 0 ? (
        <Card>
          <EmptyState icon={UsersRound} title="No teams yet" hint="For example: Backend, Frontend, QA, DevOps." />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="self-start">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {teams.map((team) => (
                <li key={team.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(team.id)}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60 ${team.id === activeId ? 'bg-slate-50 dark:bg-slate-900' : ''}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-medium">
                        {team.name}
                        {team.status === 'archived' && <Badge>Archived</Badge>}
                      </p>
                      <p className="text-xs text-slate-500">
                        {team.members_count ?? 0} members · {team.projects_count ?? 0} projects
                      </p>
                    </div>
                    {team.members && <AvatarStack actors={team.members.map((m) => m.member)} max={3} size="xs" />}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <div className="lg:col-span-2">
            {activeId && (
              <TeamDetail
                key={activeId}
                teamId={activeId}
                canManage={canManage}
                onEdit={(team) => setEditing({ team })}
                onDelete={setDeleting}
                onChanged={refresh}
              />
            )}
          </div>
        </div>
      )}

      {editing && <TeamDialog team={editing.team} onClose={() => setEditing(null)} onSaved={(team) => {
            refresh()
            setSelected(team.id)
          }} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Members keep their accounts and direct project access; only the team grouping and team-based project access are removed."
        confirmLabel="Delete team"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </Page>
  )
}

function TeamDetail({ teamId, canManage, onEdit, onDelete, onChanged }: { teamId: number; canManage: boolean; onEdit: (team: Team) => void; onDelete: (team: Team) => void; onChanged: () => void }) {
  const { data: members = [] } = useMemberOptions()
  const { data: agents = [] } = useAiAgents()
  const [adding, setAdding] = useState('')
  const { data: team, isLoading } = useQuery({
    queryKey: ['team', teamId],
    queryFn: () => api.get<Resource<Team>>(`/teams/${teamId}`).then((r) => r.data),
  })

  const addMember = useMutation({
    mutationFn: (value: string) => {
      const [member_type, member_id] = value.split(':')
      return api.post(`/teams/${teamId}/members`, { member_type, member_id: Number(member_id), team_role: 'member' })
    },
    onSuccess: () => {
      onChanged()
      setAdding('')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const removeMember = useMutation({
    mutationFn: (teamMemberId: number) => api.delete(`/teams/${teamId}/members/${teamMemberId}`),
    onSuccess: onChanged,
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading || !team) {
    return (
      <Card>
        <SkeletonRows rows={5} />
      </Card>
    )
  }

  const taken = new Set(team.members?.map((m) => `${m.member.type}:${m.member.id}`))
  const options = [
    ...members.filter((m) => !m.role?.is_external && !taken.has(`user:${m.user_id}`)).map((m) => ({ value: `user:${m.user_id}`, label: m.name })),
    ...agents.filter((a) => !taken.has(`ai_agent:${a.id}`)).map((a) => ({ value: `ai_agent:${a.id}`, label: `${a.name} (AI)` })),
  ]

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={team.name}
          meta={team.leader ? `Led by ${team.leader.name}` : undefined}
          actions={
            canManage && (
              <DropdownMenu
                trigger={
                  <Button size="icon" aria-label="Team actions">
                    <MoreHorizontal />
                  </Button>
                }
              >
                <MenuItem icon={<Pencil />} onSelect={() => onEdit(team)}>
                  Edit team
                </MenuItem>
                <MenuSeparator />
                <MenuItem icon={<Trash2 />} danger onSelect={() => onDelete(team)}>
                  Delete team
                </MenuItem>
              </DropdownMenu>
            )
          }
        />
        {team.description && <p className="border-b border-slate-100 px-3 py-2 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">{team.description}</p>}
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {team.members?.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2">
              <span className="flex-1">
                {m.member.type === 'user' ? (
                  <Link to={`/people/${m.member.id}`} className="hover:underline">
                    <ActorName actor={m.member} size="sm" />
                  </Link>
                ) : (
                  <ActorName actor={m.member} size="sm" />
                )}
              </span>
              {m.team_role === 'lead' && <Badge>Lead</Badge>}
              {canManage && (
                <Button size="icon" variant="ghost" onClick={() => removeMember.mutate(m.id)} aria-label={`Remove ${m.member.name}`}>
                  <X />
                </Button>
              )}
            </li>
          ))}
          {!team.members?.length && <li className="px-3 py-4 text-sm text-slate-400">No members yet.</li>}
        </ul>
        {canManage && options.length > 0 && (
          <div className="flex gap-2 border-t border-slate-200 px-3 py-2 dark:border-slate-800">
            <Select value={adding} onChange={(e) => setAdding(e.target.value)} className="flex-1" aria-label="Add member">
              <option value="">Add a member…</option>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Button size="md" disabled={!adding} loading={addMember.isPending} onClick={() => addMember.mutate(adding)}>
              Add
            </Button>
          </div>
        )}
      </Card>
      <Card>
        <CardHeader title="Project access" meta={team.projects?.length} />
        {team.projects?.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {team.projects.map((p) => (
              <li key={p.id}>
                <Link to={`/projects/${p.id}`} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-900/60">
                  <span className="mono-id w-12 text-xs text-slate-500">{p.code}</span>
                  {p.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-4 text-sm text-slate-400">This team has no project access. Edit the team to grant access to projects.</p>
        )}
      </Card>
    </div>
  )
}

function TeamDialog({ team, onClose, onSaved }: { team: Team | null; onClose: () => void; onSaved: (team: Team) => void }) {
  const { data: members = [] } = useMemberOptions()
  const [name, setName] = useState(team?.name ?? '')
  const [description, setDescription] = useState(team?.description ?? '')
  const [leaderId, setLeaderId] = useState(team?.leader?.type === 'user' ? String(team.leader.id) : '')
  const [status, setStatus] = useState(team?.status ?? 'active')
  const [projectIds, setProjectIds] = useState<number[]>(team?.projects?.map((p) => p.id) ?? [])
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', 'all-for-teams'],
    queryFn: () => api.get<Resource<{ id: number; code: string; name: string }[]>>('/projects').then((r) => r.data),
  })

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), description: description.trim() || null, leader_id: leaderId ? Number(leaderId) : null, status, project_ids: projectIds }
      return (team ? api.patch<Resource<Team>>(`/teams/${team.id}`, body) : api.post<Resource<Team>>('/teams', body)).then((r) => r.data)
    },
    onSuccess: (saved) => {
      toast.success(team ? 'Team updated' : 'Team created')
      onSaved(saved)
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={team ? `Edit ${team.name}` : 'New team'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Backend" />}</Field>
          <Field label="Team lead" optional>
            {(id) => (
              <Select id={id} value={leaderId} onChange={(e) => setLeaderId(e.target.value)}>
                <option value="">No lead</option>
                {members
                  .filter((m) => !m.role?.is_external)
                  .map((m) => (
                    <option key={m.id} value={m.user_id}>
                      {m.name}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Description" optional>
          {(id) => <Textarea id={id} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />}
        </Field>
        {team && (
          <Field label="Status">
            {(id) => (
              <Select id={id} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            )}
          </Field>
        )}
        <Field label="Project access" optional hint="Every team member gets access to these projects.">
          <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded border border-slate-200 p-2 sm:grid-cols-2 dark:border-slate-800">
            {projects.map((p) => (
              <label key={p.id} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  className="accent-accent-600"
                  checked={projectIds.includes(p.id)}
                  onChange={(e) => setProjectIds(e.target.checked ? [...projectIds, p.id] : projectIds.filter((v) => v !== p.id))}
                />
                <span className="mono-id text-xs text-slate-500">{p.code}</span>
                <span className="truncate">{p.name}</span>
              </label>
            ))}
            {projects.length === 0 && <span className="text-sm text-slate-400">No projects.</span>}
          </div>
        </Field>
      </div>
    </Dialog>
  )
}
