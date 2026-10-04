import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Toolbar } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { CALENDAR_TYPES } from '@/lib/constants'
import type { CalendarItem, Resource } from '@/lib/types'
import { cn, formatDate } from '@/lib/utils'
import { useProject } from '@/pages/projects/ProjectLayout'

type Span = 'day' | 'week' | 'month'

export function CalendarPage() {
  return (
    <Page>
      <PageHeader title="Calendar" meta="Meetings, deadlines and reminders" />
      <CalendarView />
    </Page>
  )
}

export function ProjectCalendar() {
  const { project } = useProject()
  return <CalendarView projectId={project.id} canEdit={Boolean(project.abilities['calendar.edit'])} />
}

function CalendarView({ projectId, canEdit }: { projectId?: number; canEdit?: boolean }) {
  const { can, session } = useAuth()
  const editable = canEdit ?? (can('calendar.edit') && !session?.is_external)
  const [span, setSpan] = useState<Span>('week')
  const [cursor, setCursor] = useState(() => startOfDay(new Date()))
  const [creating, setCreating] = useState(false)
  const range = useMemo(() => bounds(cursor, span), [cursor, span])
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['calendar', projectId ?? 'all', range.from, range.to],
    queryFn: () => api.get<Resource<CalendarItem[]>>('/calendar', { from: range.from, to: range.to, project_id: projectId }).then((r) => r.data),
  })

  const days = eachDay(parseDay(range.from), parseDay(range.to))

  return (
    <>
      <Toolbar>
        <Button size="icon" variant="ghost" aria-label="Previous" onClick={() => setCursor((day) => shift(day, span, -1))}><ChevronLeft /></Button>
        <Button size="sm" onClick={() => setCursor(startOfDay(new Date()))}>Today</Button>
        <Button size="icon" variant="ghost" aria-label="Next" onClick={() => setCursor((day) => shift(day, span, 1))}><ChevronRight /></Button>
        <span className="text-sm font-medium">{range.label}</span>
        <div className="ml-auto">
          <Segmented value={span} onChange={setSpan} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        </div>
        {editable && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Event</Button>}
      </Toolbar>
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <SkeletonRows />
      ) : span === 'month' ? (
        <MonthGrid days={days} events={data} cursor={cursor} />
      ) : data.length === 0 ? (
        <Card><EmptyState title="Nothing scheduled" hint="Add a meeting, deadline or reminder." /></Card>
      ) : (
        <div className={cn('grid gap-3', span === 'week' && 'md:grid-cols-7')}>
          {days.map((day) => (
            <DayColumn key={day.toISOString()} day={day} events={onDay(data, day)} />
          ))}
        </div>
      )}
      {creating && <EventDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </>
  )
}

