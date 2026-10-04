import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { InlineAlert } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import type { LogTimeDefaults } from '@/components/layout/ui-context'
import { useProjectOptions } from '@/hooks/useData'
import { api, ApiError, errorMessage } from '@/lib/api'
import type { Resource, Task, TimeEntry } from '@/lib/types'
import { formatDuration, todayIso } from '@/lib/utils'

export interface EditableEntry {
  id: number
  task_id: number | null
  project_id: number | null
  started_at: string
  ended_at: string
  description: string | null
  is_billable: boolean
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaults?: LogTimeDefaults
  entry?: EditableEntry | null
}

function localParts(iso: string): { date: string; time: string } {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

function initialState(defaults?: LogTimeDefaults, entry?: EditableEntry | null) {
  if (entry) {
    return {
      projectId: entry.project_id ? String(entry.project_id) : '',
      taskId: entry.task_id ? String(entry.task_id) : '',
      date: localParts(entry.started_at).date,
      start: localParts(entry.started_at).time,
      end: localParts(entry.ended_at).time,
      description: entry.description ?? '',
      billable: entry.is_billable,
    }
  }
  const hour = new Date().getHours()
  return {
    projectId: defaults?.project_id ? String(defaults.project_id) : '',
    taskId: defaults?.task_id ? String(defaults.task_id) : '',
    date: defaults?.date ?? todayIso(),
    start: `${String(Math.max(0, hour - 1)).padStart(2, '0')}:00`,
    end: `${String(hour).padStart(2, '0')}:00`,
    description: '',
    billable: true,
  }
}

/** Manual time entry (create or edit). Mounted fresh each time it opens. */
export function LogTimeDialog(props: Props) {
  if (!props.open) return null
  return <LogTimeDialogContent key={props.entry?.id ?? 'new'} {...props} />
}

function LogTimeDialogContent({ open, onOpenChange, defaults, entry }: Props) {
  const queryClient = useQueryClient()
  const { data: projects = [] } = useProjectOptions(open)
  const [form, setForm] = useState(() => initialState(defaults, entry))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks', 'for-time', form.projectId],
    queryFn: () => api.get<Resource<Task[]>>('/tasks', { project_id: form.projectId, include_subtasks: 1, sort: 'recent', limit: 200 }).then((r) => r.data),
    enabled: Boolean(form.projectId),
  })

  const startedAt = new Date(`${form.date}T${form.start}`)
  const endedAt = new Date(`${form.date}T${form.end}`)
  const seconds = (endedAt.getTime() - startedAt.getTime()) / 1000

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        task_id: form.taskId ? Number(form.taskId) : null,
        project_id: form.projectId ? Number(form.projectId) : null,
        started_at: startedAt.toISOString(),
        ended_at: endedAt.toISOString(),
        description: form.description || null,
        is_billable: form.billable,
      }
      return entry ? api.patch<Resource<TimeEntry>>(`/time-entries/${entry.id}`, body) : api.post<Resource<TimeEntry>>('/time-entries', body)
    },
    onSuccess: () => {
      for (const key of [['time-entries'], ['timer'], ['my-day'], ['dashboard'], ['task'], ['tasks'], ['time-report']]) {
        void queryClient.invalidateQueries({ queryKey: key })
      }
      toast.success(entry ? 'Time entry updated' : `Logged ${formatDuration(seconds)}`)
      onOpenChange(false)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.isValidation) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([key, messages]) => [key, messages[0]])))
      } else {
        toast.error(errorMessage(error))
      }
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={entry ? 'Edit time entry' : 'Log time'}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={mutation.isPending} disabled={seconds <= 0 || (!form.projectId && !form.description.trim())} onClick={() => mutation.mutate()}>
            {entry ? 'Save' : `Log ${seconds > 0 ? formatDuration(seconds) : ''}`}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Project" error={errors.project_id}>
          {(id) => (
            <Select id={id} value={form.projectId} onChange={(event) => set({ projectId: event.target.value, taskId: '' })}>
              <option value="">No project (internal work)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Task" optional error={errors.task_id}>
          {(id) => (
            <Select id={id} value={form.taskId} onChange={(event) => set({ taskId: event.target.value })} disabled={!form.projectId}>
              <option value="">No specific task</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.key} {t.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Date">{(id) => <Input id={id} type="date" value={form.date} max={todayIso()} onChange={(event) => set({ date: event.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="From" error={errors.started_at}>
            {(id) => <Input id={id} type="time" value={form.start} onChange={(event) => set({ start: event.target.value })} />}
          </Field>
          <Field label="To" error={errors.ended_at}>
            {(id) => <Input id={id} type="time" value={form.end} onChange={(event) => set({ end: event.target.value })} />}
          </Field>
        </div>
        <Field label="What did you work on?" optional={Boolean(form.projectId)} className="sm:col-span-2" error={errors.description}>
          {(id) => <Input id={id} value={form.description} onChange={(event) => set({ description: event.target.value })} placeholder="Code review for login flow" />}
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <Checkbox checked={form.billable} onCheckedChange={(billable) => set({ billable })} />
          Billable
        </label>
        {seconds <= 0 && (
          <div className="sm:col-span-2">
            <InlineAlert>The end time must be after the start time.</InlineAlert>
          </div>
        )}
      </div>
    </Dialog>
  )
}
