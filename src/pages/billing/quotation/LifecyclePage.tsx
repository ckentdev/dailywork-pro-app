import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { useAssistant } from '@/components/assistant/assistant'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { formatMoney } from '@/lib/utils'
import { QuotationFrame } from './QuotationFrame'
import { loadLatestQuote, rememberLatest, type QuoteSnapshot } from './session'

const ORDER = [
  'new', 'discovery', 'scope_defined', 'estimating', 'pricing_calculated', 'ai_analysis', 'internal_review',
  'draft', 'pending_approval', 'approved', 'sent', 'customer_review', 'negotiation', 'accepted', 'contracted',
  'in_delivery', 'completed', 'closed',
]

interface Stage {
  label: string
  owner: string
  needs: string
}

interface Pricing {
  direct: number
  overhead: number
  risk_reserve: number
  adjusted_cost: number
  minimum_price: number
  target_price: number
  premium_price: number
  discount: number
  final_price: number
  gross_profit: number
  gross_margin: number
  effective_markup: number
  tax: number
  customer_total: number
  currency: string
  minimum_margin: number
  below_minimum: boolean
  recurring?: number
}

interface QuoteCase {
  id: number
  key: string
  title: string
  customer_name: string
  contact_name: string | null
  request_source: string | null
  request_date: string | null
  offering: string | null
  requirements: string | null
  requested_delivery: string | null
  estimated_budget: number | null
  currency: string
  assigned_name: string | null
  notes: string | null
  status: string
  stage: Stage
  scope: string | null
  deliverables: string | null
  exclusions: string | null
  assumptions: string | null
  dependencies: string | null
  acceptance_criteria: string | null
  constraints: string | null
  open_questions: string | null
  pricing: Pricing | null
  previous_pricing: Pricing | null
  milestones: { label: string; percent: number; amount: number; status: string }[]
  risk: { reserve: number; used: number; remaining: number; overrun: number }
  revision_reason: string | null
  proposal_id: number | null
  contract_id: number | null
  final_price: number | null
  is_current: boolean
  revision: number
  parent_id: number | null
  valid_until: string | null
  sent_to: string | null
  delivery_method: string | null
  accepted_by_name: string | null
  acceptance_method: string | null
  accepted_amount: number | null
  outcome: string | null
  actions: { status: string; label: string }[]
  can_price: boolean
  can_revise: boolean
  can_change: boolean
  can_track_risk: boolean
  revisions: { id: number; key: string; revision: number; status: string; is_current: boolean; final_price: number | null }[]
  events: { id: number; from_status: string | null; to_status: string; note: string | null; user: string | null; created_at: string }[]
}

const LOCKED = ['sent', 'customer_review', 'negotiation', 'on_hold', 'accepted', 'rejected', 'expired', 'withdrawn', 'contracted', 'in_delivery', 'completed', 'closed']

function tone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (['accepted', 'approved', 'completed', 'contracted'].includes(status)) return 'success'
  if (['rejected', 'expired', 'withdrawn'].includes(status)) return 'danger'
  if (['pending_approval', 'negotiation', 'internal_review', 'on_hold'].includes(status)) return 'warning'
  return 'neutral'
}

function percent(ratio: number) {
  return `${Math.round(ratio * 10000) / 100}%`
}

export function QuotationLifecyclePage() {
  const { quotationId } = useParams()
  if (quotationId) return <QuotationCase quotationId={quotationId} />
  return <QuotationList />
}

