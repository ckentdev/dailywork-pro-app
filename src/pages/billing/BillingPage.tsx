import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Receipt, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/auth/AuthProvider'
import { Attachments } from '@/components/files/Attachments'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { useProjectOptions } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import { moneyDraft, moneyPlaceholder, parseMoney, sanitizeMoneyInput } from '@/lib/money'
import type { Contract, DocumentTemplate, Expense, Invoice, InvoiceTemplate, Proposal, Resource } from '@/lib/types'
import { formatDate, formatMoney, humanize } from '@/lib/utils'
import { CURRENCIES, type DiscountKind } from '@/pages/billing/invoice-document'

type Tab = 'invoices' | 'proposals' | 'contracts' | 'expenses'

export function BillingPage({ projectId }: { projectId?: number }) {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'invoices'
  const internal = !session.is_external
  const options: { value: Tab; label: string }[] = [
    { value: 'invoices', label: 'Invoices' },
    { value: 'proposals', label: 'Proposals' },
    { value: 'contracts', label: 'Contracts' },
    ...(internal ? [{ value: 'expenses' as const, label: 'Expenses' }] : []),
  ]
  const current = options.some((option) => option.value === tab) ? tab : 'invoices'

  const body = (
    <>
      <Toolbar>
        <Segmented value={current} onChange={(value) => setParams(value === 'invoices' ? {} : { tab: value })} options={options} />
      </Toolbar>
      {current === 'invoices' && <InvoiceList projectId={projectId} />}
      {current === 'proposals' && <ProposalList projectId={projectId} />}
      {current === 'contracts' && <ContractList projectId={projectId} />}
      {current === 'expenses' && internal && <ExpenseList projectId={projectId} />}
    </>
  )

  if (projectId) return body

  return (
    <Page>
      <PageHeader title="Billing" meta="Proposals, contracts, invoices and recorded payments. Cards are never charged here." />
      {body}
    </Page>
  )
}

function statusTone(status: string): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  if (status === 'paid' || status === 'accepted' || status === 'active') return 'success'
  if (status === 'overdue' || status === 'declined') return 'danger'
  if (status === 'sent' || status === 'partially_paid') return 'info'
  return 'neutral'
}

