import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { useSession } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Checkbox, Field, Input, Select, TagInput, Textarea } from '@/components/ui/form'
import { useUi, type NewTaskDefaults } from '@/components/layout/ui-context'
import { useAiAgents, useProjectMembers, useProjectOptions } from '@/hooks/useData'
import { api, applyFormErrors, errorMessage } from '@/lib/api'
import { PRIORITIES, TASK_STATUSES } from '@/lib/constants'
import type { Actor, Resource, Task } from '@/lib/types'
import { AssigneePicker, type AssigneeOption } from './AssigneePicker'

const schema = z.object({
  project_id: z.string().min(1, 'Choose a project'),
  title: z.string().trim().min(1, 'Give the task a title').max(255),
  description: z.string().max(20000),
  status: z.string(),
  priority: z.string(),
  assignees: z.array(z.string()),
  due_date: z.string(),
  estimate_hours: z.string().refine((value) => value === '' || (!Number.isNaN(Number(value)) && Number(value) >= 0), 'Enter hours, e.g. 1.5'),
  module_id: z.string(),
  feature_id: z.string(),
  visibility: z.enum(['internal', 'shared']),
  tags: z.array(z.string()),
})

type FormValues = z.infer<typeof schema>

function initialValues(defaults?: NewTaskDefaults): FormValues {
  return {
    project_id: defaults?.project_id ? String(defaults.project_id) : '',
    title: '',
    description: '',
    status: defaults?.status ?? 'backlog',
    priority: 'medium',
    assignees: defaults?.assignee ? [defaults.assignee] : [],
    due_date: '',
    estimate_hours: '',
    module_id: defaults?.module_id ? String(defaults.module_id) : '',
    feature_id: defaults?.feature_id ? String(defaults.feature_id) : '',
    visibility: 'internal',
    tags: [],
  }
}

