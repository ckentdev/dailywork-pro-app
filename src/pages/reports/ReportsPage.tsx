import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Card, CardHeader, Stat } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Page, PageHeader } from '@/components/ui/page'
import { api } from '@/lib/api'
import type { OrgReport, Resource } from '@/lib/types'
import { formatBytes, formatDate, formatMoney } from '@/lib/utils'

export function ReportsPage() {
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['reports'],
    queryFn: () => api.get<Resource<OrgReport>>('/reports').then((r) => r.data),
  })

  return (
    <Page>
      <PageHeader title="Reports" meta="Delivery, billing, maintenance, and income across the work you can see." actions={<Link to="/time/reports" className="text-sm text-slate-500 hover:underline">Time reports</Link>} />
      {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <PageLoader /> : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Delivery" />
            <div className="grid grid-cols-2 gap-3 p-3">
              <Stat label="Open requirements" value={data.delivery.open_requirements} />
              <Stat label="Open tasks" value={data.delivery.open_tasks} />
              <Stat label="Open bugs" value={data.delivery.open_bugs} />
              <Stat label="Failed tests" value={data.delivery.failed_tests} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Billing" />
            {data.billing ? (
              <div className="grid grid-cols-2 gap-3 p-3">
                <Stat label="Invoiced" value={formatMoney(data.billing.invoiced, data.billing.currency)} />
                <Stat label="Paid" value={formatMoney(data.billing.paid, data.billing.currency)} />
                <Stat label="Outstanding" value={formatMoney(data.billing.outstanding, data.billing.currency)} />
                <Stat label="Expenses" value={formatMoney(data.billing.expenses, data.billing.currency)} />
                <Stat label="Profit" value={formatMoney(data.billing.profit, data.billing.currency)} />
              </div>
            ) : <p className="px-3 py-6 text-sm text-slate-500">Billing figures stay with people who can view billing.</p>}
          </Card>
          {data.ledger && (
            <Card>
              <CardHeader
                title="Income"
                meta={data.ledger.financial_year_start && data.ledger.financial_year_end
                  ? `${formatDate(data.ledger.financial_year_start, { month: 'short', day: 'numeric', year: 'numeric' })} – ${formatDate(data.ledger.financial_year_end, { month: 'short', day: 'numeric', year: 'numeric' })}`
                  : undefined}
                actions={<Link to="/billing/income" className="text-body-sm text-text-muted hover:underline">Open ledger</Link>}
              />
              <div className="grid grid-cols-2 gap-3 p-3">
                <Stat label="Income" value={formatMoney(data.ledger.income, data.ledger.currency)} />
                <Stat label="Expenses" value={formatMoney(data.ledger.expenses, data.ledger.currency)} />
                <Stat label="Net income" value={formatMoney(data.ledger.net, data.ledger.currency)} />
                {typeof data.ledger.tax_percent === 'number' && (
                  <Stat label={data.ledger.tax_name || 'Tax'} value={`${data.ledger.tax_percent}%`} hint={data.ledger.prices_include_tax ? 'Prices include tax. Totals stay the recorded amounts.' : 'Totals stay the recorded amounts.'} />
                )}
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Maintenance" />
            <div className="grid grid-cols-2 gap-3 p-3">
              <Stat label="Renewals due" value={data.maintenance.renewals_due} />
              <Stat label="Tickets past SLA" value={data.maintenance.tickets_past_sla} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Files" meta="Stored documents and assets" />
            <div className="grid grid-cols-2 gap-3 p-3">
              <Stat label="Files" value={data.files?.count ?? 0} />
              <Stat label="Storage" value={formatBytes(data.files?.bytes ?? 0)} />
            </div>
          </Card>
          <Card>
            <CardHeader title="AI usage" meta="Requests and tokens for this organization" />
            <div className="grid grid-cols-2 gap-3 p-3">
              <Stat label="Requests" value={data.assistant?.requests ?? 0} />
              <Stat label="Input tokens" value={data.assistant?.input_tokens ?? 0} />
              <Stat label="Output tokens" value={data.assistant?.output_tokens ?? 0} />
              <Stat label="Estimated cost" value={formatMoney(data.assistant?.estimated_cost ?? 0)} />
            </div>
          </Card>
        </div>
      )}
    </Page>
  )
}