function InvoiceList({ projectId }: { projectId?: number }) {
  const internal = !useSession().is_external
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['invoices', projectId ?? 'all'],
    queryFn: () => api.get<Resource<Invoice[]>>('/invoices', projectId ? { project_id: projectId } : undefined).then((r) => r.data),
  })

  return (
    <Card>
      {internal && (
        <div className="flex justify-end border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Invoice</Button>
        </div>
      )}
      {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
        <EmptyState icon={Receipt} title="No invoices" hint="Draft an invoice, then collect unbilled time." />
      ) : (
        <Table>
          <thead><tr><Th>Invoice</Th><Th>Project</Th><Th>Status</Th><Th>Due</Th><Th className="text-right">Total</Th><Th className="text-right">Paid</Th></tr></thead>
          <tbody>
            {data.map((invoice) => (
              <Tr key={invoice.id} onClick={() => navigate(`/billing/invoices/${invoice.id}`)}>
                <Td><Link to={`/billing/invoices/${invoice.id}`} className="font-medium hover:underline">{invoice.key}</Link></Td>
                <Td>{invoice.project?.name ?? '—'}</Td>
                <Td><Badge tone={statusTone(invoice.status)}>{humanize(invoice.status)}</Badge></Td>
                <Td>{formatDate(invoice.due_date)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(invoice.total, invoice.currency)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(invoice.amount_paid, invoice.currency)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {creating && <InvoiceDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </Card>
  )
}

function ProposalList({ projectId }: { projectId?: number }) {
  const navigate = useNavigate()
  const internal = !useSession().is_external
  const [creating, setCreating] = useState(false)
  const [filesFor, setFilesFor] = useState<number | null>(null)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['proposals', projectId ?? 'all'],
    queryFn: () => api.get<Resource<Proposal[]>>('/proposals', projectId ? { project_id: projectId } : undefined).then((r) => r.data),
  })

  return (
    <Card>
      {internal && (
        <div className="flex justify-end border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Proposal</Button>
        </div>
      )}
      {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
        <EmptyState title="No proposals" />
      ) : (
        <Table>
          <thead><tr><Th>Proposal</Th><Th>Project</Th><Th>Status</Th><Th className="text-right">Total</Th>{internal && <Th />}</tr></thead>
          <tbody>
            {data.map((proposal) => (
              <Tr key={proposal.id} onClick={() => navigate(`/billing/proposals/${proposal.id}`)}>
                <Td>
                  <span className="font-medium">{proposal.key}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{proposal.title}</span>
                </Td>
                <Td>{proposal.project?.name ?? '—'}</Td>
                <Td><Badge tone={statusTone(proposal.status)}>{humanize(proposal.status)}</Badge></Td>
                <Td className="text-right tabular-nums">{formatMoney(proposal.total, proposal.currency)}</Td>
                {internal && <Td className="text-right"><Button size="sm" onClick={(event) => { event.stopPropagation(); setFilesFor(filesFor === proposal.id ? null : proposal.id) }}>Files</Button></Td>}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {internal && filesFor !== null && <div className="border-t border-border p-3"><Attachments type="proposal" id={filesFor} /></div>}
      {creating && <ProposalDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </Card>
  )
}

function ContractList({ projectId }: { projectId?: number }) {
  const navigate = useNavigate()
  const internal = !useSession().is_external
  const [creating, setCreating] = useState(false)
  const [filesFor, setFilesFor] = useState<number | null>(null)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['contracts', projectId ?? 'all'],
    queryFn: () => api.get<Resource<Contract[]>>('/contracts', projectId ? { project_id: projectId } : undefined).then((r) => r.data),
  })

  return (
    <Card>
      {internal && (
        <div className="flex justify-end border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Contract</Button>
        </div>
      )}
      {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
        <EmptyState title="No contracts" />
      ) : (
        <Table>
          <thead><tr><Th>Contract</Th><Th>Project</Th><Th>Status</Th>{internal && <Th />}</tr></thead>
          <tbody>
            {data.map((contract) => (
              <Tr key={contract.id} onClick={() => navigate(`/billing/contracts/${contract.id}`)}>
                <Td className="font-medium">{contract.title}</Td>
                <Td>{contract.project?.name ?? '—'}</Td>
                <Td><Badge tone={statusTone(contract.status)}>{humanize(contract.status)}</Badge></Td>
                {internal && <Td className="text-right"><Button size="sm" onClick={(event) => { event.stopPropagation(); setFilesFor(filesFor === contract.id ? null : contract.id) }}>Files</Button></Td>}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {internal && filesFor !== null && <div className="border-t border-border p-3"><Attachments type="contract" id={filesFor} /></div>}
      {creating && <ContractDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </Card>
  )
}

function ExpenseList({ projectId }: { projectId?: number }) {
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['expenses', projectId ?? 'all'],
    queryFn: () => api.get<Resource<Expense[]>>('/expenses', projectId ? { project_id: projectId } : undefined).then((r) => r.data),
  })

  return (
    <Card>
      <div className="flex justify-end border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Expense</Button>
      </div>
      {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
        <EmptyState title="No expenses" hint="Costs stay inside the team. Clients never see them." />
      ) : (
        <Table>
          <thead><tr><Th>Category</Th><Th>Project</Th><Th>Date</Th><Th className="text-right">Amount</Th></tr></thead>
          <tbody>
            {data.map((expense) => (
              <Tr key={expense.id}>
                <Td className="font-medium">{expense.category}</Td>
                <Td>{expense.project?.name ?? '—'}</Td>
                <Td>{formatDate(expense.incurred_on)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(expense.amount, expense.currency)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {creating && <ExpenseDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </Card>
  )
}

function ProjectPicker({ projectId, value, onChange }: { projectId?: number; value: string; onChange: (value: string) => void }) {
  const { data: projects = [] } = useProjectOptions(!projectId)
  if (projectId) return null
  return (
    <Field label="Project" optional>
      {(id) => (
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">None</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}
        </Select>
      )}
    </Field>
  )
}

type DraftLine = { id: string; description: string; quantity: string; price: string }

function blankLine(): DraftLine {
  return { id: crypto.randomUUID(), description: '', quantity: '1', price: '' }
}

function lineItems(lines: DraftLine[]) {
  const items: { description: string; quantity: number; unit_price: number }[] = []
  for (const line of lines) {
    const description = line.description.trim()
    const untouched = !description && !line.price.trim() && (line.quantity === '1' || !line.quantity.trim())
    if (untouched) continue
    const quantity = Number(line.quantity)
    const unitPrice = line.price.trim() === '' ? 0 : parseMoney(line.price)
    if (!description || !Number.isFinite(quantity) || quantity < 0 || unitPrice === null || unitPrice < 0) return null
    items.push({ description, quantity, unit_price: unitPrice })
  }
  return items
}

function InvoiceDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [due, setDue] = useState('')
  const [notes, setNotes] = useState('')
  const [currency, setCurrency] = useState('PHP')
  const [tax, setTax] = useState('0')
  const [discountKind, setDiscountKind] = useState<DiscountKind>('none')
  const [discountValue, setDiscountValue] = useState('0')
  const [discountLabel, setDiscountLabel] = useState('Discount')
  const [templateId, setTemplateId] = useState('')
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const [lines, setLines] = useState<DraftLine[]>(() => [blankLine()])
  const [focusId, setFocusId] = useState<string | null>(null)
  const { data: templates = [] } = useQuery({
    queryKey: ['invoice-templates'],
    queryFn: () => api.get<Resource<InvoiceTemplate[]>>('/invoice-templates').then((response) => response.data),
  })
  const save = useMutation({
    mutationFn: (items: { description: string; quantity: number; unit_price: number }[]) =>
      api.post<Resource<Invoice>>('/invoices', {
        project_id: project ? Number(project) : null,
        due_date: due || null,
        notes: notes || null,
        currency,
        tax_percent: tax.trim() === '' ? 0 : Number(tax),
        discount_kind: discountKind,
        discount_value: discountValue.trim() === '' ? 0 : Number(discountValue),
        discount_label: discountKind === 'none' ? null : discountLabel.trim() || (discountKind === 'amount' ? 'Less' : 'Discount'),
        items,
      }),
    onSuccess: (body) => {
      void queryClient.invalidateQueries({ queryKey: ['invoices'] })
      onClose()
      navigate(`/billing/invoices/${body.data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const addLine = () => {
    const line = blankLine()
    setLines((current) => [...current, line])
    setFocusId(line.id)
  }
  const create = () => {
    const items = lineItems(lines)
    if (!items) {
      toast.error('Each line needs a description. Quantity and price must be zero or more.')
      return
    }
    save.mutate(items)
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="New invoice" size="lg" footer={<Button variant="primary" disabled={save.isPending} onClick={create}>Create draft</Button>}>
      <div className="space-y-3">
        <Field label="Template" optional>
          <Select value={templateId} onChange={(event) => {
            const next = event.target.value
            setTemplateId(next)
            const template = templates.find((item) => String(item.id) === next)
            if (!template) return
            setCurrency(template.currency)
            setTax(String(Number(template.tax_percent)))
            setDiscountKind(template.discount_kind)
            setDiscountValue(String(Number(template.discount_value)))
            setDiscountLabel(template.discount_label || (template.discount_kind === 'amount' ? 'Less' : 'Discount'))
            setNotes(template.notes ?? '')
            setLines(template.items.length > 0 ? template.items.map((item) => ({ id: crypto.randomUUID(), description: item.description, quantity: String(Number(item.quantity)), price: moneyDraft(Number(item.unit_price)) })) : [blankLine()])
          }}>
            <option value="">None</option>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <ProjectPicker projectId={projectId} value={project} onChange={setProject} />
          <Field label="Currency">
            <Select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Due date" optional><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Line items</p>
            <Button size="sm" onClick={addLine}><Plus /> Add line</Button>
          </div>
          {lines.length === 0 ? (
            <p className="text-sm text-text-muted">No lines yet. Add one, or collect time after the draft is created.</p>
          ) : (
            <div className="space-y-2">
              <div className="hidden grid-cols-[minmax(0,1fr)_5rem_7rem_2.25rem] gap-2 text-xs text-text-muted sm:grid">
                <span>Description</span>
                <span>Qty</span>
                <span>Price</span>
                <span className="sr-only">Remove</span>
              </div>
              {lines.map((line) => (
                <div key={line.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_2.25rem]">
                  <Input value={line.description} onChange={(e) => setLines((current) => current.map((item) => item.id === line.id ? { ...item, description: e.target.value } : item))} placeholder="Description" aria-label="Description" autoFocus={focusId === line.id} />
                  <Input inputMode="decimal" value={line.quantity} onChange={(e) => setLines((current) => current.map((item) => item.id === line.id ? { ...item, quantity: e.target.value } : item))} aria-label="Quantity" />
                  <Input inputMode="decimal" value={line.price} onChange={(e) => setLines((current) => current.map((item) => item.id === line.id ? { ...item, price: sanitizeMoneyInput(e.target.value) } : item))} placeholder={moneyPlaceholder()} aria-label="Price" />
                  <Button size="icon" onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))} aria-label="Remove line">
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
        <Field label="Notes" optional><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Dialog>
  )
}

function ProposalDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('proposal')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [body, setBody] = useState<string | null>(null)
  const [notes, setNotes] = useState<string | null>(null)
  const [currency, setCurrency] = useState<string | null>(null)
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const { data: templates = [] } = useQuery({
    queryKey: ['document-templates', 'proposal'],
    queryFn: () => api.get<Resource<DocumentTemplate[]>>('/document-templates', { kind: 'proposal' }).then((response) => response.data),
  })
  const save = useMutation({
    mutationFn: () => api.post<{ data: { id: number } }>('/proposals', {
      title: title.trim(),
      kind,
      project_id: project ? Number(project) : null,
      currency: currency || undefined,
      body: body || undefined,
      notes: notes || undefined,
      items: description.trim() ? [{ description: description.trim(), quantity: 1, unit_price: parseMoney(price) ?? 0 }] : [],
    }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['proposals'] })
      navigate(`/billing/proposals/${created.data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="New proposal" footer={<Button variant="primary" disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>Create draft</Button>}>
      <div className="space-y-3">
        <Field label="Template" optional hint="The draft starts from this template. Internal notes stay off the customer document.">
          <Select value={templateId} onChange={(event) => {
            const next = event.target.value
            setTemplateId(next)
            const template = templates.find((item) => String(item.id) === next)
            if (!template) {
              setBody(null)
              setNotes(null)
              setCurrency(null)
              return
            }
            setTitle(template.title || template.name)
            setBody(template.body)
            setNotes(template.notes)
            setCurrency(template.currency)
          }}>
            <option value="">None</option>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
          </Select>
        </Field>
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Kind">
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="proposal">Proposal</option>
            <option value="estimate">Estimate</option>
          </Select>
        </Field>
        <ProjectPicker projectId={projectId} value={project} onChange={setProject} />
        <Field label="Line" optional><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Design and build" /></Field>
        <Field label="Price" optional><MoneyInput value={price} onChange={setPrice} /></Field>
      </div>
    </Dialog>
  )
}

function ContractDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [body, setBody] = useState<string | null>(null)
  const [notes, setNotes] = useState<string | null>(null)
  const [currency, setCurrency] = useState<string | null>(null)
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const { data: templates = [] } = useQuery({
    queryKey: ['document-templates', 'contract'],
    queryFn: () => api.get<Resource<DocumentTemplate[]>>('/document-templates', { kind: 'contract' }).then((response) => response.data),
  })
  const save = useMutation({
    mutationFn: () => api.post<{ data: { id: number } }>('/contracts', {
      title: title.trim(),
      value: 0,
      project_id: project ? Number(project) : null,
      currency: currency || undefined,
      body: body || undefined,
      notes: notes || undefined,
    }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['contracts'] })
      navigate(`/billing/contracts/${created.data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="New contract" footer={<Button variant="primary" disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>Create draft</Button>}>
      <div className="space-y-3">
        <Field label="Template" optional hint="The agreement starts from this template.">
          <Select value={templateId} onChange={(event) => {
            const next = event.target.value
            setTemplateId(next)
            const template = templates.find((item) => String(item.id) === next)
            if (!template) {
              setBody(null)
              setNotes(null)
              setCurrency(null)
              return
            }
            setTitle(template.title || template.name)
            setBody(template.body)
            setNotes(template.notes)
            setCurrency(template.currency)
          }}>
            <option value="">None</option>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
          </Select>
        </Field>
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <ProjectPicker projectId={projectId} value={project} onChange={setProject} />
      </div>
    </Dialog>
  )
}

function ExpenseDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [category, setCategory] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const save = useMutation({
    mutationFn: () => api.post('/expenses', { category: category.trim(), amount: parseMoney(amount), incurred_on: date, project_id: project ? Number(project) : null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expenses'] })
      void queryClient.invalidateQueries({ queryKey: ['billing-summary'] })
      toast.success('Expense recorded')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Record expense" footer={<Button variant="primary" disabled={!category.trim() || (parseMoney(amount) ?? 0) <= 0 || save.isPending} onClick={() => save.mutate()}>Save</Button>}>
      <div className="space-y-3">
        <Field label="Category"><Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Hosting" /></Field>
        <Field label="Amount"><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <ProjectPicker projectId={projectId} value={project} onChange={setProject} />
      </div>
    </Dialog>
  )
}
