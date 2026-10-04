import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Workflow } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { AutomationRuleRow, Resource } from '@/lib/types'
import { humanize, timeAgo } from '@/lib/utils'

export function AutomationsPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['automation-rules'],
    queryFn: () => api.get<Resource<AutomationRuleRow[]>>('/automation-rules').then((r) => r.data),
  })
  const toggle = useMutation({
    mutationFn: (rule: AutomationRuleRow) => api.patch(`/automation-rules/${rule.id}`, { is_active: !rule.is_active }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['automation-rules'] })
      toast.success('Rule updated')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Page>
      <PageHeader title="Automations" meta="Rules run when something already recorded in the project changes. Completing a project still only offers a maintenance plan." />
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState icon={Workflow} title="No rules" />
        ) : (
          <Table>
            <thead><tr><Th>Rule</Th><Th>When</Th><Th>Latest run</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {data.map((rule) => (
                <Tr key={rule.id}>
                  <Td className="font-medium">{rule.name}</Td>
                  <Td>{humanize(rule.trigger_event)}</Td>
                  <Td>{rule.latest_run ? `${humanize(rule.latest_run.status)} · ${rule.latest_run.created_at ? timeAgo(rule.latest_run.created_at) : ''}` : '—'}</Td>
                  <Td><Badge tone={rule.is_active ? 'success' : 'neutral'}>{rule.is_active ? 'On' : 'Off'}</Badge></Td>
                  <Td className="text-right">{can('automations.manage') && <Button size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(rule)}>{rule.is_active ? 'Turn off' : 'Turn on'}</Button>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </Page>
  )
}