function DayColumn({ day, events }: { day: Date; events: CalendarItem[] }) {
  const today = sameDay(day, new Date())
  return (
    <Card className="min-h-28">
      <p className={cn('border-b border-slate-200 px-2 py-1.5 text-xs font-medium dark:border-slate-800', today && 'text-accent-600')}>{formatDate(day.toISOString(), { weekday: 'short', month: 'short', day: 'numeric' })}</p>
      <ul className="space-y-1 p-2">
        {events.map((event) => (
          <li key={event.id} className="rounded bg-slate-50 px-2 py-1 text-xs dark:bg-slate-800/60">
            <span className="font-medium">{event.title}</span>
            <span className="mt-0.5 block text-slate-500">{event.all_day ? 'All day' : clock(event.starts_at)} · {CALENDAR_TYPES.find((item) => item.value === event.type)?.label}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function MonthGrid({ days, events, cursor }: { days: Date[]; events: CalendarItem[]; cursor: Date }) {
  const padded = padMonth(days)
  return (
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label) => (
        <div key={label} className="bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-500 dark:bg-slate-900">{label}</div>
      ))}
      {padded.map((day, index) => {
        const items = day ? onDay(events, day) : []
        const inMonth = day && day.getMonth() === cursor.getMonth()
        return (
          <div key={day ? day.toISOString() : `pad-${index}`} className={cn('min-h-20 bg-white p-1.5 dark:bg-slate-950', !inMonth && 'bg-slate-50 text-slate-400 dark:bg-slate-900')}>
            {day && <p className="text-xs">{day.getDate()}</p>}
            {items.slice(0, 3).map((event) => (
              <p key={event.id} className="truncate text-[11px]">{event.title}</p>
            ))}
            {items.length > 3 && <Badge>+{items.length - 3}</Badge>}
          </div>
        )
      })}
    </div>
  )
}

function EventDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [type, setType] = useState('meeting')
  const [date, setDate] = useState(toInputDate(new Date()))
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('10:00')
  const [allDay, setAllDay] = useState(false)
  const [visibility, setVisibility] = useState('internal')
  const [description, setDescription] = useState('')
  const save = useMutation({
    mutationFn: () =>
      api.post('/calendar', {
        title: title.trim(),
        type,
        description: description || null,
        all_day: allDay,
        starts_at: localStamp(date, allDay ? '00:00' : start),
        ends_at: localStamp(date, allDay ? '23:59' : end),
        visibility,
        project_id: projectId ?? null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar'] })
      toast.success('Event scheduled')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="New event"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!title.trim()} loading={save.isPending} onClick={() => save.mutate()}>Schedule</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}</Field>
        <Field label="Type">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
              {CALENDAR_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Date">{(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Checkbox checked={allDay} onCheckedChange={setAllDay} aria-label="All day" />
        <span className="ml-2 text-sm">All day</span>
        {!allDay && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Starts">{(id) => <Input id={id} type="time" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
            <Field label="Ends">{(id) => <Input id={id} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
          </div>
        )}
        <Field label="Visibility">
          {(id) => (
            <Select id={id} value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="internal">Internal</option>
              <option value="shared">Shared with client</option>
            </Select>
          )}
        </Field>
        <Field label="Notes" optional>{(id) => <Textarea id={id} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      </div>
    </Dialog>
  )
}

function startOfDay(date: Date): Date {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

function toInputDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function parseDay(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1)
}

function localStamp(date: string, time: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0).toISOString()
}

function bounds(cursor: Date, span: Span): { from: string; to: string; label: string } {
  if (span === 'day') {
    const next = new Date(cursor)
    next.setDate(next.getDate() + 1)
    return { from: toInputDate(cursor), to: toInputDate(next), label: formatDate(cursor.toISOString(), { weekday: 'long', month: 'long', day: 'numeric' }) }
  }
  if (span === 'week') {
    const start = new Date(cursor)
    const offset = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - offset)
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    return { from: toInputDate(start), to: toInputDate(end), label: `${formatDate(start.toISOString())} – ${formatDate(new Date(end.getTime() - 86400000).toISOString())}` }
  }
  const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
  return { from: toInputDate(start), to: toInputDate(end), label: formatDate(start.toISOString(), { month: 'long', year: 'numeric' }) }
}

function shift(cursor: Date, span: Span, direction: number): Date {
  const next = new Date(cursor)
  if (span === 'month') next.setMonth(next.getMonth() + direction)
  else next.setDate(next.getDate() + direction * (span === 'week' ? 7 : 1))
  return startOfDay(next)
}

function eachDay(from: Date, to: Date): Date[] {
  const days: Date[] = []
  for (let day = new Date(from); day < to; day.setDate(day.getDate() + 1)) days.push(new Date(day))
  return days
}

function onDay(events: CalendarItem[], day: Date): CalendarItem[] {
  return events.filter((event) => {
    const start = new Date(event.starts_at)
    const end = new Date(event.ends_at)
    const dayStart = startOfDay(day).getTime()
    const dayEnd = dayStart + 86400000
    return start.getTime() < dayEnd && end.getTime() > dayStart
  })
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function clock(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function padMonth(days: Date[]): (Date | null)[] {
  if (!days[0]) return []
  const lead = (days[0].getDay() + 6) % 7
  return [...Array.from({ length: lead }, () => null), ...days]
}
