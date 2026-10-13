import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Download, Eye, MoreHorizontal, Plus, Printer, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Attachments } from '@/components/files/Attachments'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { DropdownMenu, MenuItem } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { moneyDraft, moneyPlaceholder, parseMoney, sanitizeMoneyInput } from '@/lib/money'
import type { Invoice, LineItem, Resource, Tone } from '@/lib/types'
import { cn, formatDate, formatMoney, humanize } from '@/lib/utils'
import { CURRENCIES, discountCaption, downloadInvoice, invoiceMath, InvoiceSheet, roundMoney, type DiscountKind, type InvoiceView } from '@/pages/billing/invoice-document'

const panelHeader = 'min-h-0 px-3 py-2'
const lineGrid = 'grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_6.5rem_5.5rem] sm:items-center'

type EditorLine = { key: string; id: number | null; description: string; quantity: string; price: string }
type ItemPayload = { id?: number; description: string; quantity: number; unit_price: number }
type Editor = {
  invoiceId: number
  token: number
  lines: EditorLine[]
  due: string
  tax: string
  notes: string
  currency: string
  discountKind: DiscountKind
  discountValue: string
  discountLabel: string
}

function blankLine(): EditorLine {
  return { key: crypto.randomUUID(), id: null, description: '', quantity: '1', price: '' }
}

function toLines(items: LineItem[] | null | undefined): EditorLine[] {
  const lines = (items ?? []).map((item) => ({
    key: `saved-${item.id}`,
    id: item.id,
    description: item.description,
    quantity: String(Number(item.quantity)),
    price: moneyDraft(Number(item.unit_price)),
  }))
  return lines.length > 0 ? lines : [blankLine()]
}

function readDiscount(raw: string, kind: DiscountKind): number {
  if (raw.trim() === '') return 0
  if (kind === 'amount') return parseMoney(raw) ?? Number.NaN
  const value = Number(raw)
  return Number.isFinite(value) ? value : Number.NaN
}

function lineNumbers(line: EditorLine) {
  const quantity = Number(line.quantity)
  const parsed = line.price.trim() === '' ? 0 : parseMoney(line.price)
  if (parsed === null || !Number.isFinite(quantity) || quantity < 0 || parsed < 0) return null
  const price = parsed
  return { quantity, price }
}

function isBlank(line: EditorLine) {
  return !line.id && !line.description.trim() && !line.price.trim() && (line.quantity === '1' || !line.quantity.trim())
}

function savable(lines: EditorLine[]): ItemPayload[] | null {
  const items: ItemPayload[] = []
  for (const line of lines) {
    if (isBlank(line)) continue
    const numbers = lineNumbers(line)
    const description = line.description.trim()
    if (!description || !numbers) return null
    items.push({ ...(line.id ? { id: line.id } : {}), description, quantity: numbers.quantity, unit_price: numbers.price })
  }
  return items
}

function lineAmount(line: EditorLine) {
  const numbers = lineNumbers(line)
  if (!numbers || !line.description.trim()) return numbers ? roundMoney(numbers.quantity * numbers.price) : null
  return roundMoney(numbers.quantity * numbers.price)
}

function statusTone(status: string): Tone {
  if (status === 'paid') return 'success'
  if (status === 'overdue') return 'danger'
  if (status === 'sent' || status === 'partially_paid') return 'info'
  return 'neutral'
}

