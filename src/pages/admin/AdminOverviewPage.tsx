import { useQuery } from '@tanstack/react-query'
import { Mail, UserPlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Page, PageHeader } from '@/components/ui/page'
import { api } from '@/lib/api'
import type { Activity, Invitation, WorkloadRow } from '@/lib/types'
import { timeAgo } from '@/lib/utils'

interface MemberSummary {
  member_id: number
  user_id: number
  name: string
  initials: string
  avatar_url: string | null
  role: string
  joined_at: string | null
  last_active_at: string | null
}

interface AdminOverview {
  stats: { total_users: number; active_users: number; pending_invitations: number; teams: number; active_developers: number; active_projects: number }
  pending_invitations: Invitation[]
  recently_joined: MemberSummary[]
  users_without_project: MemberSummary[]
  overloaded: WorkloadRow[]
  inactive_users: MemberSummary[]
  recent_activity: Activity[]
}

function PeopleList({ items, empty, detail }: { items: MemberSummary[]; empty: string; detail: (m: MemberSummary) => ReactNode }) {
  if (items.length === 0) return <p className="px-3 py-5 text-center text-sm text-slate-400">{empty}</p>
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
      {items.map((m) => (
        <li key={m.member_id}>
          <Link to={`/people/${m.user_id}`} className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-900/60">
            <Avatar name={m.name} initials={m.initials} src={m.avatar_url} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">{m.name}</p>
              <p className="truncate text-xs text-slate-500">{m.role}</p>
            </div>
            <span className="text-xs text-slate-500">{detail(m)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function AdminOverviewPage() {
  const { can } = useAuth()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => api.get<AdminOverview>('/admin/overview'),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const stats = [
    { label: 'Active users', value: data.stats.active_users, hint: `${data.stats.total_users} total`, to: '/admin/users' },
    { label: 'Pending invitations', value: data.stats.pending_invitations, to: '/admin/invitations' },
    { label: 'Teams', value: data.stats.teams, to: '/admin/teams' },
    { label: 'Developers', value: data.stats.active_developers, to: '/workload' },
    { label: 'Active projects', value: data.stats.active_projects, to: '/projects?status=active' },
  ]

  return (
    <Page>
      <PageHeader
        title="Administration"
        meta="People, access and organization health"
        actions={
          can('users.invite') && (
            <Button variant="primary" size="sm" asChild>
              <Link to="/admin/invitations?new=1">
                <UserPlus /> Invite people
              </Link>
            </Button>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-800">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="bg-white p-3 hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/60">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums">{s.value}</p>
            {s.hint && <p className="text-xs text-slate-500">{s.hint}</p>}
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Pending invitations"
            meta={data.pending_invitations.length}
            actions={
              <Link to="/admin/invitations" className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                Manage
              </Link>
            }
          />
          {data.pending_invitations.length === 0 ? (
            <p className="px-3 py-5 text-center text-sm text-slate-400">No pending invitations.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {data.pending_invitations.map((inv) => (
                <li key={inv.id} className="flex items-center gap-2.5 px-3 py-2">
                  <Mail className="size-3.5 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{inv.email}</p>
                    <p className="truncate text-xs text-slate-500">
                      {inv.role?.name} · sent {timeAgo(inv.sent_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Overloaded" meta={data.overloaded.length} />
          {data.overloaded.length === 0 ? (
            <p className="px-3 py-5 text-center text-sm text-slate-400">Nobody is over capacity.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {data.overloaded.map((row) => (
                <li key={row.user.id}>
                  <Link to={`/people/${row.user.id}`} className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-900/60">
                    <Avatar name={row.user.name} initials={row.user.initials} src={row.user.avatar_url} size="sm" />
                    <span className="flex-1 truncate text-sm">{row.user.name}</span>
                    <span className="text-xs font-medium text-red-600 tabular-nums">
                      {row.remaining_hours}h / {row.capacity_hours}h
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Not on any project" meta={data.users_without_project.length} />
          <PeopleList items={data.users_without_project} empty="Everyone is assigned to a project." detail={(m) => m.joined_at && `joined ${timeAgo(m.joined_at)}`} />
        </Card>

        <Card>
          <CardHeader title="Recently joined" />
          <PeopleList items={data.recently_joined} empty="No new members." detail={(m) => timeAgo(m.joined_at)} />
        </Card>

        <Card>
          <CardHeader title="Inactive for 14+ days" meta={data.inactive_users.length} />
          <PeopleList items={data.inactive_users} empty="Everyone has been active recently." detail={(m) => (m.last_active_at ? timeAgo(m.last_active_at) : 'never')} />
        </Card>

        <Card>
          <CardHeader
            title="Recent activity"
            actions={
              can('audit.view') && (
                <Link to="/admin/audit" className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                  Audit log
                </Link>
              )
            }
          />
          <ActivityFeed items={data.recent_activity} />
        </Card>
      </div>
    </Page>
  )
}