export function TaskFormDialog({ open, onOpenChange, defaults }: { open: boolean; onOpenChange: (open: boolean) => void; defaults?: NewTaskDefaults }) {
  const session = useSession()
  const queryClient = useQueryClient()
  const { openTask } = useUi()
  const [createAnother, setCreateAnother] = useState(false)
  const { data: projects = [] } = useProjectOptions(open)
  const form = useForm<FormValues>({ mode: 'onTouched', resolver: zodResolver(schema), defaultValues: initialValues(defaults) })
  const { register, handleSubmit, control, reset, setError, setValue, formState } = form

  useEffect(() => {
    if (open) reset(initialValues(defaults))
  }, [open, defaults, reset])

  const projectId = Number(useWatch({ control, name: 'project_id' })) || null
  const project = projects.find((p) => p.id === projectId)
  const canAssign = project?.abilities['tasks.assign'] ?? false
  const { data: members = [] } = useProjectMembers(canAssign ? projectId : null)
  const { data: agents = [] } = useAiAgents()
  const { data: modules = [] } = useQuery({
    queryKey: ['project-modules', projectId],
    queryFn: () => api.get<Resource<{ id: number; name: string; features?: { id: number; name: string }[] }[]>>(`/projects/${projectId}/modules`).then((r) => r.data),
    enabled: Boolean(projectId) && open,
  })
  const selectedModule = useWatch({ control, name: 'module_id' })
  const features = modules.find((module) => String(module.id) === selectedModule)?.features ?? []

  const creatable = projects.filter((p) => p.abilities['tasks.create'])
  const memberAgentIds = new Set(members.filter((m) => m.member?.type === 'ai_agent').map((m) => m.member!.id))
  const me: Actor = { type: 'user', id: session.user.id, name: session.user.name, initials: session.user.initials, avatar_url: session.user.avatar_url }
  const assigneeOptions: AssigneeOption[] = [
    { actor: me, hint: 'You' },
    ...(canAssign
      ? members
          .filter((m) => m.member && !(m.member.type === 'user' && m.member.id === session.user.id))
          .map((m) => ({
            actor: m.member!,
            hint: m.member!.type === 'ai_agent' ? 'AI agent' : m.workload ? `${m.workload.week_hours}h / ${m.workload.capacity_hours}h this week` : undefined,
          }))
      : []),
    ...(canAssign
      ? agents
          .filter((agent) => !memberAgentIds.has(agent.id))
          .map((agent) => ({
            actor: { type: 'ai_agent' as const, id: agent.id, name: agent.name, initials: agent.name.slice(0, 2).toUpperCase(), avatar_url: null },
            hint: 'AI agent · add to the project first',
            disabled: true,
          }))
      : []),
  ]

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      api.post<Resource<Task>>('/tasks', {
        project_id: Number(values.project_id),
        parent_id: defaults?.parent_id,
        title: values.title,
        description: values.description || null,
        status: values.status,
        priority: values.priority,
        assignees: values.assignees,
        due_date: values.due_date || null,
        estimate_minutes: values.estimate_hours ? Math.round(Number(values.estimate_hours) * 60) : null,
        module_id: values.module_id ? Number(values.module_id) : null,
        feature_id: values.feature_id ? Number(values.feature_id) : null,
        visibility: values.visibility,
        tags: values.tags,
      }),
    onSuccess: ({ data: task }) => {
      for (const key of [['tasks'], ['project', task.project?.id], ['dashboard'], ['my-day'], ['task', defaults?.parent_id]]) {
        void queryClient.invalidateQueries({ queryKey: key })
      }
      toast.success(`${task.key} created`, { action: { label: 'Open', onClick: () => openTask(task.id) } })
      if (createAnother) {
        reset({ ...form.getValues(), title: '', description: '', tags: [] })
      } else {
        onOpenChange(false)
      }
    },
    onError: (error) => {
      if (!applyFormErrors(error, setError)) toast.error(errorMessage(error))
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={defaults?.parent_id ? 'New subtask' : 'New task'}
      size="lg"
      footer={
        <>
          <label className="mr-auto flex items-center gap-2 text-sm text-slate-600">
            <Checkbox checked={createAnother} onCheckedChange={setCreateAnother} />
            Create another
          </label>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="task-form" loading={mutation.isPending}>
            Create task
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-3 sm:grid-cols-2">
        <Field label="Project" error={formState.errors.project_id?.message} className="sm:col-span-2">
          {(id) => (
            <Select id={id} {...register('project_id')} disabled={Boolean(defaults?.parent_id)}>
              <option value="">Choose a project…</option>
              {creatable.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Title" error={formState.errors.title?.message} className="sm:col-span-2">
          {(id) => <Input id={id} {...register('title')} placeholder="Implement API authentication" autoFocus />}
        </Field>
        <Field label="Description" optional className="sm:col-span-2">
          {(id) => <Textarea id={id} rows={4} {...register('description')} placeholder="Context, acceptance criteria, links…" />}
        </Field>
        <Field label="Assignees" optional error={formState.errors.assignees?.message}>
          {(id) => (
            <Controller
              control={control}
              name="assignees"
              render={({ field }) => <AssigneePicker id={id} value={field.value} onChange={field.onChange} options={assigneeOptions} />}
            />
          )}
        </Field>
        <Field label="Due date" optional>
          {(id) => <Input id={id} type="date" {...register('due_date')} />}
        </Field>
        <Field label="Status">
          {(id) => (
            <Select id={id} {...register('status')}>
              {TASK_STATUSES.filter((s) => s.value !== 'blocked').map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priority">
          {(id) => (
            <Select id={id} {...register('priority')}>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Estimate (hours)" optional error={formState.errors.estimate_hours?.message}>
          {(id) => <Input id={id} inputMode="decimal" {...register('estimate_hours')} placeholder="e.g. 4" />}
        </Field>
        <Field label="Module" optional>
          {(id) => (
            <Select
              id={id}
              {...register('module_id')}
              disabled={!modules.length}
              onChange={(event) => {
                void register('module_id').onChange(event)
                setValue('feature_id', '')
              }}
            >
              <option value="">{modules.length ? 'No module' : 'No modules in this project'}</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Feature" optional>
          {(id) => (
            <Select id={id} {...register('feature_id')} disabled={!selectedModule || features.length === 0}>
              <option value="">{!selectedModule ? 'Choose a module first' : features.length ? 'No feature' : 'No features in this module'}</option>
              {features.map((feature) => (
                <option key={feature.id} value={feature.id}>
                  {feature.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Tags" optional>
          {() => <Controller control={control} name="tags" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} placeholder="backend, auth" />} />}
        </Field>
        <Field label="Visibility" hint="Shared tasks are visible to client users on this project.">
          {(id) => (
            <Select id={id} {...register('visibility')}>
              <option value="internal">Internal only</option>
              <option value="shared">Shared with client</option>
            </Select>
          )}
        </Field>
      </form>
    </Dialog>
  )
}