export function InvoicePage() {
  const { invoiceId } = useParams()
  const id = Number(invoiceId)
  const { can } = useAuth()
  const session = useSession()
  const internal = !session.is_external
  const queryClient = useQueryClient()
  const [paying, setPaying] = useState(false)
  const [preview, setPreview] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [resetToken, setResetToken] = useState(0)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [lineState, setLineState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const lineTimer = useRef<number | undefined>(undefined)
  const detailTimer = useRef<number | undefined>(undefined)
  const lineSeq = useRef(0)
  const detailSeq = useRef(0)
  const linesRef = useRef<EditorLine[]>([])
  useEffect(() => () => {
    window.clearTimeout(lineTimer.current)
    window.clearTimeout(detailTimer.current)
  }, [id])
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => api.get<Resource<Invoice>>(`/invoices/${id}`).then((r) => r.data),
  })

  const editable = Boolean(data && internal && data.status === 'draft' && can('billing.edit'))
  if (data && editable && (!editor || editor.invoiceId !== data.id || editor.token !== resetToken)) {
    setEditor({
      invoiceId: data.id,
      token: resetToken,
      lines: toLines(data.items),
      due: data.due_date ?? '',
      tax: String(Number(data.tax_percent ?? 0)),
      notes: data.notes ?? '',
      currency: data.currency || 'PHP',
      discountKind: data.discount_kind ?? 'none',
      discountValue: data.discount_kind === 'amount' ? moneyDraft(Number(data.discount_value ?? 0)) : String(Number(data.discount_value ?? 0)),
      discountLabel: data.discount_label || (data.discount_kind === 'amount' ? 'Less' : 'Discount'),
    })
  }

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['invoice', id] })
    void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['billing-summary'] })
  }

  const saveLines = useMutation({
    mutationFn: ({ items }: { items: ItemPayload[]; seq: number; snapshot: EditorLine[] }) => api.patch<Resource<Invoice>>(`/invoices/${id}`, { items }),
    onSuccess: (body, variables) => {
      if (variables.seq !== lineSeq.current) return
      queryClient.setQueryData(['invoice', id], body.data)
      const saved = body.data.items ?? []
      setEditor((current) => {
        if (!current) return current
        let cursor = 0
        const lines = current.lines.map((line) => {
          const sent = variables.snapshot[cursor]
          if (!sent || sent.key !== line.key) return line
          const match = saved[cursor]
          cursor += 1
          return match ? { ...line, id: match.id } : line
        })
        linesRef.current = lines
        return { ...current, lines }
      })
      setLineState('saved')
      void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    },
    onError: (e, variables) => {
      if (variables.seq !== lineSeq.current) return
      setLineState('error')
      toast.error(errorMessage(e))
    },
  })

  const saveDetails = useMutation({
    mutationFn: ({ body }: { body: Record<string, unknown>; seq: number }) =>
      api.patch<Resource<Invoice>>(`/invoices/${id}`, body),
    onSuccess: (body, variables) => {
      if (variables.seq !== detailSeq.current) return
      queryClient.setQueryData(['invoice', id], body.data)
    },
    onError: (e, variables) => {
      if (variables.seq !== detailSeq.current) return
      toast.error(errorMessage(e))
    },
  })

  const queueLines = (lines: EditorLine[], delay = 350) => {
    linesRef.current = lines
    window.clearTimeout(lineTimer.current)
    lineTimer.current = window.setTimeout(() => {
      const items = savable(linesRef.current)
      if (!items) return
      const seq = ++lineSeq.current
      setLineState('saving')
      saveLines.mutate({ items, seq, snapshot: linesRef.current.filter((line) => !isBlank(line) && line.description.trim() && lineNumbers(line)) })
    }, delay)
  }

  const queueDetails = (next: Editor, delay = 400) => {
    window.clearTimeout(detailTimer.current)
    detailTimer.current = window.setTimeout(() => {
      const tax = next.tax.trim() === '' ? 0 : Number(next.tax)
      const discountValue = readDiscount(next.discountValue, next.discountKind)
      if (!Number.isFinite(tax) || tax < 0 || tax > 100) return
      if (!Number.isFinite(discountValue) || discountValue < 0 || (next.discountKind === 'percent' && discountValue > 100)) return
      const seq = ++detailSeq.current
      saveDetails.mutate({
        seq,
        body: {
          due_date: next.due || null,
          tax_percent: tax,
          notes: next.notes.trim() || null,
          currency: next.currency,
          discount_kind: next.discountKind,
          discount_value: discountValue,
          discount_label: next.discountKind === 'none' ? null : next.discountLabel.trim() || (next.discountKind === 'amount' ? 'Less' : 'Discount'),
        },
      })
    }, delay)
  }

  const send = useMutation({
    mutationFn: async () => {
      window.clearTimeout(lineTimer.current)
      window.clearTimeout(detailTimer.current)
      const items = savable(editor?.lines ?? [])
      if (!items?.length) throw new Error('Add at least one line before sending.')
      const tax = editor?.tax.trim() === '' ? 0 : Number(editor?.tax)
      const discountValue = editor ? readDiscount(editor.discountValue, editor.discountKind) : Number.NaN
      if (!Number.isFinite(tax) || tax < 0 || tax > 100) throw new Error('Tax must be between 0 and 100.')
      if (!editor || !Number.isFinite(discountValue) || discountValue < 0 || (editor.discountKind === 'percent' && discountValue > 100)) throw new Error('Check the discount or less amount.')
      await api.patch(`/invoices/${id}`, {
        items,
        due_date: editor.due || null,
        tax_percent: tax,
        notes: editor.notes.trim() || null,
        currency: editor.currency,
        discount_kind: editor.discountKind,
        discount_value: discountValue,
        discount_label: editor.discountKind === 'none' ? null : editor.discountLabel.trim() || (editor.discountKind === 'amount' ? 'Less' : 'Discount'),
      })
      return api.post(`/invoices/${id}/send`)
    },
    onSuccess: () => { toast.success('Invoice sent'); refresh() },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const cancel = useMutation({
    mutationFn: () => api.post(`/invoices/${id}/cancel`),
    onSuccess: () => { toast.success('Invoice cancelled'); setCancelling(false); refresh() },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const lines = editable && editor ? editor.lines : toLines(data.items).filter((line) => line.id)
  const currency = editable && editor ? editor.currency : data.currency
  const taxPercent = editable && editor ? (editor.tax.trim() === '' ? 0 : Number(editor.tax)) : Number(data.tax_percent ?? 0)
  const discountKind: DiscountKind = editable && editor ? editor.discountKind : (data.discount_kind ?? 'none')
  const discountValue = editable && editor ? readDiscount(editor.discountValue, editor.discountKind) : Number(data.discount_value ?? 0)
  const discountLabel = discountCaption(discountKind, editable && editor ? editor.discountLabel : (data.discount_label ?? ''), discountValue)
  const subtotal = roundMoney(lines.reduce((sum, line) => sum + (lineAmount(line) ?? 0), 0))
  const math = invoiceMath(subtotal, taxPercent, discountKind, discountValue)
  const discount = editable ? math.discount : Number(data.discount ?? 0)
  const taxValue = editable ? math.tax : Number(data.tax)
  const total = editable ? math.total : Number(data.total)
  const paid = Number(data.amount_paid)
  const balance = roundMoney(total - paid)
  const money = (amount: string | number) => formatMoney(amount, currency)
  const previewView: InvoiceView = {
    key: data.key,
    status: data.status,
    currency,
    issueDate: data.issue_date,
    dueDate: editable && editor ? editor.due || null : data.due_date,
    orgName: session.current_organization?.name ?? 'Dailywork',
    clientName: data.client?.name ?? null,
    clientAddress: data.client?.address ?? null,
    projectName: data.project?.name ?? null,
    lines: lines.filter((line) => line.description.trim()).map((line) => ({
      description: line.description,
      quantity: line.quantity,
      price: Number(line.price || 0),
      amount: lineAmount(line) ?? 0,
    })),
    subtotal: editable ? subtotal : Number(data.subtotal),
    discount,
    discountLabel,
    taxPercent: Number.isFinite(taxPercent) ? taxPercent : 0,
    tax: taxValue,
    total,
    paid,
    balance,
    notes: editable && editor ? editor.notes.trim() || null : data.notes,
  }
  const ready = (savable(lines)?.length ?? 0) > 0
  const canCancel = internal && can('billing.edit') && ['draft', 'sent', 'overdue', 'partially_paid'].includes(data.status)

  const changeLine = (key: string, patch: Partial<EditorLine>) => {
    if (!editor) return
    const next = editor.lines.map((line) => line.key === key ? { ...line, ...patch } : line)
    setEditor({ ...editor, lines: next })
    queueLines(next)
  }

  const addLine = () => {
    if (!editor) return
    const line = blankLine()
    const next = [...editor.lines, line]
    linesRef.current = next
    setFocusKey(line.key)
    setEditor({ ...editor, lines: next })
  }

  const removeLine = (key: string) => {
    if (!editor) return
    const next = editor.lines.filter((line) => line.key !== key)
    const lines = next.length > 0 ? next : [blankLine()]
    setEditor({ ...editor, lines })
    queueLines(lines, 0)
  }

  const duplicateLine = (key: string) => {
    if (!editor) return
    const source = editor.lines.find((line) => line.key === key)
    if (!source) return
    const copy = { ...source, key: crypto.randomUUID(), id: null }
    const index = editor.lines.findIndex((line) => line.key === key)
    const next = [...editor.lines.slice(0, index + 1), copy, ...editor.lines.slice(index + 1)]
    setFocusKey(copy.key)
    setEditor({ ...editor, lines: next })
    queueLines(next, 0)
  }

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        breadcrumbs={[{ label: 'Billing', to: '/billing' }, { label: data.key }]}
        title={<span className="flex items-center gap-2">{data.key} <Badge tone={statusTone(data.status)}>{humanize(data.status)}</Badge></span>}
        meta={data.project ? <><Link to={`/projects/${data.project.id}`} className="hover:text-text">{data.project.name}</Link>{data.client ? ` · ${data.client.name}` : ''}</> : data.client?.name ?? 'No project'}
        actions={
          <>
            <Button size="sm" onClick={() => setPreview(true)}><Eye /> Preview</Button>
            <Button size="sm" onClick={() => { setPreview(true); window.setTimeout(() => window.print(), 150) }}><Printer /> Print</Button>
            <Button size="sm" onClick={() => downloadInvoice(previewView)}><Download /> Download</Button>
            {internal && (
            <>
              {editable && data.project && <Button size="sm" onClick={() => setCollecting(true)}>Collect time</Button>}
              {data.status === 'draft' && can('billing.approve') && <Button size="sm" variant="primary" disabled={!ready || send.isPending} onClick={() => send.mutate()}>Send</Button>}
              {['sent', 'partially_paid', 'overdue'].includes(data.status) && can('billing.create') && <Button size="sm" variant="primary" onClick={() => setPaying(true)}>Record payment</Button>}
              {canCancel && (
                <DropdownMenu
                  trigger={<Button size="icon" aria-label="Invoice actions"><MoreHorizontal /></Button>}
                >
                  <MenuItem danger onSelect={() => setCancelling(true)}>Cancel invoice</MenuItem>
                </DropdownMenu>
              )}
            </>
            )}
          </>
        }
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="flex flex-col gap-3 lg:col-span-2">
          <Card className="flex grow flex-col">
            <CardHeader
              className={panelHeader}
              title="Lines"
              meta={lines.filter((line) => line.description.trim()).length || undefined}
              actions={
                <div className="flex items-center gap-2">
                  {editable && <span className="text-xs text-text-muted">{lineState === 'saving' ? 'Saving' : lineState === 'saved' ? 'Saved' : lineState === 'error' ? 'Not saved' : ''}</span>}
                  {editable && <Button size="sm" onClick={addLine}><Plus /> Add line</Button>}
                </div>
              }
            />
            <div className={cn(lineGrid, 'hidden border-b border-border px-3 py-1.5 text-xs text-text-muted sm:grid')}>
              <span>Description</span>
              <span>Qty</span>
              <span>Price</span>
              <span className="text-right">Amount</span>
              <span className="sr-only">Actions</span>
            </div>
            {lines.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-text-muted">No lines.</p>
            ) : (
            <div className="divide-y divide-border">
              {lines.map((line, index) => {
                const amount = line.description.trim() ? lineAmount(line) : null
                const numbers = lineNumbers(line)
                return (
                  <div key={line.key} className={cn(lineGrid, 'px-3 py-2')}>
                    {editable ? (
                      <Input
                        value={line.description}
                        onChange={(event) => changeLine(line.key, { description: event.target.value })}
                        placeholder="Description"
                        aria-label="Description"
                        autoFocus={focusKey === line.key}
                      />
                    ) : (
                      <p className="text-sm">{line.description}</p>
                    )}
                    {editable ? (
                      <Input inputMode="decimal" value={line.quantity} aria-invalid={numbers === null} onChange={(event) => changeLine(line.key, { quantity: event.target.value })} aria-label="Quantity" />
                    ) : (
                      <p className="text-right text-sm tabular-nums sm:text-left">{line.quantity}</p>
                    )}
                    {editable ? (
                      <Input
                        inputMode="decimal"
                        value={line.price}
                        placeholder={moneyPlaceholder()}
                        aria-invalid={numbers === null}
                        aria-label="Price"
                        onChange={(event) => changeLine(line.key, { price: sanitizeMoneyInput(event.target.value) })}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && index === lines.length - 1) {
                            event.preventDefault()
                            addLine()
                          }
                        }}
                      />
                    ) : (
                      <p className="text-right text-sm tabular-nums sm:text-left">{money(line.price)}</p>
                    )}
                    <p className="text-right text-sm font-medium tabular-nums">{amount === null ? '—' : money(amount)}</p>
                    {editable ? (
                      <div className="flex justify-end gap-1">
                        <Button size="icon" onClick={() => duplicateLine(line.key)} aria-label="Duplicate line"><Copy /></Button>
                        <Button size="icon" onClick={() => removeLine(line.key)} aria-label="Remove line"><Trash2 /></Button>
                      </div>
                    ) : <span />}
                  </div>
                )
              })}
            </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-3 self-start">
          <Card>
            <CardHeader className={panelHeader} title="Summary" />
            <div className="divide-y divide-border">
              <SummaryRow label="Subtotal" value={money(editable ? subtotal : data.subtotal)} />
              {(discountKind !== 'none' || discount > 0) && <SummaryRow label={discountLabel} value={discount > 0 ? `−${money(discount)}` : money(0)} />}
              <SummaryRow
                label={editable && editor ? (
                  <span className="flex items-center gap-2">
                    Tax
                    <Input className="w-16" inputMode="decimal" value={editor.tax} aria-label="Tax percent" onChange={(event) => {
                      const next = { ...editor, tax: event.target.value }
                      setEditor(next)
                      queueDetails(next)
                    }} />
                    <span>%</span>
                  </span>
                ) : `Tax ${Number(data.tax_percent ?? 0)}%`}
                value={money(taxValue)}
              />
              <SummaryRow label="Total" value={money(total)} strong />
              <SummaryRow label="Paid" value={money(paid)} strong={false} />
              <SummaryRow label="Balance" value={money(balance)} strong />
            </div>
          </Card>

          <Card>
            <CardHeader className={panelHeader} title="Details" meta={data.due_date ? `Due ${formatDate(data.due_date)}` : undefined} />
            <div className="space-y-3 p-3">
              {editable && editor ? (
                <>
                  <Field label="Currency">
                    <Select value={editor.currency} onChange={(event) => {
                      const next = { ...editor, currency: event.target.value }
                      setEditor(next)
                      queueDetails(next)
                    }}>
                      {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
                    </Select>
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Discount or less">
                      <Select value={editor.discountKind} onChange={(event) => {
                        const discountKind = event.target.value as DiscountKind
                        const discountLabel = editor.discountLabel === 'Discount' || editor.discountLabel === 'Less' || !editor.discountLabel.trim()
                          ? (discountKind === 'amount' ? 'Less' : 'Discount')
                          : editor.discountLabel
                        const next = { ...editor, discountKind, discountLabel }
                        setEditor(next)
                        queueDetails(next)
                      }}>
                        <option value="none">None</option>
                        <option value="percent">Discount %</option>
                        <option value="amount">Less</option>
                      </Select>
                    </Field>
                    <Field label={editor.discountKind === 'percent' ? 'Percent' : 'Amount'} optional>
                      <Input inputMode="decimal" value={editor.discountValue} disabled={editor.discountKind === 'none'} placeholder={editor.discountKind === 'amount' ? moneyPlaceholder() : '0'} aria-label="Discount value" onChange={(event) => {
                        const discountValue = editor.discountKind === 'amount' ? sanitizeMoneyInput(event.target.value) : event.target.value
                        const next = { ...editor, discountValue }
                        setEditor(next)
                        queueDetails(next)
                      }} />
                    </Field>
                    <Field label="Label" optional>
                      <Input value={editor.discountLabel} disabled={editor.discountKind === 'none'} aria-label="Discount label" onChange={(event) => {
                        const next = { ...editor, discountLabel: event.target.value }
                        setEditor(next)
                        queueDetails(next)
                      }} />
                    </Field>
                  </div>
                  <Field label="Due date" optional>
                    <Input type="date" value={editor.due} onChange={(event) => {
                      const next = { ...editor, due: event.target.value }
                      setEditor(next)
                      queueDetails(next)
                    }} />
                  </Field>
                  <Field label="Notes" optional>
                    <Textarea value={editor.notes} rows={4} placeholder="Payment terms, what this invoice covers…" aria-label="Notes" onChange={(event) => {
                      const next = { ...editor, notes: event.target.value }
                      setEditor(next)
                      queueDetails(next)
                    }} />
                  </Field>
                </>
              ) : (
                <>
                  <p className="text-sm"><span className="text-text-muted">Currency </span>{data.currency}</p>
                  <p className="text-sm"><span className="text-text-muted">Due </span>{formatDate(data.due_date)}</p>
                  {data.notes && <p className="text-sm whitespace-pre-wrap">{data.notes}</p>}
                </>
              )}
            </div>
          </Card>

          {(data.payments ?? []).length > 0 && (
            <Card>
              <CardHeader className={panelHeader} title="Payments" meta={data.payments?.length} />
              <ul className="divide-y divide-border">
                {data.payments?.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block">{formatDate(payment.paid_at)}</span>
                      <span className="block truncate text-xs text-text-muted">{[payment.method, payment.reference].filter(Boolean).join(' · ') || 'Payment'}</span>
                    </span>
                    <span className="font-medium tabular-nums">{money(payment.amount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {internal && <Attachments type="invoice" id={data.id} />}
        </div>
      </div>

      <Dialog
        open={preview}
        onOpenChange={setPreview}
        title="Invoice preview"
        size="lg"
        footer={
          <>
            <Button onClick={() => downloadInvoice(previewView)}><Download /> Download</Button>
            <Button variant="primary" onClick={() => window.print()}><Printer /> Print</Button>
          </>
        }
      >
        <InvoiceSheet view={previewView} />
      </Dialog>
      {collecting && (
        <CollectDialog
          invoiceId={id}
          onClose={() => setCollecting(false)}
          onDone={(invoice) => {
            window.clearTimeout(lineTimer.current)
            lineSeq.current += 1
            queryClient.setQueryData(['invoice', id], invoice)
            setResetToken((token) => token + 1)
            void queryClient.invalidateQueries({ queryKey: ['invoices'] })
          }}
        />
      )}
      {paying && <PaymentDialog invoiceId={id} balance={balance} onClose={() => setPaying(false)} onDone={refresh} />}
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title="Cancel invoice"
        description="Collected time on this invoice can be billed again."
        confirmLabel="Cancel invoice"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      />
    </Page>
  )
}

function SummaryRow({ label, value, strong = false }: { label: ReactNode; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <div className={strong ? 'text-sm font-medium' : 'text-sm text-text-muted'}>{label}</div>
      <p className={strong ? 'text-base font-semibold tabular-nums' : 'text-sm tabular-nums'}>{value}</p>
    </div>
  )
}

function CollectDialog({ invoiceId, onClose, onDone }: { invoiceId: number; onClose: () => void; onDone: (invoice: Invoice) => void }) {
  const [rate, setRate] = useState('')
  const save = useMutation({
    mutationFn: () => {
      const parsed = parseMoney(rate)
      return api.post<{ data: Invoice }>(`/invoices/${invoiceId}/collect`, parsed === null ? {} : { rate: parsed })
    },
    onSuccess: (body) => { toast.success('Unbilled time added'); onDone(body.data); onClose() },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Collect unbilled time" description="Finished billable time that is not already on an invoice." footer={<Button variant="primary" disabled={save.isPending} onClick={() => save.mutate()}>Add lines</Button>}>
      <Field label="Hourly rate" optional hint="Used when the project has no rate.">
        <MoneyInput value={rate} onChange={setRate} />
      </Field>
    </Dialog>
  )
}

function PaymentDialog({ invoiceId, balance, onClose, onDone }: { invoiceId: number; balance: number; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(moneyDraft(Math.max(balance, 0)))
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [method, setMethod] = useState('bank')
  const [reference, setReference] = useState('')
  const save = useMutation({
    mutationFn: () => api.post(`/invoices/${invoiceId}/payments`, { amount: parseMoney(amount), paid_at: date, method, reference: reference || null }),
    onSuccess: () => { toast.success('Payment recorded'); onDone(); onClose() },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Record payment" description="This records money received. It does not charge a card." footer={<Button variant="primary" disabled={(parseMoney(amount) ?? 0) <= 0 || save.isPending} onClick={() => save.mutate()}>Record</Button>}>
      <div className="space-y-3">
        <Field label="Amount"><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Method" optional><Input value={method} onChange={(e) => setMethod(e.target.value)} /></Field>
        <Field label="Reference" optional><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      </div>
    </Dialog>
  )
}
