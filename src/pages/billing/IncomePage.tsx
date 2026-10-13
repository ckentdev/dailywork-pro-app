import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, Stat } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, SearchInput, Select, Textarea } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { useProjectOptions } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import { moneyDraft, parseMoney } from '@/lib/money'
import type { LedgerEntry, LedgerSummary } from '@/lib/types'
import { formatDate, formatMoney, humanize } from '@/lib/utils'

const INCOME = ['services', 'product', 'retainer', 'maintenance', 'other']
const EXPENSE = ['software', 'payroll', 'contractors', 'travel', 'office', 'marketing', 'hosting', 'other']

function categoriesFor(type: string): string[] {
  if (type === 'income') return INCOME
  if (type === 'expense') return EXPENSE
  return [...INCOME.filter((item) => item !== 'other'), ...EXPENSE]
}

function today(): string {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function IncomePage() {
  const { can } = useAuth()
  const business = useSession().business
  const [type, setType] = useState('')
  const [category, setCategory] = useState('')
  const [from, setFrom] = useState(business?.financial_year_start ?? '')
  const [to, setTo] = useState(business?.financial_year_end ?? '')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<LedgerEntry | null | 'new'>(null)
  const query = {
    ...(type ? { type } : {}),
    ...(category ? { category } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(search.trim() ? { q: search.trim() } : {}),
  }
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['ledger', query],
    queryFn: () => api.get<{ data: LedgerEntry[]; summary: LedgerSummary }>('/ledger', query),
    placeholderData: keepPreviousData,
  })
  const summary = data?.summary
  const entries = data?.data ?? []

  return (
    <Page>
      <PageHeader
        title="Income"
        meta="Record income and expenses, then read net income from the same list."
        actions={can('billing.edit') && <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus /> Transaction</Button>}
      />
      {summary && (
        <Card className="mb-4 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Income" value={formatMoney(summary.income, summary.currency)} />
            <Stat label="Expenses" value={formatMoney(summary.expenses, summary.currency)} />
            <Stat label="Net income" value={<span className={summary.net < 0 ? 'text-danger' : undefined}>{formatMoney(summary.net, summary.currency)}</span>} hint={from || to ? 'Income minus expenses for the selected dates.' : 'Income minus expenses for every recorded transaction.'} />
          </div>
          {summary.by_category.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
              {summary.by_category.map((row) => (
                <li key={`${row.type}:${row.category}`} className="rounded-md bg-surface-hover px-2 py-1 text-body-sm">
                  <span className="text-text-muted">{humanize(row.type)} · {humanize(row.category)}</span>
                  <span className="ml-2 font-medium tabular-nums">{formatMoney(row.total, summary.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Select aria-label="Type" value={type} onChange={(event) => { setType(event.target.value); setCategory('') }} className="w-36">
          <option value="">All types</option>
          <option value="income">Income</option>
          <option value="expense">Expenses</option>
        </Select>
        <Select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)} className="w-44">
          <option value="">All categories</option>
          {categoriesFor(type).map((item) => <option key={item} value={item}>{humanize(item)}</option>)}
        </Select>
        <Input aria-label="From" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="w-40" />
        <Input aria-label="To" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="w-40" />
        {(from || to) && <Button size="sm" onClick={() => { setFrom(''); setTo('') }}>All dates</Button>}
        <SearchInput value={search} onChange={setSearch} placeholder="Search descriptions" className="w-full sm:w-64" />
      </div>
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : entries.length === 0 ? (
          <EmptyState icon={Wallet} title="No transactions" hint="Income and expenses you record show up here." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Description</Th>
                <Th>Category</Th>
                <Th>Type</Th>
                <Th>Project</Th>
                <Th className="text-right">Amount</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <Tr key={entry.id}>
                  <Td className="whitespace-nowrap tabular-nums">{formatDate(entry.occurred_on)}</Td>
                  <Td>
                    <p>{entry.description}</p>
                    {entry.notes && <p className="truncate text-body-sm text-text-muted">{entry.notes}</p>}
                  </Td>
                  <Td>{humanize(entry.category)}</Td>
                  <Td><Badge tone={entry.type === 'income' ? 'success' : 'warning'}>{humanize(entry.type)}</Badge></Td>
                  <Td>{entry.project ? <Link to={`/projects/${entry.project.id}`} className="hover:underline">{entry.project.name}</Link> : '—'}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(entry.amount, entry.currency)}</Td>
                  <Td className="text-right">{can('billing.edit') && <Button size="sm" onClick={() => setEditing(entry)}>Edit</Button>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && (
        <TransactionDialog entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </Page>
  )
}

function TransactionDialog({ entry, onClose }: { entry: LedgerEntry | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const currency = useSession().business?.currency ?? 'USD'
  const { data: projects = [] } = useProjectOptions()
  const [type, setType] = useState<'income' | 'expense'>(entry?.type ?? 'income')
  const [category, setCategory] = useState(entry?.category ?? 'services')
  const [amount, setAmount] = useState(entry ? moneyDraft(Number(entry.amount)) : '')
  const [occurredOn, setOccurredOn] = useState(entry?.occurred_on ?? today())
  const [description, setDescription] = useState(entry?.description ?? '')
  const [notes, setNotes] = useState(entry?.notes ?? '')
  const [projectId, setProjectId] = useState(entry?.project ? String(entry.project.id) : '')
  const save = useMutation({
    mutationFn: () => {
      const body = {
        type,
        category,
        amount: parseMoney(amount),
        occurred_on: occurredOn,
        description: description.trim(),
        notes: notes.trim() || null,
        project_id: projectId ? Number(projectId) : null,
      }
      return entry ? api.patch(`/ledger/${entry.id}`, body) : api.post('/ledger', body)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ledger'] })
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
      toast.success(entry ? 'Transaction updated' : 'Transaction recorded')
      onClose()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const options = categoriesFor(type)

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={entry ? 'Edit transaction' : 'Record transaction'}
      description={`New transactions use ${currency}. Editing keeps the currency already stored on the row.`}
      footer={<Button variant="primary" disabled={!description.trim() || (parseMoney(amount) ?? 0) < 0.01 || !occurredOn || save.isPending} onClick={() => save.mutate()}>{entry ? 'Save' : 'Record'}</Button>}
    >
      <div className="space-y-3">
        <Field label="Type">
          <Select value={type} onChange={(event) => {
            const next = event.target.value === 'expense' ? 'expense' : 'income'
            setType(next)
            if (!categoriesFor(next).includes(category)) setCategory(categoriesFor(next)[0])
          }}>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
          </Select>
        </Field>
        <Field label="Category">
          <Select value={category} onChange={(event) => setCategory(event.target.value)}>
            {options.map((item) => <option key={item} value={item}>{humanize(item)}</option>)}
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount"><MoneyInput value={amount} onChange={setAmount} /></Field>
          <Field label="Date"><Input type="date" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} /></Field>
        </div>
        <Field label="Description"><Input value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
        <Field label="Notes" optional><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
        <Field label="Project" optional>
          <Select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">None</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </Select>
        </Field>
      </div>
    </Dialog>
  )
}
