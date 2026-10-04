import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { useSession } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useProjectMembers, useProjectOptions } from '@/hooks/useData'
import { api, applyFormErrors, errorMessage } from '@/lib/api'
import { ENVIRONMENTS, PRIORITIES, SEVERITIES } from '@/lib/constants'
import type { Issue, Requirement, Resource } from '@/lib/types'

const schema = z.object({
  project_id: z.string().min(1, 'Choose a project'),
  title: z.string().trim().min(1, 'Summarise the problem').max(255),
  description: z.string().max(20000),
  severity: z.string(),
  priority: z.string(),
  environment: z.string(),
  url: z.string().max(2000),
  browser: z.string().max(100),
  device: z.string().max(100),
  os: z.string().max(100),
  steps_to_reproduce: z.string().max(20000),
  expected_result: z.string().max(5000),
  actual_result: z.string().max(5000),
  requirement_id: z.string(),
  assignee: z.string(),
  visibility: z.enum(['internal', 'shared']),
})

type FormValues = z.infer<typeof schema>

export interface IssueDefaults {
  projectId?: number | null
  requirementId?: number | null
  taskId?: number | null
}

function guessBrowser(): string {
  const agent = navigator.userAgent
  if (agent.includes('Edg/')) return 'Edge'
  if (agent.includes('Chrome/')) return 'Chrome'
  if (agent.includes('Firefox/')) return 'Firefox'
  if (agent.includes('Safari/')) return 'Safari'
  return ''
}

function initialValues(issue?: Issue | null, defaults?: IssueDefaults): FormValues {
  return {
    project_id: issue?.project ? String(issue.project.id) : defaults?.projectId ? String(defaults.projectId) : '',
    title: issue?.title ?? '',
    description: issue?.description ?? '',
    severity: issue?.severity ?? 'medium',
    priority: issue?.priority ?? 'medium',
    environment: issue?.environment ?? 'staging',
    url: issue?.url ?? '',
    browser: issue ? (issue.browser ?? '') : guessBrowser(),
    device: issue?.device ?? '',
    os: issue?.os ?? '',
    steps_to_reproduce: issue?.steps_to_reproduce ?? '1. ',
    expected_result: issue?.expected_result ?? '',
    actual_result: issue?.actual_result ?? '',
    requirement_id: issue?.requirement ? String(issue.requirement.id) : defaults?.requirementId ? String(defaults.requirementId) : '',
    assignee: issue?.assignee ? `${issue.assignee.type}:${issue.assignee.id}` : '',
    visibility: issue?.visibility ?? 'internal',
  }
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  issue?: Issue | null
  defaults?: IssueDefaults
}

