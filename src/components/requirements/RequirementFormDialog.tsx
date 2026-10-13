import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useEffect } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useProjectOptions } from '@/hooks/useData'
import { api, applyFormErrors, errorMessage } from '@/lib/api'
import { PRIORITIES } from '@/lib/constants'
import { requirementPath } from '@/lib/requirement-path'
import type { Requirement, Resource } from '@/lib/types'

const schema = z.object({
  project_id: z.string().min(1, 'Choose a project'),
  title: z.string().trim().min(1, 'Give the requirement a title').max(255),
  description: z.string().max(50000),
  priority: z.string(),
  module_id: z.string(),
  visibility: z.enum(['internal', 'shared']),
  criteria: z.array(z.object({ id: z.string().optional(), text: z.string().max(1000), met: z.boolean() })),
})

type FormValues = z.infer<typeof schema>

function initialValues(requirement?: Requirement | null, projectId?: number | null): FormValues {
  return {
    project_id: requirement?.project ? String(requirement.project.id) : projectId ? String(projectId) : '',
    title: requirement?.title ?? '',
    description: requirement?.description ?? '',
    priority: requirement?.priority ?? 'medium',
    module_id: requirement?.module ? String(requirement.module.id) : '',
    visibility: requirement?.visibility ?? 'internal',
    criteria: requirement?.acceptance_criteria.length ? requirement.acceptance_criteria.map((c) => ({ ...c })) : [{ text: '', met: false }],
  }
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this requirement instead of creating a new one. */
  requirement?: Requirement | null
  projectId?: number | null
}

export function RequirementFormDialog({ open, onOpenChange, requirement, projectId }: Props) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const editing = Boolean(requirement)
  const { data: projects = [] } = useProjectOptions(open && !editing)
  const form = useForm<FormValues>({ mode: 'onTouched', resolver: zodResolver(schema), defaultValues: initialValues(requirement, projectId) })
  const { register, handleSubmit, control, reset, setError, formState } = form
  const criteria = useFieldArray({ control, name: 'criteria' })

  useEffect(() => {
    if (open) reset(initialValues(requirement, projectId))
  }, [open, requirement, projectId, reset])

  const selectedProject = Number(useWatch({ control, name: 'project_id' })) || null
  const { data: modules = [] } = useQuery({
    queryKey: ['project-modules', selectedProject],
    queryFn: () => api.get<Resource<{ id: number; name: string }[]>>(`/projects/${selectedProject}/modules`).then((r) => r.data),
    enabled: Boolean(selectedProject) && open,
  })

  const creatable = projects.filter((p) => p.abilities['requirements.create'])

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        title: values.title,
        description: values.description || null,
        priority: values.priority,
        module_id: values.module_id ? Number(values.module_id) : null,
        visibility: values.visibility,
        acceptance_criteria: values.criteria.filter((c) => c.text.trim()).map((c) => ({ id: c.id, text: c.text.trim(), met: c.met })),
      }
      return requirement
        ? api.patch<Resource<Requirement>>(`/requirements/${requirement.id}`, payload)
        : api.post<Resource<Requirement>>('/requirements', { ...payload, project_id: Number(values.project_id) })
    },
    onSuccess: ({ data }, values) => {
      void queryClient.invalidateQueries({ queryKey: ['requirements'] })
      void queryClient.invalidateQueries({ queryKey: ['requirement', data.id] })
      toast.success(editing ? 'Requirement updated' : `${data.key} created`)
      onOpenChange(false)
      if (!editing) void navigate(requirementPath(data.id, data.project?.id ?? Number(values.project_id)))
    },
    onError: (error) => {
      if (!applyFormErrors(error, setError)) toast.error(errorMessage(error))
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${requirement!.key}` : 'New requirement'}
      size="lg"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="requirement-form" loading={mutation.isPending}>
            {editing ? 'Save changes' : 'Create requirement'}
          </Button>
        </>
      }
    >
      <form id="requirement-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-3 sm:grid-cols-2">
        {!editing && (
          <Field label="Project" error={formState.errors.project_id?.message} className="sm:col-span-2">
            {(id) => (
              <Select id={id} {...register('project_id')}>
                <option value="">Choose a project…</option>
                {creatable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Title" error={formState.errors.title?.message} className="sm:col-span-2">
          {(id) => <Input id={id} {...register('title')} placeholder="Customers can pay online with GCash" autoFocus />}
        </Field>
        <Field label="Description" optional className="sm:col-span-2" hint="The business need, users involved and any constraints.">
          {(id) => <Textarea id={id} rows={4} {...register('description')} />}
        </Field>
        <div className="space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">Acceptance criteria</span>
            <Button size="xs" type="button" onClick={() => criteria.append({ text: '', met: false })} disabled={criteria.fields.length >= 50}>
              <Plus className="size-3.5" /> Add criterion
            </Button>
          </div>
          <ol className="space-y-1.5">
            {criteria.fields.map((field, index) => (
              <li key={field.id} className="flex items-center gap-2">
                <span className="w-5 text-right text-xs text-slate-400 tabular-nums">{index + 1}.</span>
                <Input
                  {...register(`criteria.${index}.text`)}
                  placeholder="Given…, when…, then…"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      criteria.insert(index + 1, { text: '', met: false })
                    }
                  }}
                />
                <Button size="xs" type="button" variant="ghost" aria-label="Remove criterion" onClick={() => criteria.remove(index)}>
                  <X className="size-3.5" />
                </Button>
              </li>
            ))}
          </ol>
          <p className="text-xs text-slate-500">A requirement needs at least one criterion before it can be sent for approval.</p>
        </div>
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
        <Field label="Module" optional>
          {(id) => (
            <Select id={id} {...register('module_id')} disabled={!modules.length}>
              <option value="">{modules.length ? 'No module' : 'No modules in this project'}</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Visibility" className="sm:col-span-2" hint="Sending a requirement for approval shares it with the client automatically.">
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
