import { useQuery } from '@tanstack/react-query'
import { Mail, Phone, Settings2 } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { TaskRows } from '@/components/tasks/TaskList'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader, Stat } from '@/components/ui/card'
import { ErrorState, PageLoader, SkeletonRows } from '@/components/ui/feedback'
import { DefinitionList, Page, PageHeader } from '@/components/ui/page'
import { api } from '@/lib/api'
import { AVAILABILITY, WEEKDAYS } from '@/lib/constants'
import type { Activity, MemberDetail, Resource, Task } from '@/lib/types'
import { cn, formatDate, humanize, timeAgo } from '@/lib/utils'

export function PersonPage() {
  const { userId } = useParams()
  const id = Number(userId)
  const { can, session } = useAuth()
  const isSelf = session?.user.id === id

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['member', 'user', id],
    queryFn: () => api.get<MemberDetail>(`/members/user/${id}`),
  })

  const { data: tasks, isLoading: loadingTasks } = useQuery({
    queryKey: ['tasks', 'person', id],
    queryFn: () => api.get<Resource<Task[]>>('/tasks', { assignee: `user:${id}`, include_done: 0, sort: 'priority', limit: 50 }).then((r) => r.data),
  })

  const canSeeActivity = isSelf || can('audit.view') || can('users.edit')
  const { data: activity } = useQuery({
    queryKey: ['member', data?.data.id, 'activity'],
    queryFn: () => api.get<Resource<Activity[]>>(`/members/${data!.data.id}/activity`).then((r) => r.data.slice(0, 20)),
    enabled: Boolean(data) && canSeeActivity,
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const member = data.data
  const workload = data.workload
  const availability = AVAILABILITY.find((a) => a.value === member.availability)
  const skills = [...(data.skills?.languages ?? []), ...(data.skills?.frameworks ?? []), ...(data.skills?.tools ?? [])]

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Workload', to: '/workload' }, { label: member.name }]}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={member.name} initials={member.initials} src={member.avatar_url} availability={member.availability} size="lg" />
            <span>
              <span className="block">{member.name}</span>
              <span className="block text-sm font-normal text-slate-500">{[member.position, member.department].filter(Boolean).join(' · ') || member.role?.name}</span>
            </span>
          </span>
        }
        actions={
          <>
            {member.status !== 'active' && <Badge tone={member.status === 'deactivated' ? 'danger' : 'warning'}>{humanize(member.status)}</Badge>}
            {isSelf ? (
              <Button size="sm" asChild>
                <Link to="/settings/profile">Edit profile</Link>
              </Button>
            ) : (
              can('users.edit') && (
                <Button size="sm" asChild>
                  <Link to={`/admin/users?search=${encodeURIComponent(member.email)}`}>
                    <Settings2 /> Manage
                  </Link>
                </Button>
              )
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {workload && (
            <Card className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-5">
              <Stat label="Open tasks" value={workload.assigned} />
              <Stat label="In progress" value={workload.in_progress} />
              <Stat label="Overdue" value={<span className={workload.overdue ? 'text-red-600' : ''}>{workload.overdue}</span>} />
              <Stat label="Remaining" value={`${workload.remaining_hours}h`} hint={`of ${workload.capacity_hours}h/week`} />
              <Stat label="Logged this week" value={`${workload.logged_hours_week}h`} hint={workload.is_overloaded ? <span className="text-red-600">Overloaded</span> : undefined} />
            </Card>
          )}

          <Card>
            <CardHeader
              title="Assigned work"
              meta={tasks?.length}
              actions={
                <Link to={`/tasks?assignee=user:${id}`} className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                  Open in Tasks
                </Link>
              }
            />
            {loadingTasks ? <SkeletonRows rows={4} /> : <TaskRows tasks={tasks ?? []} empty="No open tasks." />}
          </Card>

          {canSeeActivity && (
            <Card>
              <CardHeader title="Recent activity" />
              <ActivityFeed items={activity ?? []} />
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Contact" />
            <CardBody>
              <DefinitionList
                items={[
                  { label: 'Email', value: <a href={`mailto:${member.email}`} className="inline-flex items-center gap-1 hover:underline"><Mail className="size-3" />{member.email}</a> },
                  { label: 'Phone', value: member.phone ? <span className="inline-flex items-center gap-1"><Phone className="size-3" />{member.phone}</span> : '—' },
                  { label: 'Role', value: member.role?.name ?? '—' },
                  { label: 'Status', value: availability ? <span className="inline-flex items-center gap-1.5"><span className={cn('size-2 rounded-full', availability.dot)} />{availability.label}</span> : '—' },
                  { label: 'Joined', value: formatDate(member.joined_at, { month: 'short', day: 'numeric', year: 'numeric' }) },
                  { label: 'Last active', value: member.last_active_at ? timeAgo(member.last_active_at) : '—' },
                ]}
              />
            </CardBody>
          </Card>

          {member.teams && member.teams.length > 0 && (
            <Card>
              <CardHeader title="Teams" />
              <CardBody className="flex flex-wrap gap-1">
                {member.teams.map((t) => (
                  <Badge key={t.id}>
                    {t.name}
                    {t.team_role ? ` · ${t.team_role}` : ''}
                  </Badge>
                ))}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Projects" meta={member.projects?.length} />
            {member.projects?.length ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {member.projects.map((p) => (
                  <li key={p.id}>
                    <Link to={`/projects/${p.id}`} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-900/60">
                      <span className="mono-id w-12 text-xs text-slate-500">{p.code}</span>
                      <span className="flex-1 truncate">{p.name}</span>
                      <span className="text-xs text-slate-500">{p.project_role}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-3 py-4 text-sm text-slate-400">Not on any projects.</p>
            )}
          </Card>

          {skills.length > 0 && (
            <Card>
              <CardHeader title="Skills" />
              <CardBody className="flex flex-wrap gap-1">
                {skills.map((s) => (
                  <Badge key={s}>{s}</Badge>
                ))}
              </CardBody>
            </Card>
          )}

          {data.working_hours && (
            <Card>
              <CardHeader title="Working hours" />
              <ul className="px-3 py-2 text-sm">
                {WEEKDAYS.map((day) => {
                  const hours = data.working_hours?.[day]
                  return (
                    <li key={day} className="flex justify-between py-0.5">
                      <span className="text-slate-500 capitalize">{day}</span>
                      <span className="tabular-nums">{hours?.enabled ? `${hours.start} – ${hours.end}` : <span className="text-slate-400">Off</span>}</span>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </Page>
  )
}
