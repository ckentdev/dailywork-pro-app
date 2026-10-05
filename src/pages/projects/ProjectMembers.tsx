import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { ActorName } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { Segmented, Tooltip } from '@/components/ui/menu'
import { Table, Td, Th, Tr } from '@/components/ui/page'
import { useAiAgents, useMemberOptions, useProjectMembers, useProjectRoles } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import { ACCESS_LEVELS } from '@/lib/constants'
import type { AccessLevel, ProjectMember } from '@/lib/types'
import { cn, formatDate } from '@/lib/utils'
import { useProject } from './ProjectLayout'

export function ProjectMembers() {
  const { project } = useProject()
  const { session } = useAuth()
  const queryClient = useQueryClient()
  const canManage = Boolean(project.abilities['projects.manage_members'])
  const internal = !session?.is_external
  const { data: members, isLoading, error, refetch } = useProjectMembers(project.id)
  const { data: roles = [] } = useProjectRoles()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<ProjectMember | null>(null)

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['project-members', project.id] })
    void queryClient.invalidateQueries({ queryKey: ['project', project.id] })
  }

  const update = useMutation({
    mutationFn: ({ member, patch }: { member: ProjectMember; patch: Record<string, unknown> }) => api.patch(`/projects/${project.id}/members/${member.id}`, patch),
    onSuccess: () => {
      refresh()
      toast.success('Access updated')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (member: ProjectMember) => api.delete(`/projects/${project.id}/members/${member.id}`),
    onSuccess: () => {
      refresh()
      setRemoving(null)
      toast.success('Removed from project')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">The project role and access level decide what each member can do here, on top of their organization role.</p>
        {canManage && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <UserPlus /> Add member
          </Button>
        )}
      </div>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !members ? (
          <SkeletonRows rows={5} />
        ) : members.length === 0 ? (
          <EmptyState title="No members yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Member</Th>
                <Th className="w-44">Project role</Th>
                <Th className="w-44">Access</Th>
                {internal && <Th className="hidden w-48 lg:table-cell">Workload</Th>}
                <Th className="hidden w-28 md:table-cell">Added</Th>
                {canManage && <Th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <Tr key={member.id}>
                  <Td>
                    <div className="flex items-center gap-2">
                      {member.member?.type === 'user' && internal ? (
                        <Link to={`/people/${member.member.id}`} className="hover:underline">
                          <ActorName actor={member.member} size="sm" />
                        </Link>
                      ) : (
                        <ActorName actor={member.member} size="sm" fallback="Removed user" />
                      )}
                      {member.organization_role && (
                        <span className="hidden text-xs text-slate-500 sm:inline">
                          {member.organization_role.name}
                          {member.organization_role.status !== 'active' && ` · ${member.organization_role.status}`}
                        </span>
                      )}
                    </div>
                  </Td>
                  <Td>
                    {canManage ? (
                      <Select value={member.project_role?.id ?? ''} onChange={(e) => update.mutate({ member, patch: { project_role_id: Number(e.target.value) } })} className="h-7 text-xs" aria-label="Project role">
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      (member.project_role?.name ?? '—')
                    )}
                  </Td>
                  <Td>
                    {canManage ? (
                      <Select value={member.access_level} onChange={(e) => update.mutate({ member, patch: { access_level: e.target.value } })} className="h-7 text-xs" aria-label="Access level">
                        {ACCESS_LEVELS.map((a) => (
                          <option key={a.value} value={a.value}>
                            {a.label}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Badge>{ACCESS_LEVELS.find((a) => a.value === member.access_level)?.label ?? member.access_level}</Badge>
                    )}
                  </Td>
                  {internal && (
                    <Td className="hidden text-xs lg:table-cell">
                      {member.workload ? (
                        <Tooltip content={`${member.workload.assigned} assigned · ${member.workload.overdue} overdue · ${member.workload.remaining_hours}h remaining of ${member.workload.capacity_hours}h/week`}>
                          <span className={cn('tabular-nums', member.workload.is_overloaded ? 'font-medium text-red-600' : 'text-slate-600 dark:text-slate-400')}>
                            {member.workload.assigned} open · {member.workload.remaining_hours}h left{member.workload.is_overloaded && ' · overloaded'}
                          </span>
                        </Tooltip>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </Td>
                  )}
                  <Td className="hidden text-xs text-slate-500 md:table-cell">{formatDate(member.created_at)}</Td>
                  {canManage && (
                    <Td>
                      <Button size="icon" variant="ghost" onClick={() => setRemoving(member)} aria-label={`Remove ${member.member?.name ?? 'member'}`}>
                        <Trash2 />
                      </Button>
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {adding && <AddMemberDialog projectId={project.id} existing={members ?? []} onClose={() => setAdding(false)} onAdded={refresh} />}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.member?.name ?? 'member'}?`}
        description="They lose access to this project. Their tasks, comments and time entries stay in the project history."
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </>
  )
}

function AddMemberDialog({ projectId, existing, onClose, onAdded }: { projectId: number; existing: ProjectMember[]; onClose: () => void; onAdded: () => void }) {
  const { data: members = [] } = useMemberOptions()
  const { data: agents = [] } = useAiAgents()
  const { data: roles = [] } = useProjectRoles()
  const [type, setType] = useState<'user' | 'ai_agent'>('user')
  const [memberId, setMemberId] = useState('')
  const [roleId, setRoleId] = useState('')
  const [access, setAccess] = useState<AccessLevel>('development')

  const taken = new Set(existing.map((m) => (m.member ? `${m.member.type}:${m.member.id}` : '')))
  const people = members.filter((m) => !taken.has(`user:${m.user_id}`))
  const availableAgents = agents.filter((a) => !taken.has(`ai_agent:${a.id}`))
  const effectiveRole = roleId || String(roles.find((r) => r.slug === (type === 'ai_agent' ? 'ai-assistant' : 'developer'))?.id ?? roles[0]?.id ?? '')

  const add = useMutation({
    mutationFn: () => api.post(`/projects/${projectId}/members`, { member_type: type, member_id: Number(memberId), project_role_id: Number(effectiveRole), access_level: access }),
    onSuccess: () => {
      onAdded()
      toast.success('Member added')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add project member"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!memberId || !effectiveRole} loading={add.isPending} onClick={() => add.mutate()}>
            <Plus /> Add
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Segmented
          value={type}
          onChange={(value) => {
            setType(value)
            setMemberId('')
            setRoleId('')
          }}
          options={[
            { value: 'user', label: 'Person' },
            { value: 'ai_agent', label: 'AI employee' },
          ]}
        />
        <Field label={type === 'user' ? 'Person' : 'AI agent'} hint={type === 'user' ? 'External users (clients) only see items shared with them.' : 'AI agents are a separate identity and never count as people.'}>
          {(id) => (
            <Select id={id} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Select…</option>
              {type === 'user'
                ? people.map((m) => (
                    <option key={m.id} value={m.user_id}>
                      {m.name} {m.role ? `· ${m.role.name}` : ''}
                    </option>
                  ))
                : availableAgents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.persona ? ` · ${a.persona}` : ''}
                    </option>
                  ))}
            </Select>
          )}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Project role">
            {(id) => (
              <Select id={id} value={effectiveRole} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Access level" hint={ACCESS_LEVELS.find((a) => a.value === access)?.hint}>
            {(id) => (
              <Select id={id} value={access} onChange={(e) => setAccess(e.target.value as AccessLevel)}>
                {ACCESS_LEVELS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </div>
    </Dialog>
  )
}
