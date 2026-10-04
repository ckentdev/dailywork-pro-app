import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { useAiAgents, useProjectRoles } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'

interface Organization {
  id: number
  name: string
  slug: string
  settings: { week_capacity_hours?: number | null; default_currency?: string | null } | null
  owner_id: number
  members_count: number
}

export function OrganizationSettingsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['organization'],
    queryFn: () => api.get<{ data: Organization }>('/organization').then((r) => r.data),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  return <OrganizationSettings organization={data} />
}

function OrganizationSettings({ organization }: { organization: Organization }) {
  const { can, refresh } = useAuth()
  const queryClient = useQueryClient()
  const canManage = can('settings.manage')
  const { data: projectRoles = [] } = useProjectRoles()
  const { data: agents = [] } = useAiAgents()
  const [name, setName] = useState(organization.name)
  const [capacity, setCapacity] = useState(String(organization.settings?.week_capacity_hours ?? 40))
  const [currency, setCurrency] = useState(organization.settings?.default_currency ?? 'USD')

  const save = useMutation({
    mutationFn: () => api.patch('/organization', { name: name.trim(), settings: { week_capacity_hours: Number(capacity) || null, default_currency: currency.toUpperCase() } }),
    onSuccess: () => {
      toast.success('Organization settings saved')
      void queryClient.invalidateQueries({ queryKey: ['organization'] })
      void queryClient.invalidateQueries({ queryKey: ['workload'] })
      void refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const dirty = name !== organization.name || capacity !== String(organization.settings?.week_capacity_hours ?? 40) || currency !== (organization.settings?.default_currency ?? 'USD')

  return (
    <Page>
      <PageHeader breadcrumbs={[{ label: 'Administration', to: '/admin' }, { label: 'Organization' }]} title="Organization settings" meta={`${organization.members_count} active members · /${organization.slug}`} />
      <div className="space-y-4">
        <Card>
          <CardHeader title="General" />
          <CardBody className="space-y-3">
            <Field label="Organization name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} disabled={!canManage} />}</Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Weekly capacity per person" hint="Hours; used for workload and overload warnings.">
                {(id) => <Input id={id} type="number" min={1} max={80} value={capacity} onChange={(e) => setCapacity(e.target.value)} disabled={!canManage} />}
              </Field>
              <Field label="Default currency" hint="ISO code, e.g. USD, EUR, PHP.">
                {(id) => <Input id={id} value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} disabled={!canManage} className="uppercase" />}
              </Field>
            </div>
            {canManage && (
              <div className="flex justify-end">
                <Button variant="primary" size="sm" disabled={!dirty || !name.trim()} loading={save.isPending} onClick={() => save.mutate()}>
                  Save changes
                </Button>
              </div>
            )}
          </CardBody>
        </Card>

        {can('assistant.manage') && <AssistantPolicyCard />}

        <Card>
          <CardHeader title="Project roles" meta="assigned per project, on top of organization roles" />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {projectRoles.map((role) => (
              <li key={role.id} className="px-3 py-2">
                <p className="font-medium">{role.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">{role.permissions.join(', ') || 'No extra permissions'}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="AI agents" meta="separate identities; never counted as people" />
          {agents.length === 0 ? (
            <p className="px-3 py-4 text-sm text-slate-400">No AI agents configured.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {agents.map((agent) => (
                <li key={agent.id} className="flex items-center gap-3 px-3 py-2">
                  <Avatar name={agent.name} isAgent size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{agent.name}</p>
                    <p className="truncate text-xs text-slate-500">{agent.persona ?? agent.description}</p>
                  </div>
                  {agent.model && <span className="font-mono text-xs text-slate-500">{agent.model}</span>}
                  <Badge tone={agent.status === 'active' ? 'success' : 'neutral'}>{agent.status}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800">Agent credentials are stored as secret references and are never shown here.</p>
        </Card>
      </div>
    </Page>
  )
}

const MODULES = ['projects', 'tasks', 'requirements', 'issues', 'documents', 'notes', 'messages']
const FILE_TYPES = ['text/plain', 'text/markdown', 'text/csv', 'application/json', 'image/png', 'image/jpeg', 'image/webp', 'application/pdf']

type AssistantPolicy = {
  model: string
  max_output_tokens: number
  temperature: number
  system_instructions: string
  user_token_budget: number
  organization_token_budget: number
  enabled_modules: string[]
  allowed_file_types: string[]
  max_file_bytes: number
  retention_days: number
  configured: boolean
}

function AssistantPolicyCard() {
  const queryClient = useQueryClient()
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['assistant', 'policy'],
    queryFn: () => api.get<{ data: AssistantPolicy }>('/assistant/policy').then((r) => r.data),
  })
  const [form, setForm] = useState<AssistantPolicy | null>(null)
  const policy = form ?? data ?? null

  const save = useMutation({
    mutationFn: (body: AssistantPolicy) => api.put('/assistant/policy', {
      model: body.model,
      max_output_tokens: body.max_output_tokens,
      temperature: body.temperature,
      system_instructions: body.system_instructions,
      user_token_budget: body.user_token_budget,
      organization_token_budget: body.organization_token_budget,
      enabled_modules: body.enabled_modules,
      allowed_file_types: body.allowed_file_types,
      max_file_bytes: body.max_file_bytes,
      retention_days: body.retention_days,
    }),
    onSuccess: () => {
      toast.success('AI policy saved')
      void queryClient.invalidateQueries({ queryKey: ['assistant', 'policy'] })
      setForm(null)
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  return (
    <Card>
      <CardHeader title="AI assistant" meta={data ? (data.configured ? 'OpenAI key configured' : 'OpenAI key not configured') : 'Organization policy'} />
      <CardBody>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !policy ? <p className="text-sm text-slate-500">Loading policy…</p> : (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">{policy.configured ? 'The server key is configured. It is never shown or stored in organization settings.' : 'The server key is not configured. Chat stays unavailable until OPENAI_API_KEY is set.'}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Model">
                <Input value={policy.model} onChange={(event) => setForm({ ...policy, model: event.target.value })} />
              </Field>
              <Field label="Max output tokens">
                <Input type="number" value={policy.max_output_tokens} onChange={(event) => setForm({ ...policy, max_output_tokens: Number(event.target.value) })} />
              </Field>
              <Field label="Temperature">
                <Input type="number" step="0.1" value={policy.temperature} onChange={(event) => setForm({ ...policy, temperature: Number(event.target.value) })} />
              </Field>
              <Field label="Retention days">
                <Input type="number" value={policy.retention_days} onChange={(event) => setForm({ ...policy, retention_days: Number(event.target.value) })} />
              </Field>
              <Field label="Per-user token budget">
                <Input type="number" value={policy.user_token_budget} onChange={(event) => setForm({ ...policy, user_token_budget: Number(event.target.value) })} />
              </Field>
              <Field label="Organization token budget">
                <Input type="number" value={policy.organization_token_budget} onChange={(event) => setForm({ ...policy, organization_token_budget: Number(event.target.value) })} />
              </Field>
              <Field label="Max file size (bytes)">
                <Input type="number" value={policy.max_file_bytes} onChange={(event) => setForm({ ...policy, max_file_bytes: Number(event.target.value) })} />
              </Field>
            </div>
            <Field label="System instructions">
              <Textarea rows={3} value={policy.system_instructions} onChange={(event) => setForm({ ...policy, system_instructions: event.target.value })} />
            </Field>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Enabled modules</legend>
              <div className="flex flex-wrap gap-3 text-sm">
                {MODULES.map((module) => (
                  <label key={module} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={policy.enabled_modules.includes(module)}
                      onChange={(event) => setForm({
                        ...policy,
                        enabled_modules: event.target.checked ? [...policy.enabled_modules, module] : policy.enabled_modules.filter((item) => item !== module),
                      })}
                    />
                    {module}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Allowed file types</legend>
              <div className="flex flex-wrap gap-3 text-sm">
                {FILE_TYPES.map((type) => (
                  <label key={type} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={policy.allowed_file_types.includes(type)}
                      onChange={(event) => setForm({
                        ...policy,
                        allowed_file_types: event.target.checked ? [...policy.allowed_file_types, type] : policy.allowed_file_types.filter((item) => item !== type),
                      })}
                    />
                    {type}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex justify-end">
              <Button variant="primary" size="sm" disabled={!form} loading={save.isPending} onClick={() => policy && save.mutate(policy)}>Save AI policy</Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
