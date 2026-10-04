import { useQuery } from '@tanstack/react-query'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Redo2,
  Strikethrough,
  Table,
  Underline,
  Undo2,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { Contract, Proposal, Resource } from '@/lib/types'
import { humanize } from '@/lib/utils'

const FONTS = ['Calibri', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Instrument Sans']
const SIZES = ['12px', '14px', '16px', '18px', '24px', '26px']

type Kind = 'proposal' | 'contract'

interface Draft {
  title: string
  body: string
}

function RibbonGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 border-r border-border px-2 py-1 last:border-r-0">
      <div className="flex flex-wrap items-center gap-1">{children}</div>
      <span className="text-xs text-text-muted">{label}</span>
    </div>
  )
}

function Tool({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      size="icon"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={pressed ? 'bg-primary-subtle text-primary' : undefined}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

export function ProposalDocumentPage() {
  return <BillingDocument kind="proposal" />
}

export function ContractDocumentPage() {
  return <BillingDocument kind="contract" />
}

function BillingDocument({ kind }: { kind: Kind }) {
  const params = useParams()
  const id = Number(kind === 'proposal' ? params.proposalId : params.contractId)
  const { can } = useAuth()
  const internal = !useSession().is_external
  const bodyRef = useRef<HTMLDivElement>(null)
  const rangeRef = useRef<Range | null>(null)
  const draft = useRef<Draft>({ title: '', body: '' })
  const timer = useRef<number | null>(null)
  const [loadedId, setLoadedId] = useState(0)
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [marks, setMarks] = useState({ bold: false, italic: false, underline: false })
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkValue, setLinkValue] = useState('https://')
  const path = kind === 'proposal' ? `/proposals/${id}` : `/contracts/${id}`
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: [kind, id],
    queryFn: () => api.get<Resource<Proposal | Contract>>(path).then((response) => response.data),
  })

  const record = data && data.id !== loadedId ? data : null
  if (record) {
    setLoadedId(record.id)
    setTitle(record.title)
  }

  const editable = Boolean(data && internal && can('billing.edit') && (kind === 'contract' || data.status === 'draft'))

  useEffect(() => {
    if (!data || !bodyRef.current || bodyRef.current.dataset.loaded === String(data.id)) return
    const html = data.body || '<p><br></p>'
    bodyRef.current.innerHTML = html
    bodyRef.current.dataset.loaded = String(data.id)
    draft.current = { title: data.title, body: html }
  }, [data])

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current)
  }, [])

  useEffect(() => {
    const sync = () => {
      const sheet = bodyRef.current
      const selection = window.getSelection()
      if (!sheet || !selection?.anchorNode || !sheet.contains(selection.anchorNode)) return
      if (selection.rangeCount) rangeRef.current = selection.getRangeAt(0).cloneRange()
      setMarks({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
      })
    }
    document.addEventListener('selectionchange', sync)
    return () => document.removeEventListener('selectionchange', sync)
  }, [])

  function queueSave(next: Partial<Draft>) {
    draft.current = { ...draft.current, ...next, body: bodyRef.current?.innerHTML ?? draft.current.body }
    if (!editable) return
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void persist(), 400)
  }

  async function persist() {
    const current = draft.current
    if (!current.title.trim()) return
    setStatus('saving')
    const payload = { title: current.title.trim(), body: current.body }
    try {
      await api.patch(path, payload)
      setStatus('saved')
    } catch (reason) {
      setStatus('error')
      toast.error(errorMessage(reason))
    }
  }

  function focusSheet() {
    const sheet = bodyRef.current
    if (!sheet) return
    sheet.focus()
    const selection = window.getSelection()
    if (rangeRef.current && selection) {
      selection.removeAllRanges()
      selection.addRange(rangeRef.current)
    }
  }

  function run(command: string, value?: string) {
    if (!editable) return
    focusSheet()
    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand(command, false, value)
    queueSave({})
  }

  function applySize(size: string) {
    if (!editable) return
    focusSheet()
    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand('fontSize', false, '7')
    bodyRef.current?.querySelectorAll('font[size="7"]').forEach((node) => {
      const span = document.createElement('span')
      span.style.fontSize = size
      span.innerHTML = node.innerHTML
      node.replaceWith(span)
    })
    queueSave({})
  }

  function insertTable() {
    if (!editable) return
    focusSheet()
    document.execCommand('insertHTML', false, '<table><tbody><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>')
    queueSave({})
  }

  function applyLink() {
    const href = linkValue.trim()
    if (href) run('createLink', href)
    setLinkOpen(false)
  }

  if (isLoading) return <PageLoader />
  if (error || !data) return <Page><ErrorState error={error} onRetry={() => void refetch()} /></Page>

  const key = 'key' in data ? data.key : 'Contract'
  const list = kind === 'proposal' ? '/billing?tab=proposals' : '/billing?tab=contracts'
  const listLabel = kind === 'proposal' ? 'Proposals' : 'Contracts'

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        compact
        breadcrumbs={[{ label: 'Billing', to: '/billing' }, { label: listLabel, to: list }, { label: key }]}
        title={key}
        meta={<Badge tone={data.status === 'draft' ? 'neutral' : 'info'}>{humanize(data.status)}</Badge>}
        actions={<span className="text-xs text-text-muted">{status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? 'Could not save' : editable ? 'Edits save as you type' : 'Read only'}</span>}
      />

      {editable && (
        <div className="mb-3 overflow-hidden rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-2">
            <span className="inline-block border-b-2 border-primary px-3 py-1.5 text-sm font-medium">Home</span>
          </div>
          <div className="flex flex-wrap items-stretch">
            <RibbonGroup label="Clipboard">
              <Tool label="Undo" onClick={() => run('undo')}><Undo2 /></Tool>
              <Tool label="Redo" onClick={() => run('redo')}><Redo2 /></Tool>
            </RibbonGroup>
            <RibbonGroup label="Font">
              <span className="w-36">
                <Select aria-label="Font" defaultValue="Calibri" onChange={(event) => run('fontName', event.target.value)}>
                  {FONTS.map((font) => <option key={font} value={font}>{font}</option>)}
                </Select>
              </span>
              <span className="w-20">
                <Select aria-label="Font size" defaultValue="16px" onChange={(event) => applySize(event.target.value)}>
                  {SIZES.map((size) => <option key={size} value={size}>{size.replace('px', '')}</option>)}
                </Select>
              </span>
              <Tool label="Bold" pressed={marks.bold} onClick={() => run('bold')}><Bold /></Tool>
              <Tool label="Italic" pressed={marks.italic} onClick={() => run('italic')}><Italic /></Tool>
              <Tool label="Underline" pressed={marks.underline} onClick={() => run('underline')}><Underline /></Tool>
              <Tool label="Strikethrough" onClick={() => run('strikeThrough')}><Strikethrough /></Tool>
              <label className="inline-flex size-control items-center justify-center rounded-md border border-border bg-surface" title="Font color">
                <span className="sr-only">Font color</span>
                <input type="color" className="size-5 cursor-pointer border-0 bg-transparent" aria-label="Font color" defaultValue="#10181b" onChange={(event) => run('foreColor', event.target.value)} />
              </label>
              <label className="inline-flex size-control items-center justify-center rounded-md border border-border bg-surface" title="Highlight">
                <span className="sr-only">Highlight</span>
                <input type="color" className="size-5 cursor-pointer border-0 bg-transparent" aria-label="Highlight" defaultValue="#fff3a3" onChange={(event) => run('hiliteColor', event.target.value)} />
              </label>
            </RibbonGroup>
            <RibbonGroup label="Paragraph">
              <Tool label="Bullets" onClick={() => run('insertUnorderedList')}><List /></Tool>
              <Tool label="Numbering" onClick={() => run('insertOrderedList')}><ListOrdered /></Tool>
              <Tool label="Align left" onClick={() => run('justifyLeft')}><AlignLeft /></Tool>
              <Tool label="Center" onClick={() => run('justifyCenter')}><AlignCenter /></Tool>
              <Tool label="Align right" onClick={() => run('justifyRight')}><AlignRight /></Tool>
              <Tool label="Justify" onClick={() => run('justifyFull')}><AlignJustify /></Tool>
              <Tool label="Decrease indent" onClick={() => run('outdent')}><IndentDecrease /></Tool>
              <Tool label="Increase indent" onClick={() => run('indent')}><IndentIncrease /></Tool>
            </RibbonGroup>
            <RibbonGroup label="Styles">
              <Button size="sm" onMouseDown={(event) => event.preventDefault()} onClick={() => run('formatBlock', 'P')}>Normal</Button>
              <Button size="sm" onMouseDown={(event) => event.preventDefault()} onClick={() => run('formatBlock', 'H1')}>Heading 1</Button>
              <Button size="sm" onMouseDown={(event) => event.preventDefault()} onClick={() => run('formatBlock', 'H2')}>Heading 2</Button>
              <Button size="sm" onMouseDown={(event) => event.preventDefault()} onClick={() => run('formatBlock', 'H3')}>Heading 3</Button>
            </RibbonGroup>
            <RibbonGroup label="Insert">
              <Tool label="Link" onClick={() => setLinkOpen((open) => !open)}><Link2 /></Tool>
              <Tool label="Horizontal line" onClick={() => run('insertHorizontalRule')}><Minus /></Tool>
              <Tool label="Table" onClick={insertTable}><Table /></Tool>
              <Button size="sm" onMouseDown={(event) => event.preventDefault()} onClick={() => window.print()}>Print</Button>
            </RibbonGroup>
          </div>
          {linkOpen && (
            <div className="flex items-center gap-2 border-t border-border px-3 py-2">
              <Input className="max-w-md" aria-label="Link address" value={linkValue} onChange={(event) => setLinkValue(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') applyLink() }} />
              <Button size="sm" variant="primary" onMouseDown={(event) => event.preventDefault()} onClick={applyLink}>Apply link</Button>
            </div>
          )}
        </div>
      )}

      <div className="rounded-lg bg-surface-hover px-3 py-4 md:px-6">
        <article className="word-sheet mx-auto min-h-[70vh] max-w-3xl rounded-md bg-white px-8 py-10 shadow-sm md:px-14">
          <input
            className="word-title w-full border-0 bg-transparent p-0 text-[#10181b] outline-none"
            value={title}
            readOnly={!editable}
            aria-label="Document title"
            onChange={(event) => {
              setTitle(event.target.value)
              queueSave({ title: event.target.value })
            }}
          />
          <div
            ref={bodyRef}
            className="min-h-[50vh] outline-none"
            contentEditable={editable}
            role="textbox"
            aria-multiline="true"
            aria-label="Document"
            suppressContentEditableWarning
            onInput={() => queueSave({})}
          />
        </article>
      </div>
    </Page>
  )
}
