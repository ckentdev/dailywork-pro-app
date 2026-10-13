import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { moneyDraft, moneyPlaceholder, parseMoney, sanitizeMoneyInput } from '@/lib/money'
import type { InvoiceTemplate, Resource } from '@/lib/types'
import { CURRENCIES, type DiscountKind } from '@/pages/billing/invoice-document'

type DraftLine = { id: string; description: string; quantity: string; price: string }

function blankLine(): DraftLine {
  return { id: crypto.randomUUID(), description: '', quantity: '1', price: '' }
}

function linesFrom(template?: InvoiceTemplate): DraftLine[] {
  const items = template?.items ?? []
  if (items.length === 0) return [blankLine()]
  return items.map((item) => ({ id: crypto.randomUUID(), description: item.description, quantity: String(Number(item.quantity)), price: moneyDraft(Number(item.unit_price)) }))
}

export function InvoiceTemplatesPage() {
  const { can } = useAuth()
  const editable = can('billing.edit')
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<InvoiceTemplate | 'new' | null>(null)
  const [removing, setRemoving] = useState<InvoiceTemplate | null>(null)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['invoice-templates'],
    queryFn: () => api.get<Resource<InvoiceTemplate[]>>('/invoice-templates').then((response) => response.data),
  })
  const remove = useMutation({
    mutationFn: (template: InvoiceTemplate) => api.delete(`/invoice-templates/${template.id}`),
    onSuccess: () => {
      toast.success('Template deleted')
      setRemoving(null)
      void queryClient.invalidateQueries({ queryKey: ['invoice-templates'] })
    },
    onError: (reason) => toast.error(errorMessage(reason)),
  })

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        breadcrumbs={[{ label: 'Billing', to: '/billing' }, { label: 'Invoice templates' }]}
        title="Invoice templates"
        meta="Currency, tax, discount or less, and lines you can reuse on a new invoice."
        actions={editable ? <Button variant="primary" size="sm" onClick={() => setEditing('new')}><Plus /> Template</Button> : undefined}
      />
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState title="No templates" hint="Create one, then choose it when you draft an invoice." />
        ) : (
          <Table>
            <thead><tr><Th>Template</Th><Th>Currency</Th><Th>Tax</Th><Th>Discount</Th><Th /></tr></thead>
            <tbody>
              {data.map((template) => (
                <Tr key={template.id} onClick={() => editable && setEditing(template)}>
                  <Td className="font-medium">{template.name}</Td>
                  <Td>{template.currency}</Td>
                  <Td className="tabular-nums">{Number(template.tax_percent)}%</Td>
                  <Td>{template.discount_kind === 'none' ? '—' : `${template.discount_label || (template.discount_kind === 'amount' ? 'Less' : 'Discount')} ${Number(template.discount_value)}${template.discount_kind === 'percent' ? '%' : ''}`}</Td>
                  <Td className="text-right">{editable && <Button size="icon" aria-label={`Delete ${template.name}`} onClick={(event) => { event.stopPropagation(); setRemoving(template) }}><Trash2 /></Button>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && <TemplateDialog template={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Delete template"
        description={removing ? `${removing.name} will be removed. Invoices already created from it stay as they are.` : ''}
        confirmLabel="Delete template"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </Page>
  )
}

function TemplateDialog({ template, onClose }: { template?: InvoiceTemplate; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(template?.name ?? '')
  const [currency, setCurrency] = useState(template?.currency ?? 'PHP')
  const [tax, setTax] = useState(String(Number(template?.tax_percent ?? 0)))
  const [kind, setKind] = useState<DiscountKind>(template?.discount_kind ?? 'none')
  const [value, setValue] = useState(template?.discount_kind === 'amount' ? moneyDraft(Number(template.discount_value ?? 0)) : String(Number(template?.discount_value ?? 0)))
  const [label, setLabel] = useState(template?.discount_label ?? 'Discount')
  const [notes, setNotes] = useState(template?.notes ?? '')
  const [lines, setLines] = useState<DraftLine[]>(() => linesFrom(template))
  const save = useMutation({
    mutationFn: () => {
      const items = lines.flatMap((line) => {
        const description = line.description.trim()
        if (!description) return []
        return [{ description, quantity: Number(line.quantity || 0), unit_price: line.price.trim() === '' ? 0 : (parseMoney(line.price) ?? Number.NaN) }]
      })
      const body = {
        name: name.trim(),
        currency,
        tax_percent: tax.trim() === '' ? 0 : Number(tax),
        discount_kind: kind,
        discount_value: value.trim() === '' ? 0 : (kind === 'amount' ? (parseMoney(value) ?? 0) : Number(value)),
        discount_label: kind === 'none' ? null : label.trim() || (kind === 'amount' ? 'Less' : 'Discount'),
        notes: notes.trim() || null,
        items,
      }
      return template ? api.patch(`/invoice-templates/${template.id}`, body) : api.post('/invoice-templates', body)
    },
    onSuccess: () => {
      toast.success(template ? 'Template updated' : 'Template created')
      void queryClient.invalidateQueries({ queryKey: ['invoice-templates'] })
      onClose()
    },
    onError: (reason) => toast.error(errorMessage(reason)),
  })

  return (
    <Dialog
      open
      size="lg"
      onOpenChange={(open) => !open && onClose()}
      title={template ? 'Edit template' : 'New template'}
      footer={<Button variant="primary" disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>Save template</Button>}
    >
      <div className="space-y-3">
        <Field label="Name"><Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Monthly retainer" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Currency">
            <Select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
            </Select>
          </Field>
          <Field label="Tax %" optional><Input inputMode="decimal" value={tax} onChange={(event) => setTax(event.target.value)} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Discount or less">
            <Select value={kind} onChange={(event) => {
              const next = event.target.value as DiscountKind
              setKind(next)
              if (label === 'Discount' || label === 'Less' || !label.trim()) setLabel(next === 'amount' ? 'Less' : 'Discount')
            }}>
              <option value="none">None</option>
              <option value="percent">Discount %</option>
              <option value="amount">Less</option>
            </Select>
          </Field>
          <Field label={kind === 'percent' ? 'Percent' : 'Amount'} optional>
            {kind === 'amount'
              ? <MoneyInput value={value} onChange={setValue} />
              : <Input inputMode="decimal" value={value} disabled={kind === 'none'} placeholder="0" onChange={(event) => setValue(event.target.value)} />}
          </Field>
          <Field label="Label" optional><Input value={label} disabled={kind === 'none'} onChange={(event) => setLabel(event.target.value)} /></Field>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between"><p className="text-sm font-medium">Lines</p><Button size="sm" onClick={() => setLines((current) => [...current, blankLine()])}><Plus /> Add line</Button></div>
          {lines.map((line) => (
            <div key={line.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_2.25rem]">
              <Input value={line.description} placeholder="Description" aria-label="Description" onChange={(event) => setLines((current) => current.map((item) => item.id === line.id ? { ...item, description: event.target.value } : item))} />
              <Input inputMode="decimal" value={line.quantity} aria-label="Quantity" onChange={(event) => setLines((current) => current.map((item) => item.id === line.id ? { ...item, quantity: event.target.value } : item))} />
              <Input inputMode="decimal" value={line.price} placeholder={moneyPlaceholder()} aria-label="Price" onChange={(event) => setLines((current) => current.map((item) => item.id === line.id ? { ...item, price: sanitizeMoneyInput(event.target.value) } : item))} />
              <Button size="icon" aria-label="Remove line" onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))}><Trash2 /></Button>
            </div>
          ))}
        </div>
        <Field label="Notes" optional><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
      </div>
    </Dialog>
  )
}