export function IssueFormDialog({ open, onOpenChange, issue, defaults }: Props) {
  const session = useSession()
  const internal = !session.is_external
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const editing = Boolean(issue)
  const { data: projects = [] } = useProjectOptions(open && !editing)
  const form = useForm<FormValues>({ mode: 'onTouched', resolver: zodResolver(schema), defaultValues: initialValues(issue, defaults) })
  const { register, handleSubmit, control, reset, setError, formState } = form

  const defaultProject = defaults?.projectId
  const defaultRequirement = defaults?.requirementId
  useEffect(() => {
    if (open) reset(initialValues(issue, { projectId: defaultProject, requirementId: defaultRequirement }))
  }, [open, issue, defaultProject, defaultRequirement, reset])

  const projectId = Number(useWatch({ control, name: 'project_id' })) || null
  const project = projects.find((p) => p.id === projectId)
  const canAssign = internal && (editing ? Boolean(issue?.abilities.assign) : Boolean(project?.abilities['issues.assign']))
  const { data: members = [] } = useProjectMembers(canAssign ? projectId : null)
  const { data: requirements = [] } = useQuery({
    queryKey: ['requirements', 'options', projectId],
    queryFn: () => api.get<Resource<Requirement[]>>('/requirements', { project_id: projectId }).then((r) => r.data),
    enabled: Boolean(projectId) && open,
  })

  const creatable = projects.filter((p) => p.abilities['issues.create'])

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload: Record<string, unknown> = {
        title: values.title,
        description: values.description || null,
        severity: values.severity,
        priority: values.priority,
        environment: values.environment,
        url: values.url || null,
        browser: values.browser || null,
        device: values.device || null,
        os: values.os || null,
        steps_to_reproduce: values.steps_to_reproduce.trim() === '1.' ? null : values.steps_to_reproduce || null,
        expected_result: values.expected_result || null,
        actual_result: values.actual_result || null,
        requirement_id: values.requirement_id ? Number(values.requirement_id) : null,
      }
      if (internal) payload.visibility = values.visibility
      if (canAssign) payload.assignee = values.assignee || null
      if (issue) return api.patch<Resource<Issue>>(`/issues/${issue.id}`, payload)
      return api.post<Resource<Issue>>('/issues', { ...payload, project_id: Number(values.project_id), task_id: defaults?.taskId ?? null })
    },
    onSuccess: ({ data }) => {
      for (const key of [['issues'], ['issue', data.id], ['dashboard'], ['requirement']]) {
        void queryClient.invalidateQueries({ queryKey: key })
      }
      toast.success(editing ? 'Bug updated' : `${data.key} reported`)
      onOpenChange(false)
      if (!editing) void navigate(`/issues/${data.id}`)
    },
    onError: (error) => {
      if (!applyFormErrors(error, setError)) toast.error(errorMessage(error))
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${issue!.key}` : 'Report a bug'}
      size="lg"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="issue-form" loading={mutation.isPending}>
            {editing ? 'Save changes' : 'Report bug'}
          </Button>
        </>
      }
    >
      <form id="issue-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-3 sm:grid-cols-3">
        {!editing && (
          <Field label="Project" error={formState.errors.project_id?.message} className="sm:col-span-3">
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
        <Field label="Title" error={formState.errors.title?.message} className="sm:col-span-3">
          {(id) => <Input id={id} {...register('title')} placeholder="Checkout button does nothing on Safari" autoFocus />}
        </Field>
        <Field label="Severity">
          {(id) => (
            <Select id={id} {...register('severity')}>
              {SEVERITIES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Environment">
          {(id) => (
            <Select id={id} {...register('environment')}>
              {ENVIRONMENTS.map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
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
        <Field label="Steps to reproduce" optional className="sm:col-span-3">
          {(id) => <Textarea id={id} rows={4} {...register('steps_to_reproduce')} />}
        </Field>
        <Field label="Expected result" optional className="sm:col-span-3 lg:col-span-1">
          {(id) => <Textarea id={id} rows={2} {...register('expected_result')} />}
        </Field>
        <Field label="Actual result" optional className="sm:col-span-3 lg:col-span-2">
          {(id) => <Textarea id={id} rows={2} {...register('actual_result')} />}
        </Field>
        <Field label="Page URL" optional className="sm:col-span-3">
          {(id) => <Input id={id} {...register('url')} placeholder="https://staging.example.com/checkout" />}
        </Field>
        <Field label="Browser" optional>
          {(id) => <Input id={id} {...register('browser')} placeholder="Chrome 128" />}
        </Field>
        <Field label="Device" optional>
          {(id) => <Input id={id} {...register('device')} placeholder="iPhone 15" />}
        </Field>
        <Field label="Operating system" optional>
          {(id) => <Input id={id} {...register('os')} placeholder="iOS 18" />}
        </Field>
        <Field label="Additional notes" optional className="sm:col-span-3">
          {(id) => <Textarea id={id} rows={2} {...register('description')} />}
        </Field>
        <Field label="Requirement" optional className={canAssign ? '' : 'sm:col-span-2'}>
          {(id) => (
            <Select id={id} {...register('requirement_id')} disabled={!requirements.length}>
              <option value="">{requirements.length ? 'Not linked' : 'No requirements'}</option>
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.key} · {r.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {canAssign && (
          <Field label="Assignee">
            {(id) => (
              <Select id={id} {...register('assignee')}>
                <option value="">Unassigned</option>
                {members
                  .filter((m) => m.member)
                  .map((m) => (
                    <option key={m.id} value={`${m.member!.type}:${m.member!.id}`}>
                      {m.member!.name}
                      {m.member!.type === 'ai_agent' ? ' (AI agent)' : ''}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        )}
        {internal && (
          <Field label="Visibility">
            {(id) => (
              <Select id={id} {...register('visibility')}>
                <option value="internal">Internal only</option>
                <option value="shared">Shared with client</option>
              </Select>
            )}
          </Field>
        )}
      </form>
    </Dialog>
  )
}
