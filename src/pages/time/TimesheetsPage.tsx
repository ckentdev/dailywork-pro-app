import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { useUi } from '@/components/layout/ui-context'
import { TimeEntryList } from '@/components/time/TimeEntryList'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Select } from '@/components/ui/form'
import { Page, PageHeader, Table, Td, Th } from '@/components/ui/page'
import { useMemberOptions } from '@/hooks/useData'
import { api } from '@/lib/api'
import type { Resource, TimeEntry } from '@/lib/types'
import { cn, formatDate, formatDuration, shiftDate, todayIso } from '@/lib/utils'
import { TimeTabs } from './TimeTrackerPage'

function startOfWeek(iso: string): string {
  const date = new Date(`${iso}T00:00:00`)
  const offset = (date.getDay() + 6) % 7
  return shiftDate(iso, -offset)
}

function localDay(value: string): string {
  const d = new Date(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function TimesheetsPage() {
  const session = useSession()
  const { can } = useAuth()
  const { openLogTime } = useUi()
  const [params, setParams] = useSearchParams()
  const week = startOfWeek(params.get('week') ?? todayIso())
  const userId = params.get('user') ?? 'me'
  const viewAll = can('time.view_all')
  const { data: members = [] } = useMemberOptions()
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(week, i))
  const isMine = userId === 'me' || Number(userId) === session.user.id

  const { data: entries, isLoading, error, refetch } = useQuery({
    queryKey: ['time-entries', 'week', week, userId],
    queryFn: () => api.get<Resource<TimeEntry[]>>('/time-entries', { from: week, to: days[6], user_id: userId }).then((r) => r.data),
  })

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  const rows = new Map<string, { label: string; sub: string; days: Record<string, number>; total: number }>()
  const dayTotals: Record<string, number> = {}
  for (const entry of entries ?? []) {
    const key = entry.task ? `task:${entry.task.id}` : entry.project ? `project:${entry.project.id}` : `desc:${entry.description ?? ''}`
    const row = rows.get(key) ?? {
      label: entry.task ? `${entry.task.key} ${entry.task.title}` : (entry.description ?? 'Internal work'),
      sub: entry.project ? `${entry.project.code} · ${entry.project.name}` : 'Internal',
      days: {},
      total: 0,
    }
    const day = localDay(entry.started_at)
    row.days[day] = (row.days[day] ?? 0) + entry.duration_seconds
    row.total += entry.duration_seconds
    dayTotals[day] = (dayTotals[day] ?? 0) + entry.duration_seconds
    rows.set(key, row)
  }
  const total = Object.values(dayTotals).reduce((a, b) => a + b, 0)
  const today = todayIso()

  return (
    <Page>
      <PageHeader
        title="Time"
        actions={
          isMine && (
            <Button size="sm" onClick={() => openLogTime()}>
              <Plus /> Log time
            </Button>
          )
        }
      />
      <TimeTabs />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={() => set({ week: shiftDate(week, -7) })} aria-label="Previous week">
            <ChevronLeft />
          </Button>
          <span className="min-w-44 text-center text-sm font-medium">
            {formatDate(week)} – {formatDate(days[6], { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
          <Button size="icon" variant="ghost" onClick={() => set({ week: shiftDate(week, 7) })} aria-label="Next week">
            <ChevronRight />
          </Button>
          <Button size="sm" onClick={() => set({ week: null })} disabled={week === startOfWeek(today)}>
            This week
          </Button>
        </div>
        {viewAll && members.length > 0 && (
          <Select value={userId} onChange={(e) => set({ user: e.target.value === 'me' ? null : e.target.value })} className="ml-auto w-48" aria-label="Person">
            <option value="me">My timesheet</option>
            {members
              .filter((m) => m.user_id !== session.user.id && !m.role?.is_external)
              .map((m) => (
                <option key={m.id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
          </Select>
        )}
      </div>

      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !entries ? (
          <SkeletonRows rows={6} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Task / work</Th>
                {days.map((day) => (
                  <Th key={day} className={cn('w-20 text-right', day === today && 'text-slate-900 dark:text-slate-100')}>
                    {new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                  </Th>
                ))}
                <Th className="w-20 text-right">Total</Th>
              </tr>
            </thead>
            <tbody>
              {[...rows.values()]
                .sort((a, b) => b.total - a.total)
                .map((row) => (
                  <tr key={row.label + row.sub}>
                    <Td className="max-w-0">
                      <p className="truncate">{row.label}</p>
                      <p className="truncate text-xs text-slate-500">{row.sub}</p>
                    </Td>
                    {days.map((day) => (
                      <Td key={day} className={cn('text-right tabular-nums', !row.days[day] && 'text-slate-300 dark:text-slate-700')}>
                        {row.days[day] ? formatDuration(row.days[day]) : '—'}
                      </Td>
                    ))}
                    <Td className="text-right font-medium tabular-nums">{formatDuration(row.total)}</Td>
                  </tr>
                ))}
              {rows.size === 0 && (
                <tr>
                  <td colSpan={9}>
                    <EmptyState title="No time logged this week" />
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-medium dark:bg-slate-900">
                <Td>Total</Td>
                {days.map((day) => (
                  <Td key={day} className="text-right tabular-nums">
                    {dayTotals[day] ? formatDuration(dayTotals[day]) : '—'}
                  </Td>
                ))}
                <Td className="text-right tabular-nums">{formatDuration(total)}</Td>
              </tr>
            </tfoot>
          </Table>
        )}
      </Card>

      {entries && entries.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Entries" meta={entries.length} />
          <TimeEntryList entries={entries} showUser={!isMine} canEdit={(entry) => (entry.user ? entry.user.id === session.user.id : isMine) || can('time.manage')} />
        </Card>
      )}
    </Page>
  )
}
