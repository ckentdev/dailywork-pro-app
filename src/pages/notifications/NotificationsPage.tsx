import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AtSign, Bell, CheckCheck, MessageSquare, UserPlus, ArrowRightLeft, Clock } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Pagination, useClientPage } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { AppNotification } from '@/lib/types'
import { cn, formatDateTime, timeAgo } from '@/lib/utils'

const icons: Record<string, typeof Bell> = {
  mention: AtSign,
  comment: MessageSquare,
  assigned: UserPlus,
  task_assigned: UserPlus,
  status: ArrowRightLeft,
  task_status: ArrowRightLeft,
  due: Clock,
}

export function NotificationsPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filter = params.get('unread') === '1' ? 'unread' : 'all'
  const setFilter = (value: 'all' | 'unread') => setParams(value === 'unread' ? { unread: '1' } : {}, { replace: true })

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications', 'list', filter],
    queryFn: () => api.get<{ data: AppNotification[]; unread_count: number }>('/notifications', { unread: filter === 'unread' ? 1 : undefined }),
  })

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['notifications'] })

  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: invalidate,
  })

  const markAll = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => {
      invalidate()
      toast.success('All notifications marked as read')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const open = (item: AppNotification) => {
    if (!item.read_at) markRead.mutate(item.id)
    if (item.link) navigate(item.link)
  }

  return (
    <Page>
      <PageHeader
        title="Notifications"
        meta={data ? (data.unread_count ? `${data.unread_count} unread` : 'All caught up') : undefined}
        actions={
          <>
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'unread', label: 'Unread' },
              ]}
            />
            <Button size="sm" onClick={() => markAll.mutate()} disabled={!data?.unread_count} loading={markAll.isPending}>
              <CheckCheck /> Mark all read
            </Button>
          </>
        }
      />
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={6} />
        ) : data.data.length === 0 ? (
          <EmptyState icon={Bell} title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'} hint="Mentions, assignments and status changes on your work show up here." />
        ) : (
          <NotificationList items={data.data} onOpen={open} />
        )}
      </Card>
    </Page>
  )
}

function NotificationList({ items, onOpen }: { items: AppNotification[]; onOpen: (item: AppNotification) => void }) {
  const page = useClientPage(items)
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
        {page.rows.map((item) => {
          const Icon = icons[item.kind] ?? Bell
          return (
            <li key={item.id}>
              <button type="button" onClick={() => onOpen(item)} className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60">
                <Icon className={cn('mt-0.5 size-4 shrink-0', item.read_at ? 'text-slate-300 dark:text-slate-600' : 'text-accent-600')} />
                <div className="min-w-0 flex-1">
                  <p className={cn('text-sm', !item.read_at && 'font-medium')}>{item.title}</p>
                  {item.body && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{item.body}</p>}
                  <p className="mt-0.5 text-xs text-slate-400">
                    {item.actor && `${item.actor} · `}
                    <time dateTime={item.created_at} title={formatDateTime(item.created_at)}>
                      {timeAgo(item.created_at)}
                    </time>
                  </p>
                </div>
                {!item.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-600" aria-label="Unread" />}
              </button>
            </li>
          )
        })}
      </ul>
      <Pagination meta={page.meta} onPage={page.setPage} />
    </>
  )
}
