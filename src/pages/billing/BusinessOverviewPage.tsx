import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Page, PageHeader } from '@/components/ui/page'
import { api } from '@/lib/api'
import type { Contract, Expense, Invoice, LedgerSummary, MaintenancePlan, Proposal, Resource } from '@/lib/types'
import { formatDate, formatMoney, humanize } from '@/lib/utils'

interface QuoteRow {
  id: number
  key: string
  title: string
  customer_name: string
  status: string
  currency: string
  final_price: number | null
  stage: { label: string }
}

function tone(status: string): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  if (status === 'paid' || status === 'accepted' || status === 'active' || status === 'completed') return 'success'
  if (status === 'overdue' || status === 'declined' || status === 'rejected') return 'danger'
  if (status === 'sent' || status === 'partially_paid' || status === 'in_delivery') return 'info'
  return 'neutral'
}

export function BusinessOverviewPage() {
  const { can, session } = useAuth()
  const internal = !session?.is_external
  const invoices = useQuery({
    queryKey: ['invoices', 'all'],
    queryFn: () => api.get<Resource<Invoice[]>>('/invoices').then((response) => response.data),
  })
  const proposals = useQuery({
    queryKey: ['proposals', 'all'],
    queryFn: () => api.get<Resource<Proposal[]>>('/proposals').then((response) => response.data),
  })
  const contracts = useQuery({
    queryKey: ['contracts', 'all'],
    queryFn: () => api.get<Resource<Contract[]>>('/contracts').then((response) => response.data),
  })
  const expenses = useQuery({
    queryKey: ['expenses', 'all'],
    enabled: internal,
    queryFn: () => api.get<Resource<Expense[]>>('/expenses').then((response) => response.data),
  })
  const plans = useQuery({
    queryKey: ['maintenance-plans', 'all'],
    enabled: can('maintenance.view'),
    queryFn: () => api.get<Resource<MaintenancePlan[]>>('/maintenance-plans').then((response) => response.data),
  })
  const ledger = useQuery({
    queryKey: ['ledger', 'overview'],
    enabled: internal && can('billing.view'),
    queryFn: () => api.get<{ summary: LedgerSummary }>('/ledger').then((response) => response.summary),
  })
  const quotations = useQuery({
    queryKey: ['quotations'],
    enabled: internal,
    queryFn: () => api.get<{ data: QuoteRow[] }>('/quotations').then((response) => response.data),
  })

  if (invoices.isLoading || proposals.isLoading || contracts.isLoading) return <PageLoader />
  if (invoices.error || proposals.error || contracts.error || !invoices.data || !proposals.data || !contracts.data) {
    return <ErrorState error={invoices.error ?? proposals.error ?? contracts.error} onRetry={() => { void invoices.refetch(); void proposals.refetch(); void contracts.refetch() }} />
  }

  const openInvoices = invoices.data.filter((invoice) => !['paid', 'void', 'cancelled'].includes(invoice.status))
  const draftProposals = proposals.data.filter((proposal) => proposal.status === 'draft')
  const activeContracts = contracts.data.filter((contract) => contract.status === 'active')
  const stats = [
    { label: 'Open invoices', value: openInvoices.length, to: '/billing' },
    { label: 'Draft proposals', value: draftProposals.length, to: '/billing?tab=proposals' },
    { label: 'Active contracts', value: activeContracts.length, to: '/billing?tab=contracts' },
    ...(internal ? [{ label: 'Expenses', value: expenses.data?.length ?? 0, to: '/billing?tab=expenses' }] : []),
    ...(ledger.data ? [{ label: 'Net income', value: formatMoney(ledger.data.net, ledger.data.currency), to: '/billing/income' }] : []),
    ...(can('maintenance.view') ? [{ label: 'Maintenance plans', value: plans.data?.length ?? 0, to: '/maintenance' }] : []),
    ...(internal ? [{ label: 'Quotations', value: quotations.data?.length ?? 0, to: '/billing/quote' }] : []),
  ]

  return (
    <Page className="py-3 md:py-4">
      <PageHeader title="Business & Maintenance" meta="Invoices, proposals, contracts, and the work that follows them." />
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {stats.map((stat) => (
          <Link key={stat.label} to={stat.to} className="rounded-md border border-border bg-surface p-3 hover:bg-surface-hover">
            <p className="text-body-sm text-text-muted">{stat.label}</p>
            <p className="text-base font-semibold tabular-nums">{stat.value}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <RecentCard title="Invoices" to="/billing" empty="No invoices yet." rows={invoices.data.slice(0, 5).map((invoice) => ({
            key: invoice.id,
            to: `/billing/invoices/${invoice.id}`,
            title: invoice.key,
            detail: invoice.client?.name ?? invoice.project?.name ?? 'No client',
            status: invoice.status,
            amount: formatMoney(invoice.total, invoice.currency),
          }))} />
          <RecentCard title="Proposals" to="/billing?tab=proposals" empty="No proposals yet." rows={proposals.data.slice(0, 5).map((proposal) => ({
            key: proposal.id,
            to: `/billing/proposals/${proposal.id}`,
            title: proposal.key,
            detail: proposal.title,
            status: proposal.status,
            amount: formatMoney(proposal.total, proposal.currency),
          }))} />
          <RecentCard title="Contracts" to="/billing?tab=contracts" className="lg:grow" empty="No contracts yet." rows={contracts.data.slice(0, 5).map((contract) => ({
            key: contract.id,
            to: `/billing/contracts/${contract.id}`,
            title: contract.title,
            detail: contract.client?.name ?? contract.project?.name ?? 'No client',
            status: contract.status,
            amount: formatMoney(contract.value, contract.currency),
          }))} />
        </div>
        <div className="grid gap-3 self-start">
          {internal && (
            <RecentCard title="Quotations" to="/billing/quote" empty="No quotations yet. An inquiry starts in the quotation lifecycle." rows={(quotations.data ?? []).slice(0, 5).map((quote) => ({
              key: quote.id,
              to: `/billing/quote/lifecycle/${quote.id}`,
              title: quote.key,
              detail: quote.customer_name,
              status: quote.stage?.label ?? quote.status,
              amount: quote.final_price === null ? '—' : formatMoney(quote.final_price, quote.currency),
            }))} />
          )}
          {can('maintenance.view') && (
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Maintenance" actions={<Link to="/maintenance" className="text-body-sm text-text-muted hover:text-text">Open</Link>} />
              <CardBody className="p-0">
                {(plans.data ?? []).length === 0 ? <p className="p-3 text-body-sm text-text-muted">No maintenance plans.</p> : (
                  <ul>
                    {(plans.data ?? []).slice(0, 5).map((plan) => (
                      <li key={plan.id} className="border-t border-border px-3 py-2 first:border-t-0">
                        <p className="text-label-md">{plan.project?.name ?? humanize(plan.tier)}</p>
                        <p className="text-body-sm text-text-muted">Renews {formatDate(plan.renewal_date)} · {formatMoney(plan.monthly_fee, plan.currency)} / month</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          )}
          {internal && (
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Templates" />
              <CardBody className="grid gap-2 p-3">
                <Link to="/billing/templates" className="text-body-sm hover:underline">Invoice templates</Link>
                <Link to="/billing/templates/proposals" className="text-body-sm hover:underline">Proposal templates</Link>
                <Link to="/billing/templates/contracts" className="text-body-sm hover:underline">Contract templates</Link>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </Page>
  )
}

function RecentCard({ title, to, empty, rows, className }: {
  title: string
  to: string
  empty: string
  className?: string
  rows: { key: number; to: string; title: string; detail: string; status: string; amount: string }[]
}) {
  return (
    <Card className={className}>
      <CardHeader className="min-h-0 px-3 py-2" title={title} actions={<Link to={to} className="text-body-sm text-text-muted hover:text-text">Open</Link>} />
      <CardBody className="p-0">
        {rows.length === 0 ? <p className="p-3 text-body-sm text-text-muted">{empty}</p> : (
          <ul>
            {rows.map((row) => (
              <li key={row.key} className="border-t border-border first:border-t-0">
                <Link to={row.to} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2 hover:bg-surface-hover">
                  <span className="min-w-0">
                    <span className="block truncate text-label-md">{row.title}</span>
                    <span className="block truncate text-body-sm text-text-muted">{row.detail}</span>
                  </span>
                  <span className="text-right">
                    <Badge tone={tone(row.status)}>{humanize(row.status)}</Badge>
                    <span className="mt-1 block text-base font-semibold tabular-nums">{row.amount}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
