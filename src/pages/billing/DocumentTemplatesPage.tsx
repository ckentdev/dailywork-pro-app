import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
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
import { moneyDraft, parseMoney } from '@/lib/money'
import type { DocumentTemplate, Resource } from '@/lib/types'
import { CURRENCIES } from '@/pages/billing/invoice-document'

type Section = { id: string; heading: string; body: string }

const STARTERS: Record<'proposal' | 'contract', string[]> = {
  proposal: ['Executive summary', 'Scope of work', 'Deliverables', 'Exclusions', 'Assumptions', 'Payment terms', 'Validity'],
  contract: ['Agreement', 'Scope', 'Term', 'Fees', 'Payment', 'Warranty', 'Termination'],
}

function blankSections(kind: 'proposal' | 'contract'): Section[] {
  return STARTERS[kind].map((heading) => ({ id: crypto.randomUUID(), heading, body: '' }))
}

export function DocumentTemplatesPage() {
  const kind = useLocation().pathname.endsWith('/contracts') ? 'contract' : 'proposal'
  const label = kind === 'contract' ? 'Contract templates' : 'Proposal templates'
  const { can } = useAuth()
  const editable = can('billing.edit')
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<DocumentTemplate | 'new' | null>(null)
  const [removing, setRemoving] = useState<DocumentTemplate | null>(null)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['document-templates', kind],
    queryFn: () => api.get<Resource<DocumentTemplate[]>>('/document-templates', { kind }).then((response) => response.data),
  })
  const remove = useMutation({
    mutationFn: (template: DocumentTemplate) => api.delete(`/document-templates/${template.id}`),
    onSuccess: () => {
      toast.success('Template deleted')
      setRemoving(null)
      void queryClient.invalidateQueries({ queryKey: ['document-templates', kind] })
    },
    onError: (reason) => toast.error(errorMessage(reason)),
  })

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        breadcrumbs={[{ label: 'Billing', to: '/billing' }, { label }]}
        title={label}
        meta={kind === 'contract' ? 'A starting agreement. A new contract copies the title, value, and sections.' : 'A starting proposal. A new draft copies the title and sections. Internal notes stay off the customer document.'}
        actions={editable ? <Button variant="primary" size="sm" onClick={() => setEditing('new')}><Plus /> Template</Button> : undefined}
      />
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState title="No templates" hint="Create one, then choose it when you draft a document." />
        ) : (
          <Table>
            <thead><tr><Th>Template</Th><Th>Title</Th><Th>Currency</Th>{kind === 'contract' && <Th className="text-right">Value</Th>}<Th /></tr></thead>
            <tbody>
              {data.map((template) => (
                <Tr key={template.id} onClick={() => editable && setEditing(template)}>
                  <Td className="font-medium">{template.name}</Td>
                  <Td>{template.title || '—'}</Td>
                  <Td>{template.currency}</Td>
                  {kind === 'contract' && <Td className="text-right tabular-nums">{template.value ?? '—'}</Td>}
                  <Td className="text-right">{editable && <Button size="icon" aria-label={`Delete ${template.name}`} onClick={(event) => { event.stopPropagation(); setRemoving(template) }}><Trash2 /></Button>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && <TemplateDialog kind={kind} template={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Delete template"
        description={removing ? `${removing.name} will be removed. Documents already created from it stay as they are.` : ''}
        confirmLabel="Delete template"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </Page>
  )
}

function TemplateDialog({ kind, template, onClose }: { kind: 'proposal' | 'contract'; template?: DocumentTemplate; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(template?.name ?? '')
  const [title, setTitle] = useState(template?.title ?? '')
  const [currency, setCurrency] = useState(template?.currency ?? 'PHP')
  const [value, setValue] = useState(template?.value === null || template?.value === undefined ? '' : moneyDraft(Number(template.value)))
  const [notes, setNotes] = useState(template?.notes ?? '')
  const [sections, setSections] = useState<Section[]>(() => template?.sections?.length
    ? template.sections.map((section) => ({ id: crypto.randomUUID(), heading: section.heading, body: section.body }))
    : blankSections(kind))
  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...(template ? {} : { kind }),
        name: name.trim(),
        title: title.trim() || null,
        currency,
        value: kind === 'contract' && value.trim() !== '' ? parseMoney(value) : null,
        notes: notes.trim() || null,
        sections: sections.map((section) => ({ heading: section.heading.trim(), body: section.body })),
      }
      return template ? api.patch(`/document-templates/${template.id}`, body) : api.post('/document-templates', body)
    },
    onSuccess: () => {
      toast.success(template ? 'Template updated' : 'Template created')
      void queryClient.invalidateQueries({ queryKey: ['document-templates', kind] })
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
      footer={<Button variant="primary" disabled={!name.trim() || sections.some((section) => !section.heading.trim()) || save.isPending} onClick={() => save.mutate()}>Save template</Button>}
    >
      <div className="space-y-3">
        <Field label="Name"><Input value={name} onChange={(event) => setName(event.target.value)} placeholder={kind === 'contract' ? 'Service agreement' : 'Fixed-price proposal'} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Document title" optional><Input value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
          <Field label="Currency">
            <Select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
            </Select>
          </Field>
        </div>
        {kind === 'contract' && <Field label="Value" optional><MoneyInput value={value} onChange={setValue} /></Field>}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-label-md">Sections</p>
            <Button size="sm" onClick={() => setSections((current) => [...current, { id: crypto.randomUUID(), heading: '', body: '' }])}><Plus /> Section</Button>
          </div>
          {sections.map((section) => (
            <div key={section.id} className="grid gap-2 rounded-md border border-border p-3">
              <div className="flex gap-2">
                <Input className="flex-1" value={section.heading} aria-label="Section heading" placeholder="Heading" onChange={(event) => setSections((current) => current.map((item) => item.id === section.id ? { ...item, heading: event.target.value } : item))} />
                <Button size="icon" aria-label="Remove section" disabled={sections.length === 1} onClick={() => setSections((current) => current.filter((item) => item.id !== section.id))}><Trash2 /></Button>
              </div>
              <Textarea value={section.body} aria-label="Section text" rows={2} placeholder="What this section says" onChange={(event) => setSections((current) => current.map((item) => item.id === section.id ? { ...item, body: event.target.value } : item))} />
            </div>
          ))}
        </div>
        <Field label="Internal notes" optional hint="Stored on the draft. Not copied into the customer document."><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
      </div>
    </Dialog>
  )
}
