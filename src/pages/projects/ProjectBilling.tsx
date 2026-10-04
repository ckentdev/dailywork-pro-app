import { useQuery } from '@tanstack/react-query'
import { Card, CardBody } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/feedback'
import { api } from '@/lib/api'
import type { BillingSummary, Resource } from '@/lib/types'
import { formatMoney } from '@/lib/utils'
import { BillingPage } from '@/pages/billing/BillingPage'
import { useProject } from './ProjectLayout'

export function ProjectBilling() {
  const { project } = useProject()
  const summary = useQuery({
    queryKey: ['billing-summary', project.id],
    queryFn: () => api.get<Resource<BillingSummary>>(`/projects/${project.id}/billing`).then((r) => r.data),
    enabled: Boolean(project.abilities['billing.view']),
  })

  return (
    <div className="space-y-4">
      {summary.error ? <ErrorState error={summary.error} onRetry={() => void summary.refetch()} /> : summary.data && (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {([
            ['Contract value', summary.data.value],
            ['Invoiced', summary.data.invoiced],
            ['Paid', summary.data.paid],
            ['Outstanding', summary.data.outstanding],
            ['Expenses', summary.data.expenses],
            ['Profit', summary.data.profit],
          ] as const).map(([label, value]) => (
            <Card key={label}><CardBody><p className="text-xs text-slate-500">{label}</p><p className="text-base font-semibold tabular-nums">{formatMoney(value, summary.data.currency)}</p></CardBody></Card>
          ))}
        </div>
      )}
      <BillingPage projectId={project.id} />
    </div>
  )
}
