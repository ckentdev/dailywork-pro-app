import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { useProjectOptions } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import { parseMoney } from '@/lib/money'
import type { MaintenancePlan, Resource } from '@/lib/types'
import { formatDate, formatMoney, humanize } from '@/lib/utils'

export function MaintenancePage({ projectId, offer, onOffered }: { projectId?: number; offer?: boolean; onOffered?: () => void }) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(Boolean(offer))
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['maintenance-plans', projectId ?? 'all'],
    queryFn: () => api.get<Resource<MaintenancePlan[]>>('/maintenance-plans', projectId ? { project_id: projectId } : undefined).then((r) => r.data),
  })
  const renew = useMutation({
    mutationFn: (id: number) => api.post(`/maintenance-plans/${id}/renew`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['maintenance-plans'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Plan renewed')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Page>
      {!projectId && <PageHeader title="Maintenance" meta="Plans and renewal dates. Completing a project offers a plan; it does not create one." actions={can('maintenance.manage') && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Plan</Button>} />}
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState icon={Wrench} title="No maintenance plans" />
        ) : (
          <Table>
            <thead><tr><Th>Project</Th><Th>Tier</Th><Th>Status</Th><Th>Renews</Th><Th className="text-right">Monthly</Th><Th /></tr></thead>
            <tbody>
              {data.map((plan) => (
                <Tr key={plan.id}>
                  <Td>{plan.project ? <Link to={`/projects/${plan.project.id}`} className="hover:underline">{plan.project.name}</Link> : '—'}</Td>
                  <Td>{humanize(plan.tier)}</Td>
                  <Td><Badge tone={plan.status === 'active' ? 'success' : 'neutral'}>{humanize(plan.status)}</Badge></Td>
                  <Td>{formatDate(plan.renewal_date)}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(plan.monthly_fee, plan.currency)}</Td>
                  <Td className="text-right">{can('maintenance.manage') && plan.status === 'active' && <Button size="sm" disabled={renew.isPending} onClick={() => renew.mutate(plan.id)}>Renew</Button>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && (
        <PlanDialog
          projectId={projectId}
          onClose={() => { setCreating(false); onOffered?.() }}
        />
      )}
    </Page>
  )
}

export function PlanDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: projects = [] } = useProjectOptions(!projectId)
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const [tier, setTier] = useState('standard')
  const [fee, setFee] = useState('')
  const [hours, setHours] = useState('8')
  const [renewal, setRenewal] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/maintenance-plans', {
      project_id: Number(project),
      tier,
      monthly_fee: parseMoney(fee) ?? 0,
      sla_response_hours: hours ? Number(hours) : null,
      renewal_date: renewal || null,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['maintenance-plans'] })
      void queryClient.invalidateQueries({ queryKey: ['project'] })
      toast.success('Maintenance plan created')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Maintenance plan" description="This starts support for the project. It is not created automatically." footer={<Button variant="primary" disabled={!project || save.isPending} onClick={() => save.mutate()}>Create plan</Button>}>
      <div className="space-y-3">
        {!projectId && (
          <Field label="Project">
            <Select value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">Choose a project</option>
              {projects.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Tier">
          <Select value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="basic">Basic</option>
            <option value="standard">Standard</option>
            <option value="premium">Premium</option>
            <option value="custom">Custom</option>
          </Select>
        </Field>
        <Field label="Monthly fee"><MoneyInput value={fee} onChange={setFee} /></Field>
        <Field label="Response time (hours)" optional><Input inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
        <Field label="Renewal date" optional><Input type="date" value={renewal} onChange={(e) => setRenewal(e.target.value)} /></Field>
      </div>
    </Dialog>
  )
}
