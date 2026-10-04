import { Link } from 'react-router-dom'
import { ActorAvatar } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/feedback'
import { Pagination, useClientPage } from '@/components/ui/page'
import type { Activity } from '@/lib/types'
import { formatDateTime, timeAgo } from '@/lib/utils'

/** "Kent moved TCC-12 to QA Testing" stream, newest first. */
export function ActivityFeed({ items, showProject = true, emptyHint }: { items: Activity[]; showProject?: boolean; emptyHint?: string }) {
  const page = useClientPage(items)
  if (items.length === 0) return <EmptyState title="No activity yet" hint={emptyHint} />

  return (
    <>
    <ol className="divide-y divide-border">
      {page.rows.map((item) => (
        <li key={item.id} className="flex gap-2.5 px-3 py-2">
          {item.actor ? <ActorAvatar actor={item.actor} size="xs" className="mt-0.5" /> : <span className="mt-0.5 size-5 rounded-full bg-surface-hover" />}
          <div className="min-w-0 flex-1 text-sm">
            <p className="text-text">
              <span className="font-medium">{item.actor?.name ?? 'System'}</span>{' '}
              {item.link ? (
                <Link to={item.link} className="hover:underline">
                  {item.description}
                </Link>
              ) : (
                item.description
              )}
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              <time dateTime={item.created_at} title={formatDateTime(item.created_at)}>
                {timeAgo(item.created_at)}
              </time>
              {showProject && item.project && (
                <>
                  {' · '}
                  <Link to={`/projects/${item.project.id}`} className="hover:underline">
                    {item.project.code}
                  </Link>
                </>
              )}
            </p>
          </div>
        </li>
      ))}
    </ol>
    <Pagination meta={page.meta} onPage={page.setPage} />
    </>
  )
}
