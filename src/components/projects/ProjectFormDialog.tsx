import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, TagInput, Textarea } from '@/components/ui/form'
import { useClientOptions, useMemberOptions } from '@/hooks/useData'
import { api, applyFormErrors, errorMessage } from '@/lib/api'
import { PRIORITIES, PROJECT_PHASES, PROJECT_STATUSES } from '@/lib/constants'
import type { Priority, Project, ProjectPhase, ProjectStatus, Resource } from '@/lib/types'

const optionalUrl = z.union([z.literal(''), z.url('Enter a full URL')])

const schema = z
  .object({
    client_id: z.string().min(1, 'Choose a client'),
    name: z.string().trim().min(1, 'Project name is required').max(150),
    code: z
      .string()
      .trim()
      .min(1, 'A short code is required')
      .max(12)
      .regex(/^[A-Z][A-Z0-9]*$/, 'Uppercase letters and digits, starting with a letter'),
    description: z.string().max(10000),
    status: z.enum(PROJECT_STATUSES.map((s) => s.value) as [ProjectStatus, ...ProjectStatus[]]),
    phase: z.enum(PROJECT_PHASES.map((p) => p.value) as [ProjectPhase, ...ProjectPhase[]]),
    priority: z.enum(PRIORITIES.map((p) => p.value) as [Priority, ...Priority[]]),
    owner_id: z.string(),
    start_date: z.string(),
    due_date: z.string(),
    budget: z.string().regex(/^(\d+(\.\d{1,2})?)?$/, 'Enter an amount'),
    hourly_rate: z.string().regex(/^(\d+(\.\d{1,2})?)?$/, 'Enter an amount'),
    currency: z.string().length(3),
    tech_stack: z.array(z.string()),
    repository_url: optionalUrl,
    staging_url: optionalUrl,
    production_url: optionalUrl,
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, { path: ['due_date'], message: 'Due date must be after the start date' })

type Values = z.infer<typeof schema>

function suggestCode(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  const code = words.length === 1 ? words[0].slice(0, 4) : words.map((w) => w[0]).join('').slice(0, 5)
  return /^[A-Z]/.test(code) ? code : `P${code}`.slice(0, 6)
}

function toValues(project?: Project | null, clientId?: number): Values {
  return {
    client_id: String(project?.client?.id ?? clientId ?? ''),
    name: project?.name ?? '',
    code: project?.code ?? '',
    description: project?.description ?? '',
    status: project?.status ?? 'planning',
    phase: project?.phase ?? 'requirements',
    priority: project?.priority ?? 'medium',
    owner_id: project?.owner && project.owner.type === 'user' ? String(project.owner.id) : '',
    start_date: project?.start_date ?? '',
    due_date: project?.due_date ?? '',
    budget: project?.budget != null ? String(project.budget) : '',
    hourly_rate: project?.hourly_rate != null ? String(project.hourly_rate) : '',
    currency: project?.currency ?? 'USD',
    tech_stack: project?.tech_stack ?? [],
    repository_url: project?.repository_url ?? '',
    staging_url: project?.staging_url ?? '',
    production_url: project?.production_url ?? '',
  }
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
  clientId,
  onSaved,
  onOfferMaintenance,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: Project | null
  clientId?: number
  onSaved?: (project: Project) => void
  onOfferMaintenance?: () => void
}) {
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const editing = Boolean(project)
  const { data: clients = [] } = useClientOptions()
  const { data: members = [] } = useMemberOptions()
  const { register, handleSubmit, reset, setError, setValue, control, formState } = useForm<Values>({
    mode: 'onTouched',
    resolver: zodResolver(schema),
    defaultValues: toValues(project, clientId),
  })
  const { errors, dirtyFields } = formState
  const code = useWatch({ control, name: 'code' })

  useEffect(() => {
    if (open) reset(toValues(project, clientId))
  }, [open, project, clientId, reset])

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const body = {
        ...values,
        client_id: Number(values.client_id),
        owner_id: values.owner_id ? Number(values.owner_id) : null,
        start_date: values.start_date || null,
        due_date: values.due_date || null,
        budget: values.budget ? Number(values.budget) : null,
        hourly_rate: values.hourly_rate ? Number(values.hourly_rate) : null,
        description: values.description || null,
        repository_url: values.repository_url || null,
        staging_url: values.staging_url || null,
        production_url: values.production_url || null,
      }
      return editing ? api.patch<Resource<Project> & { offer_maintenance?: boolean }>(`/projects/${project!.id}`, body) : api.post<Resource<Project>>('/projects', body)
    },
    onSuccess: (response) => {
      const data = response.data
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
      void queryClient.invalidateQueries({ queryKey: ['project', data.id] })
      void queryClient.invalidateQueries({ queryKey: ['client'] })
      toast.success(editing ? 'Project updated' : `${data.name} created`)
      onOpenChange(false)
      onSaved?.(data)
      if ('offer_maintenance' in response && response.offer_maintenance) onOfferMaintenance?.()
    },
    onError: (error) => {
      if (!applyFormErrors(error, setError)) toast.error(errorMessage(error))
    },
  })

  const internalMembers = members.filter((m) => !m.role?.is_external)

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${project!.name}` : 'New project'}
      size="lg"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="project-form" loading={mutation.isPending}>
            {editing ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-3 sm:grid-cols-6" noValidate>
        <Field label="Project name" className="sm:col-span-4" error={errors.name?.message}>
          {(id) => (
            <Input
              id={id}
              autoFocus
              placeholder="Customer portal"
              {...register('name', {
                onChange: (event: { target: { value: string } }) => {
                  if (!editing && !dirtyFields.code) setValue('code', suggestCode(event.target.value))
                },
              })}
            />
          )}
        </Field>
        <Field label="Code" className="sm:col-span-2" hint="Prefix for task keys" error={errors.code?.message}>
          {(id) => (
            <Input
              id={id}
              className="font-mono uppercase"
              {...register('code', {
                onChange: (event: { target: { value: string } }) => setValue('code', event.target.value.toUpperCase(), { shouldDirty: true }),
              })}
            />
          )}
        </Field>
        <Field label="Client" className="sm:col-span-3" error={errors.client_id?.message}>
          {(id) => (
            <Select id={id} {...register('client_id')}>
              <option value="">Select a client…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Project manager" optional className="sm:col-span-3" error={errors.owner_id?.message}>
          {(id) => (
            <Select id={id} {...register('owner_id')}>
              <option value="">Nobody yet</option>
              {internalMembers.map((m) => (
                <option key={m.id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status" className="sm:col-span-2">
          {(id) => (
            <Select id={id} {...register('status')}>
              {PROJECT_STATUSES.filter((s) => s.value !== 'archived' || can('projects.archive')).map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Phase" className="sm:col-span-2">
          {(id) => (
            <Select id={id} {...register('phase')}>
              {PROJECT_PHASES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priority" className="sm:col-span-2">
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
        <Field label="Start date" optional className="sm:col-span-2" error={errors.start_date?.message}>
          {(id) => <Input id={id} type="date" {...register('start_date')} />}
        </Field>
        <Field label="Due date" optional className="sm:col-span-2" error={errors.due_date?.message}>
          {(id) => <Input id={id} type="date" {...register('due_date')} />}
        </Field>
        <div className="grid grid-cols-2 gap-2 sm:col-span-2">
          <Field label="Budget" optional error={errors.budget?.message}>
            {(id) => <Input id={id} inputMode="decimal" {...register('budget')} />}
          </Field>
          <Field label="Hourly rate" optional error={errors.hourly_rate?.message}>
            {(id) => <Input id={id} inputMode="decimal" {...register('hourly_rate')} />}
          </Field>
        </div>
        <Field label="Currency" error={errors.currency?.message} className="sm:col-span-2">
          {(id) => <Input id={id} maxLength={3} className="uppercase" {...register('currency', { setValueAs: (v: string) => v.toUpperCase() })} />}
        </Field>
        <Field label="Description" optional className="sm:col-span-6" error={errors.description?.message}>
          {(id) => <Textarea id={id} rows={3} {...register('description')} placeholder="Goals, scope and anything the team should know" />}
        </Field>
        <Field label="Tech stack" optional className="sm:col-span-6" hint="Press Enter after each item">
          <Controller control={control} name="tech_stack" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} placeholder="Laravel, React, MySQL" />} />
        </Field>
        <Field label="Repository URL" optional className="sm:col-span-2" error={errors.repository_url?.message}>
          {(id) => <Input id={id} {...register('repository_url')} placeholder="https://github.com/…" />}
        </Field>
        <Field label="Staging URL" optional className="sm:col-span-2" error={errors.staging_url?.message}>
          {(id) => <Input id={id} {...register('staging_url')} />}
        </Field>
        <Field label="Production URL" optional className="sm:col-span-2" error={errors.production_url?.message}>
          {(id) => <Input id={id} {...register('production_url')} />}
        </Field>
        <p className="text-xs text-slate-500 sm:col-span-6">
          Credentials and keys don't belong here: store them in your secret manager and reference them from deployment settings.
          {code ? ` Tasks will be numbered ${code}-1, ${code}-2…` : ''}
        </p>
      </form>
    </Dialog>
  )
}