function QuotationList() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['quotations'],
    queryFn: () => api.get<{ data: QuoteCase[] }>('/quotations'),
  })
  const [title, setTitle] = useState('')
  const [customer, setCustomer] = useState('')
  const [source, setSource] = useState('email')
  const [requirements, setRequirements] = useState('')
  const [budget, setBudget] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = data?.data ?? []

  async function openInquiry() {
    setBusy(true)
    try {
      const response = await api.post<{ data: QuoteCase }>('/quotations', {
        title: title.trim(),
        customer_name: customer.trim(),
        request_source: source,
        requirements: requirements.trim() || undefined,
        estimated_budget: budget.trim() === '' ? undefined : Number(budget),
        request_date: new Date().toISOString().slice(0, 10),
      })
      await queryClient.invalidateQueries({ queryKey: ['quotations'] })
      navigate(`/billing/quote/lifecycle/${response.data.id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <QuotationFrame title="Lifecycle" meta="Capture the request, price it in the Calculator, approve it, then keep every later change as a revision.">
      <Card>
        <CardHeader className="min-h-0 px-3 py-2" title="New inquiry" meta="New" />
        <CardBody className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="What they asked for">
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} />
          </Field>
          <Field label="Customer">
            <Input value={customer} onChange={(event) => setCustomer(event.target.value)} maxLength={160} />
          </Field>
          <Field label="Source">
            <Select value={source} onChange={(event) => setSource(event.target.value)}>
              {['email', 'phone', 'meeting', 'website', 'referral', 'proposal request', 'existing customer'].map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
          <Field label="Estimated budget" optional>
            <Input inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} />
          </Field>
          <Field label="Initial requirements" optional className="sm:col-span-2 lg:col-span-4">
            <Textarea value={requirements} onChange={(event) => setRequirements(event.target.value)} rows={2} />
          </Field>
          <div>
            <Button type="button" variant="primary" loading={busy} disabled={busy || title.trim() === '' || customer.trim() === ''} onClick={() => void openInquiry()}>Open inquiry</Button>
          </div>
        </CardBody>
      </Card>

      <Card className="mt-3">
        <CardHeader className="min-h-0 px-3 py-2" title="Current quotations" />
        <CardBody className="p-0">
          {isLoading ? <p className="p-3 text-body-md text-text-muted">Loading quotations.</p> : rows.length === 0 ? (
            <EmptyState title="No quotations yet" hint="An inquiry is the start. Pricing happens in the Calculator after the scope is defined." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Quotation</Th>
                  <Th>Customer</Th>
                  <Th>Stage</Th>
                  <Th className="text-right">Price</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <Td>
                      <Link to={`/billing/quote/lifecycle/${row.id}`} className="font-semibold hover:underline">{row.key}</Link>
                      <p className="text-body-md text-text-muted">{row.title}</p>
                    </Td>
                    <Td>{row.customer_name}</Td>
                    <Td><Badge tone={tone(row.status)}>{row.stage.label}</Badge></Td>
                    <Td className="text-right tabular-nums">{row.final_price === null ? '—' : formatMoney(row.final_price, row.currency)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>
    </QuotationFrame>
  )
}

function QuotationCase({ quotationId }: { quotationId: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { can, session } = useAuth()
  const assistant = useAssistant()
  const userId = session?.user.id
  const { data, isLoading } = useQuery({
    queryKey: ['quotation', quotationId],
    queryFn: () => api.get<{ data: QuoteCase }>(`/quotations/${quotationId}`),
  })
  const quote = data?.data
  const [draft, setDraft] = useState<(QuoteCase & { id: number }) | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [delivery, setDelivery] = useState('email')
  const [acceptedBy, setAcceptedBy] = useState('')
  const [acceptanceMethod, setAcceptanceMethod] = useState('email')
  const [outcome, setOutcome] = useState('won')
  const [reason, setReason] = useState('')
  const [changeTitle, setChangeTitle] = useState('')
  const [changeNeeds, setChangeNeeds] = useState('')
  const [riskUsed, setRiskUsed] = useState('')
  const [busy, setBusy] = useState(false)

  if (quote && draft?.id !== quote.id) {
    setDraft(quote)
    setRiskUsed(String(quote.risk.used || ''))
    setPending(null)
  }

  async function refresh(next?: QuoteCase) {
    if (next) {
      queryClient.setQueryData(['quotation', quotationId], { data: next })
      setDraft(next)
    }
    await queryClient.invalidateQueries({ queryKey: ['quotations'] })
    await queryClient.invalidateQueries({ queryKey: ['quotation', quotationId] })
  }

  async function saveDetails() {
    if (!draft) return
    setBusy(true)
    try {
      const response = await api.patch<{ data: QuoteCase }>(`/quotations/${quotationId}`, {
        title: draft.title,
        customer_name: draft.customer_name,
        contact_name: draft.contact_name,
        request_source: draft.request_source,
        offering: draft.offering,
        requirements: draft.requirements,
        estimated_budget: draft.estimated_budget,
        assigned_name: draft.assigned_name,
        notes: draft.notes,
        scope: draft.scope,
        deliverables: draft.deliverables,
        exclusions: draft.exclusions,
        assumptions: draft.assumptions,
        dependencies: draft.dependencies,
        acceptance_criteria: draft.acceptance_criteria,
        constraints: draft.constraints,
        open_questions: draft.open_questions,
      })
      await refresh(response.data)
      toast.success('Quotation details saved.')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function advance(status: string) {
    setBusy(true)
    try {
      const response = await api.post<{ data: QuoteCase }>(`/quotations/${quotationId}/advance`, {
        status,
        note: note.trim() || undefined,
        sent_to: sentTo.trim() || undefined,
        delivery_method: delivery,
        accepted_by: acceptedBy.trim() || undefined,
        acceptance_method: acceptanceMethod,
        outcome: status === 'closed' ? outcome : undefined,
        scope: draft?.scope,
      })
      setPending(null)
      setNote('')
      await refresh(response.data)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function attachLatest() {
    const stored = loadLatestQuote(userId)
    if (!stored) {
      toast.error('Calculate a price first. This page will attach that result and will not invent one.')
      navigate(`/billing/quote/calculator?quotation=${quotationId}`)
      return
    }
    await sendPrice(stored)
  }

  async function sendPrice(snapshot: QuoteSnapshot) {
    setBusy(true)
    try {
      const response = await api.post<{ data: QuoteCase }>(`/quotations/${quotationId}/pricing`, {
        direct: snapshot.direct,
        overhead: snapshot.overhead,
        risk_reserve: snapshot.riskReserve,
        adjusted_cost: snapshot.adjustedCost,
        minimum_price: snapshot.minimumPrice,
        target_price: snapshot.targetPrice,
        premium_price: snapshot.premiumPrice,
        discount: snapshot.discount,
        final_price: snapshot.finalPrice,
        gross_profit: snapshot.grossProfit,
        gross_margin: snapshot.finalMargin,
        effective_markup: snapshot.effectiveMarkup,
        tax: snapshot.tax,
        customer_total: snapshot.customerTotal,
        currency: snapshot.currency,
        minimum_margin: snapshot.minimumMargin,
        below_minimum: snapshot.belowMinimum,
        recurring: snapshot.maintenanceAmount,
        payments: snapshot.payments,
      })
      await refresh(response.data)
      toast.success('Calculator result attached. This is the official price.')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function focusAgent() {
    if (!quote?.pricing) {
      toast.error('Attach a calculator result first. The agent explains that price and does not invent one.')
      return
    }
    const pricing = quote.pricing
    assistant.open({
      prompt: 'Explain this quotation. Use only the figures below. Do not invent a new price.',
      quote: [
        `${quote.key} ${quote.title}`,
        `Customer: ${quote.customer_name}`,
        quote.scope ? `Scope: ${quote.scope}` : '',
        `Direct cost ${formatMoney(pricing.direct, quote.currency)}`,
        `Overhead ${formatMoney(pricing.overhead, quote.currency)}`,
        `Risk reserve ${formatMoney(pricing.risk_reserve, quote.currency)}`,
        `Adjusted cost ${formatMoney(pricing.adjusted_cost, quote.currency)}`,
        `Final price ${formatMoney(pricing.final_price, quote.currency)}`,
        `Tax ${formatMoney(pricing.tax, quote.currency)}`,
        `Customer total ${formatMoney(pricing.customer_total, quote.currency)}`,
        `Gross margin ${percent(pricing.gross_margin)}`,
        'These figures are the official calculator price.',
      ].filter(Boolean).join('\n'),
    })
  }

  function explain() {
    if (!quote?.pricing) {
      navigate('/billing/quote/assistant')
      return
    }
    const pricing = quote.pricing
    rememberLatest(userId, {
      id: `quotation-${quote.id}`,
      savedAt: new Date().toISOString(),
      title: quote.title,
      scope: quote.scope ?? '',
      currency: quote.currency,
      direct: pricing.direct,
      overhead: pricing.overhead,
      riskReserve: pricing.risk_reserve,
      riskBase: pricing.direct + pricing.overhead,
      adjustedCost: pricing.adjusted_cost,
      pricingMethod: 'margin',
      targetMargin: pricing.gross_margin,
      targetMarkup: pricing.effective_markup,
      minimumMargin: pricing.minimum_margin,
      grossMargin: pricing.gross_margin,
      effectiveMarkup: pricing.effective_markup,
      targetRaw: pricing.target_price,
      minimumPrice: pricing.minimum_price,
      targetPrice: pricing.target_price,
      premiumPrice: pricing.premium_price,
      discount: pricing.discount,
      finalPrice: pricing.final_price,
      grossProfit: pricing.gross_profit,
      originalMargin: pricing.gross_margin,
      finalMargin: pricing.gross_margin,
      marginReduction: 0,
      taxPercent: 0,
      tax: pricing.tax,
      customerTotal: pricing.customer_total,
      belowMinimum: pricing.below_minimum,
      riskLevel: 'Recorded on the quotation',
      riskPercent: 0,
      recommendedRiskLevel: 'Recorded on the quotation',
      recommendedRiskPercent: 0,
      riskOverridden: false,
      riskExplanation: 'The reserve shown here was stored from the Calculator. Tracking use during delivery does not change the agreed price.',
      reason: `${quote.key} is priced at ${formatMoney(pricing.final_price, quote.currency)} from an adjusted cost of ${formatMoney(pricing.adjusted_cost, quote.currency)}.`,
      exclusions: quote.exclusions ? [quote.exclusions] : [],
      payments: quote.milestones.map((row) => ({ label: row.label, percent: row.percent, amount: row.amount })),
      maintenanceText: 'Recurring amount stored with the calculation.',
      maintenanceAmount: pricing.recurring ?? 0,
      budget: quote.estimated_budget ? {
        budget: quote.estimated_budget,
        full: pricing.final_price,
        gap: Math.max(0, pricing.final_price - quote.estimated_budget),
        phaseOne: quote.estimated_budget,
        phaseTwo: Math.max(0, pricing.final_price - quote.estimated_budget),
        managedInitial: quote.estimated_budget,
        managedMonthly: pricing.recurring ?? 0,
      } : null,
      alternatives: [],
      approach: quote.scope ?? '',
      illustration: [],
    })
    navigate('/billing/quote/assistant')
  }

  async function revise() {
    setBusy(true)
    try {
      const response = await api.post<{ data: QuoteCase }>(`/quotations/${quotationId}/revisions`, { reason: reason.trim() })
      setReason('')
      toast.success('Revision opened. The previous version is unchanged.')
      navigate(`/billing/quote/lifecycle/${response.data.id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function openChange() {
    setBusy(true)
    try {
      const response = await api.post<{ data: QuoteCase }>(`/quotations/${quotationId}/change-requests`, {
        title: changeTitle.trim(),
        requirements: changeNeeds.trim(),
      })
      toast.success('Change request opened. The agreed quotation is unchanged.')
      navigate(`/billing/quote/lifecycle/${response.data.id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function saveRisk() {
    setBusy(true)
    try {
      const response = await api.post<{ data: QuoteCase }>(`/quotations/${quotationId}/risk`, { risk_used: Number(riskUsed) || 0 })
      await refresh(response.data)
      toast.success('Risk use recorded. The agreed price is unchanged.')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function createProposal() {
    if (!quote?.pricing) return
    setBusy(true)
    try {
      const money = quote.currency
      const body = [
        `<h1>${escapeHtml(quote.title)}</h1>`,
        `<p>${escapeHtml(quote.scope || quote.requirements || '')}</p>`,
        quote.deliverables ? `<h2>Deliverables</h2><p>${escapeHtml(quote.deliverables)}</p>` : '',
        quote.exclusions ? `<h2>Not included</h2><p>${escapeHtml(quote.exclusions)}</p>` : '',
        quote.assumptions ? `<h2>Assumptions</h2><p>${escapeHtml(quote.assumptions)}</p>` : '',
        `<h2>Price</h2><p><strong>${escapeHtml(formatMoney(quote.pricing.final_price, money))}</strong></p>`,
        quote.pricing.tax > 0 ? `<p>Tax ${escapeHtml(formatMoney(quote.pricing.tax, money))}. Customer total ${escapeHtml(formatMoney(quote.pricing.customer_total, money))}.</p>` : '',
      ].join('')
      const created = await api.post<{ data: { id: number } }>('/proposals', {
        title: quote.title,
        currency: money,
        body,
        items: [{ description: quote.title, quantity: 1, unit_price: quote.pricing.final_price }],
      })
      const response = await api.patch<{ data: QuoteCase }>(`/quotations/${quotationId}`, { proposal_id: created.data.id })
      await refresh(response.data)
      toast.success('Customer draft created. Internal cost and the risk reserve stay off it.')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  if (isLoading || !quote || !draft) {
    return <QuotationFrame title="Lifecycle" meta="Loading this quotation."><p className="text-body-md text-text-muted">Loading.</p></QuotationFrame>
  }

  const editable = quote.is_current && !LOCKED.includes(quote.status)
  const money = quote.currency
  const set = (key: keyof QuoteCase, value: string) => setDraft({ ...draft, [key]: value })

  return (
    <QuotationFrame title="Lifecycle" meta={`${quote.key} · ${quote.stage.owner} owns this stage. ${quote.stage.needs}`}>
      <div className="mb-3 flex flex-wrap gap-2">
        {ORDER.map((status) => (
          <span key={status} className={status === quote.status ? 'text-body-md font-semibold text-accent' : 'text-body-md text-text-muted'}>
            {quote.stage && status === quote.status ? quote.stage.label : status.replaceAll('_', ' ')}
          </span>
        ))}
      </div>

      <Card>
        <CardHeader className="min-h-0 px-3 py-2" title={quote.key} meta={quote.title} actions={<Badge tone={tone(quote.status)}>{quote.stage.label}</Badge>} />
        <CardBody className="grid gap-3 p-3">
          {!quote.is_current && <p className="text-body-md">This revision is history. Open the current revision to continue.</p>}
          <div className="flex flex-wrap gap-2">
            {quote.actions.map((action) => (
              <Button key={action.status} type="button" size="sm" variant={pending === action.status ? 'primary' : 'secondary'} onClick={() => setPending(action.status)}>{action.label}</Button>
            ))}
          </div>
          {pending && (
            <div className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
              <Field label="Note" optional className="sm:col-span-2">
                <Input value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
              {pending === 'sent' && (
                <>
                  <Field label="Recipient"><Input value={sentTo} onChange={(event) => setSentTo(event.target.value)} /></Field>
                  <Field label="Delivery">
                    <Select value={delivery} onChange={(event) => setDelivery(event.target.value)}>
                      {['email', 'pdf', 'portal', 'print', 'presentation'].map((item) => <option key={item} value={item}>{item}</option>)}
                    </Select>
                  </Field>
                </>
              )}
              {pending === 'accepted' && (
                <>
                  <Field label="Accepted by"><Input value={acceptedBy} onChange={(event) => setAcceptedBy(event.target.value)} /></Field>
                  <Field label="Method">
                    <Select value={acceptanceMethod} onChange={(event) => setAcceptanceMethod(event.target.value)}>
                      {['email', 'signed copy', 'portal', 'purchase order'].map((item) => <option key={item} value={item}>{item}</option>)}
                    </Select>
                  </Field>
                  <p className="text-body-md sm:col-span-2">The accepted amount is the calculator’s final price{quote.pricing ? `, ${formatMoney(quote.pricing.final_price, money)}` : ''}.</p>
                </>
              )}
              {pending === 'closed' && (
                <Field label="Outcome">
                  <Select value={outcome} onChange={(event) => setOutcome(event.target.value)}>
                    {['won', 'lost', 'expired', 'withdrawn', 'cancelled', 'completed', 'renewed'].map((item) => <option key={item} value={item}>{item}</option>)}
                  </Select>
                </Field>
              )}
              <div className="sm:col-span-2">
                <Button type="button" variant="primary" loading={busy} disabled={busy} onClick={() => void advance(pending)}>Move to {pending.replaceAll('_', ' ')}</Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader className="min-h-0 px-3 py-2" title="Request and scope" actions={editable ? <Button type="button" size="sm" loading={busy} disabled={busy} onClick={() => void saveDetails()}>Save</Button> : undefined} />
          <CardBody className="grid gap-3 p-3">
            <Field label="Title"><Input value={draft.title} disabled={!editable} onChange={(event) => set('title', event.target.value)} /></Field>
            <Field label="Customer"><Input value={draft.customer_name} disabled={!editable} onChange={(event) => set('customer_name', event.target.value)} /></Field>
            <Field label="Scope"><Textarea value={draft.scope ?? ''} disabled={!editable} onChange={(event) => set('scope', event.target.value)} rows={3} /></Field>
            <Field label="Exclusions"><Textarea value={draft.exclusions ?? ''} disabled={!editable} onChange={(event) => set('exclusions', event.target.value)} rows={2} /></Field>
            <Field label="Assumptions"><Textarea value={draft.assumptions ?? ''} disabled={!editable} onChange={(event) => set('assumptions', event.target.value)} rows={2} /></Field>
            <Field label="Open questions"><Textarea value={draft.open_questions ?? ''} disabled={!editable} onChange={(event) => set('open_questions', event.target.value)} rows={2} /></Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="min-h-0 px-3 py-2" title="Official price" meta="From the Calculator" />
          <CardBody className="grid gap-3 p-3">
            {quote.pricing ? (
              <dl className="grid grid-cols-2 gap-2">
                {([
                  ['Direct cost', quote.pricing.direct],
                  ['Overhead', quote.pricing.overhead],
                  ['Risk reserve', quote.pricing.risk_reserve],
                  ['Adjusted cost', quote.pricing.adjusted_cost],
                  ['Target price', quote.pricing.target_price],
                  ['Final price', quote.pricing.final_price],
                  ['Tax', quote.pricing.tax],
                  ['Customer total', quote.pricing.customer_total],
                ] as const).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-body-md text-text-muted">{label}</dt>
                    <dd className="text-base font-semibold tabular-nums">{formatMoney(value, money)}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className="text-body-md">No calculator result is attached. The lifecycle does not invent a price.</p>}
            {quote.previous_pricing && (
              <p className="text-body-md">Previous version {formatMoney(quote.previous_pricing.final_price, money)}. This version {quote.pricing ? formatMoney(quote.pricing.final_price, money) : 'is not priced yet'}.</p>
            )}
            <p className="text-body-md">Gross margin {quote.pricing ? percent(quote.pricing.gross_margin) : '—'}. {quote.pricing?.below_minimum ? 'Below the minimum margin.' : ''}</p>
            <div className="flex flex-wrap gap-2">
              {quote.can_price && <Button type="button" size="sm" variant="primary" onClick={() => navigate(`/billing/quote/calculator?quotation=${quote.id}`)}>Calculate</Button>}
              {quote.can_price && <Button type="button" size="sm" loading={busy} disabled={busy} onClick={() => void attachLatest()}>Attach latest calculation</Button>}
              {quote.pricing && can('assistant.use') && <Button type="button" size="sm" variant="primary" onClick={focusAgent}>Focus the agent</Button>}
              {quote.pricing && <Button type="button" size="sm" onClick={explain}>Explain in AI Assistant</Button>}
              {quote.pricing && can('billing.create') && editable && (
                <Button type="button" size="sm" loading={busy} disabled={busy} onClick={() => void createProposal()}>Create customer draft</Button>
              )}
              {quote.proposal_id && <Button asChild size="sm"><Link to={`/billing/proposals/${quote.proposal_id}`}>Open draft</Link></Button>}
            </div>
            <p className="text-body-md text-text-muted">The customer draft leaves out internal cost, overhead, the risk reserve, and the negotiation floor.</p>
          </CardBody>
        </Card>
      </div>

      {quote.can_revise && (
        <Card className="mt-3">
          <CardHeader className="min-h-0 px-3 py-2" title="Revision" meta="The sent version stays unchanged" />
          <CardBody className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <Field label="Reason"><Input value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
            <Button type="button" variant="primary" loading={busy} disabled={busy || reason.trim() === ''} onClick={() => void revise()}>Open revision</Button>
          </CardBody>
        </Card>
      )}

      {quote.can_change && (
        <Card className="mt-3">
          <CardHeader className="min-h-0 px-3 py-2" title="Change request" meta="New work is a new quotation" />
          <CardBody className="grid gap-3 p-3">
            <Field label="Requested work"><Input value={changeTitle} onChange={(event) => setChangeTitle(event.target.value)} /></Field>
            <Field label="What changed"><Textarea value={changeNeeds} onChange={(event) => setChangeNeeds(event.target.value)} rows={2} /></Field>
            <div><Button type="button" loading={busy} disabled={busy || changeTitle.trim() === '' || changeNeeds.trim() === ''} onClick={() => void openChange()}>Open change request</Button></div>
          </CardBody>
        </Card>
      )}

      {quote.can_track_risk && (
        <Card className="mt-3">
          <CardHeader className="min-h-0 px-3 py-2" title="Risk during delivery" meta="Internal" />
          <CardBody className="grid gap-3 p-3 sm:grid-cols-4">
            <div><p className="text-body-md text-text-muted">Reserve</p><p className="text-base font-semibold tabular-nums">{formatMoney(quote.risk.reserve, money)}</p></div>
            <div><p className="text-body-md text-text-muted">Remaining</p><p className="text-base font-semibold tabular-nums">{formatMoney(quote.risk.remaining, money)}</p></div>
            <div><p className="text-body-md text-text-muted">Overrun</p><p className="text-base font-semibold tabular-nums">{formatMoney(quote.risk.overrun, money)}</p></div>
            <Field label="Used">
              <Input inputMode="decimal" value={riskUsed} onChange={(event) => setRiskUsed(event.target.value)} />
            </Field>
            <div className="sm:col-span-4"><Button type="button" size="sm" loading={busy} disabled={busy} onClick={() => void saveRisk()}>Record risk use</Button></div>
            <p className="text-body-md text-text-muted sm:col-span-4">Agreed price {quote.pricing ? formatMoney(quote.pricing.final_price, money) : '—'} stays in place.</p>
          </CardBody>
        </Card>
      )}

      {quote.revisions.length > 1 && (
        <Card className="mt-3">
          <CardHeader className="min-h-0 px-3 py-2" title="Revisions" />
          <CardBody className="grid gap-2 p-3">
            {quote.revisions.map((row) => (
              <Link key={row.id} to={`/billing/quote/lifecycle/${row.id}`} className="text-body-md hover:underline">
                {row.key} · {row.status.replaceAll('_', ' ')} · {row.final_price === null ? 'Not priced' : formatMoney(row.final_price, money)}{row.is_current ? ' · current' : ''}
              </Link>
            ))}
          </CardBody>
        </Card>
      )}

      <Card className="mt-3">
        <CardHeader className="min-h-0 px-3 py-2" title="History" />
        <CardBody className="grid gap-2 p-3">
          {quote.events.map((event) => (
            <p key={event.id} className="text-body-md">
              <span className="font-semibold">{event.to_status.replaceAll('_', ' ')}</span>
              {event.note ? ` — ${event.note}` : ''}
              <span className="text-text-muted"> {event.user ?? ''}</span>
            </p>
          ))}
        </CardBody>
      </Card>
    </QuotationFrame>
  )
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
