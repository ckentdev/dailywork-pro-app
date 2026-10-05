import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUp, Clock, Maximize2, Minimize2, Minus, Paperclip, Sparkles, Square, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link, useMatches } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Markdown } from '@/components/markdown/Markdown'
import { Button } from '@/components/ui/button'
import { api, errorMessage, streamPost } from '@/lib/api'

export type AssistantContext = {
  module: string
  subject_type: string
  subject_id: number
  label: string
}

export type AssistantSeed = {
  prompt?: string
  quote?: string
  context?: AssistantContext
  onUse?: (text: string) => void
  attachmentIds?: number[]
}

type ChatMessage = {
  id: number
  role: string
  content: string
  agent?: { name: string; slug: string } | null
}

type ChatAction = {
  id: number
  type: string
  status: string
  payload: { title?: string; description?: string; priority?: string; parent_id?: number | null }
  result?: { label: string; href: string | null } | null
}

type Preference = {
  state: 'closed' | 'visible' | 'minimized'
  x: number | null
  y: number | null
  width: number | null
  height: number | null
  fab_x: number | null
  fab_y: number | null
  use_context: boolean
}

const COMMANDS = [
  ['rephrase', 'Rephrase', 'Clearer wording'],
  ['summarize', 'Summarize', 'A short version'],
  ['task', 'Create task', 'Propose a task to confirm'],
  ['requirement', 'Create requirement', 'Propose a requirement to confirm'],
  ['bug', 'Create bug', 'Propose a bug to confirm'],
  ['document', 'Save a note', 'Propose a note to confirm'],
  ['explain', 'Explain', 'Plain-language explanation'],
  ['translate', 'Translate', 'Keep the meaning'],
  ['review', 'Review', 'Point out the gaps'],
] as const

const GENERAL_FOLLOW = [
  ['Rephrase', 'Make this text more professional.'],
  ['Summarize', 'Summarize this content.'],
  ['Create task', '/task Turn this into a development task.'],
  ['Explain', 'Explain this in simple terms.'],
] as const

const ACTION_NOUN: Record<string, string> = {
  task: 'task',
  requirement: 'requirement',
  bug: 'bug',
  note: 'note',
}

const chipClass = 'rounded-full border border-border bg-surface px-3 py-1 text-[12.5px] font-medium hover:bg-surface-hover active:scale-[0.98]'

function displayText(content: string): string {
  return content.replace(/```action[\s\S]*?(```|$)/g, '').trim()
}

function followUpsFor(action: ChatAction | null): readonly (readonly [string, string])[] {
  if (!action || action.status === 'pending') return GENERAL_FOLLOW
  const title = action.payload.title?.trim() || 'this'
  if (action.status === 'cancelled') {
    return [
      ['Task', `/task ${title}`],
      ['Requirement', `/requirement ${title}`],
      ['Bug', `/bug ${title}`],
      ['Note', `/document ${title}`],
    ]
  }
  if (action.type === 'task') {
    return [
      ['Add a requirement', `/requirement Acceptance criteria for: ${title}`],
      ['File a bug', `/bug Related to: ${title}`],
      ['Explain', `Explain this task: ${title}`],
    ]
  }
  if (action.type === 'requirement') {
    return [
      ['Create the task', `/task Implement: ${title}`],
      ['Review it', `/review ${title}`],
    ]
  }
  if (action.type === 'bug') {
    return [
      ['Create a task', `/task Fix: ${title}`],
      ['Summarize', `Summarize this bug: ${title}`],
    ]
  }
  if (action.type === 'note') {
    return [
      ['Create a task', `/task From the note: ${title}`],
      ['Summarize', `Summarize this note: ${title}`],
    ]
  }
  return GENERAL_FOLLOW
}

const EMPLOYEES = [
  ['cora', 'Cora'],
  ['atlas', 'Atlas'],
  ['aria', 'Aria'],
  ['sage', 'Sage'],
] as const

type AssistantApi = {
  open: (seed?: AssistantSeed) => void
  focus: () => void
}

const AssistantContextReact = createContext<AssistantApi | null>(null)

export function useAssistant(): AssistantApi {
  const value = useContext(AssistantContextReact)
  if (!value) throw new Error('useAssistant must be used inside AssistantRoot')
  return value
}

function clamp(x: number, y: number, width: number, height: number) {
  const maxX = Math.max(8, window.innerWidth - width - 8)
  const maxY = Math.max(8, window.innerHeight - height - 8)
  return { x: Math.min(Math.max(8, x), maxX), y: Math.min(Math.max(8, y), maxY) }
}

export function AssistantRoot({ children }: { children: ReactNode }) {
  const { can } = useAuth()
  const allowed = can('assistant.use')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const hydrated = useRef(false)
  const [mode, setMode] = useState<Preference['state']>('closed')
  const [box, setBox] = useState({ x: 24, y: 72, width: 420, height: 580 })
  const [fab, setFab] = useState({ x: 24, y: 24 })
  const [ready, setReady] = useState(false)
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [actions, setActions] = useState<ChatAction[]>([])
  const [draft, setDraft] = useState('')
  const [streaming, setStreaming] = useState('')
  const [busy, setBusy] = useState(false)
  const [useContext, setUseContext] = useState(true)
  const [droppedContext, setDroppedContext] = useState(false)
  const [seedContext, setSeedContext] = useState<AssistantContext | null>(null)
  const [onUse, setOnUse] = useState<((text: string) => void) | null>(null)
  const [attachments, setAttachments] = useState<{ id: number; name: string }[]>([])
  const [agentSlug, setAgentSlug] = useState<string | null>(null)
  const [showRecent, setShowRecent] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [search, setSearch] = useState('')
  const [reportId, setReportId] = useState<number | null>(null)
  const [report, setReport] = useState('')
  const abortRef = useRef<AbortController | null>(null)
  const threadRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()
  const matches = useMatches()
  const narrow = useNarrow()

  const derived = useMemo(() => {
    const params = Object.assign({}, ...matches.map((match) => match.params)) as Record<string, string | undefined>
    if (params.taskId) return { module: 'tasks', subject_type: 'task', subject_id: Number(params.taskId), label: `Task ${params.taskId}` }
    if (params.requirementId) return { module: 'requirements', subject_type: 'requirement', subject_id: Number(params.requirementId), label: `Requirement ${params.requirementId}` }
    if (params.issueId) return { module: 'issues', subject_type: 'issue', subject_id: Number(params.issueId), label: `Bug ${params.issueId}` }
    if (params.presentationId) return { module: 'presentations', subject_type: 'presentation', subject_id: Number(params.presentationId), label: `Presentation ${params.presentationId}` }
    if (params.documentId) return { module: 'documents', subject_type: 'document', subject_id: Number(params.documentId), label: `Document ${params.documentId}` }
    if (params.projectId) return { module: 'projects', subject_type: 'project', subject_id: Number(params.projectId), label: `Project ${params.projectId}` }
    return null
  }, [matches])

  const context = droppedContext ? null : seedContext ?? (useContext ? derived : null)

  const status = useQuery({
    queryKey: ['assistant', 'status'],
    queryFn: () => api.get<{ data: { configured: boolean } }>('/assistant/status').then((r) => r.data),
    enabled: allowed,
  })

  const preferences = useQuery({
    queryKey: ['assistant', 'preferences'],
    queryFn: () => api.get<{ data: Preference }>('/assistant/preferences').then((r) => r.data),
    enabled: allowed,
  })

  const recent = useQuery({
    queryKey: ['assistant', 'conversations', search],
    queryFn: () => api.get<{ data: { id: number; title: string; status: string }[] }>('/assistant/conversations', { search: search || undefined }).then((r) => r.data),
    enabled: allowed && showRecent,
  })

  useEffect(() => {
    if (!preferences.data || hydrated.current) return
    hydrated.current = true
    const pref = preferences.data
    const width = pref.width ?? 420
    const height = pref.height ?? 580
    const fallback = clamp(window.innerWidth - width - 24, 72, width, height)
    setBox({ ...clamp(pref.x ?? fallback.x, pref.y ?? fallback.y, width, height), width, height })
    setFab(clamp(pref.fab_x ?? window.innerWidth - 72, pref.fab_y ?? window.innerHeight - 88, 48, 48))
    setUseContext(pref.use_context)
    setMode((current) => (current === 'closed' ? pref.state : current))
    setReady(true)
  }, [preferences.data])

  const { mutate: savePrefs } = useMutation({
    mutationFn: (body: Partial<Preference>) => api.put('/assistant/preferences', body),
  })

  useEffect(() => {
    if (!ready) return
    const snap = () => {
      setBox((current) => ({ ...current, ...clamp(current.x, current.y, current.width, current.height) }))
      setFab((current) => clamp(current.x, current.y, 48, 48))
    }
    window.addEventListener('resize', snap)
    return () => window.removeEventListener('resize', snap)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(() => {
      savePrefs({
        state: mode,
        x: Math.round(box.x),
        y: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
        fab_x: Math.round(fab.x),
        fab_y: Math.round(fab.y),
        use_context: useContext,
      })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [ready, mode, box, fab, useContext, savePrefs])

  const focus = useCallback(() => {
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }, [])

  const open = useCallback((seed?: AssistantSeed) => {
    setMode('visible')
    if (seed?.prompt || seed?.quote) {
      const quote = seed.quote ? `\n\n${seed.quote}` : ''
      setDraft(`${seed.prompt ?? ''}${quote}`.trim())
    }
    if (seed?.context) {
      setSeedContext(seed.context)
      setDroppedContext(false)
    }
    const extra = seed?.attachmentIds
    if (extra?.length) setAttachments((current) => [...current, ...extra.map((id) => ({ id, name: 'File' }))])
    setOnUse(() => seed?.onUse ?? null)
    focus()
  }, [focus])

  const apiValue = useMemo<AssistantApi>(() => ({
    open: (seed) => {
      if (mode === 'visible' && !seed) focus()
      else open(seed)
    },
    focus,
  }), [mode, open, focus])

  useEffect(() => {
    if (!allowed) return
    const onToggle = () => apiValue.open()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && mode === 'visible') {
        const dock = document.querySelector('[data-assistant]')
        if (dock?.contains(document.activeElement)) setMode('closed')
      }
    }
    window.addEventListener('assistant-toggle', onToggle)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('assistant-toggle', onToggle)
      window.removeEventListener('keydown', onKey)
    }
  }, [allowed, apiValue, mode])

  async function ensureConversation() {
    if (conversationId) return conversationId
    const created = await api.post<{ data: { id: number } }>('/assistant/conversations', {})
    setConversationId(created.data.id)
    return created.data.id
  }

  async function consume(path: string, payload: Record<string, unknown>, controller: AbortController) {
    await streamPost(path, payload, (event) => {
      if (event.type === 'delta' && typeof event.text === 'string') setStreaming((value) => value + event.text)
      if (event.type === 'action' && event.action) setActions((current) => [...current, event.action as ChatAction])
      if (event.type === 'done' && event.message) {
        setMessages((current) => [...current, event.message as ChatMessage])
        setStreaming('')
      }
      if (event.type === 'error' && typeof event.message === 'string') toast.error(event.message)
    }, controller.signal)
  }

  async function send(content: string, agent = agentSlug ?? undefined) {
    if (!content.trim() || busy) return
    if (status.data && !status.data.configured) {
      toast.error('The assistant is not configured.')
      return
    }
    const id = await ensureConversation()
    const ids = attachments.map((file) => file.id)
    setBusy(true)
    setStreaming('')
    setDraft('')
    setAttachments([])
    setMessages((current) => [...current, { id: Date.now(), role: 'user', content }])
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await consume(`/assistant/conversations/${id}/${agent ? 'handoff' : 'messages'}`, {
        content,
        agent,
        attachment_ids: ids,
        context: context && useContext ? { use_context: true, module: context.module, subject_type: context.subject_type, subject_id: context.subject_id } : { use_context: false },
      }, controller)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error(errorMessage(error))
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  async function streamAgain(id: number, messageId: number, action: 'regenerate' | 'continue') {
    setBusy(true)
    setStreaming('')
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await streamPost(`/assistant/conversations/${id}/messages/${messageId}/${action}`, {}, (event) => {
        if (event.type === 'delta' && typeof event.text === 'string') setStreaming((value) => value + event.text)
        if (event.type === 'done' && event.message) {
          setMessages((current) => [...current.filter((item) => action === 'continue' || item.id !== messageId), event.message as ChatMessage])
          setStreaming('')
        }
        if (event.type === 'error' && typeof event.message === 'string') toast.error(event.message)
      }, controller.signal)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error(errorMessage(error))
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  async function loadConversation(id: number) {
    const result = await api.get<{ data: ChatMessage[]; actions: ChatAction[] }>(`/assistant/conversations/${id}/messages`)
    setConversationId(id)
    setMessages(result.data)
    setActions(result.actions)
    setShowRecent(false)
    setMode('visible')
  }

  const confirm = useMutation({
    mutationFn: (id: number) => api.post<{ data: ChatAction }>(`/assistant/actions/${id}/confirm`),
    onSuccess: (response) => {
      const saved = response.data
      setActions((current) => current.map((action) => (action.id === saved.id ? saved : action)))
      toast.success(saved.result?.label ?? 'Created')
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['requirements'] })
      void queryClient.invalidateQueries({ queryKey: ['issues'] })
      void queryClient.invalidateQueries({ queryKey: ['notes'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const slash = draft.startsWith('/') && !draft.includes('\n') && draft.trim().split(/\s/).length === 1
  const suggestions = COMMANDS.filter(([key]) => `/${key}`.startsWith(draft.trim() || '/'))
  const configured = status.data?.configured === true
  const pendingActions = actions.filter((action) => action.status === 'pending')
  const outcome = [...actions].reverse().find((action) => action.status !== 'pending') ?? null
  const showFollow = configured && !busy && !streaming && pendingActions.length === 0 && (messages.length > 0 || outcome !== null)
  const followItems = followUpsFor(showFollow ? outcome : null)

  useEffect(() => {
    const node = threadRef.current
    if (!node || mode !== 'visible') return
    node.scrollTop = node.scrollHeight
  }, [mode, messages, actions, streaming, busy, showFollow])

  useEffect(() => {
    if (mode !== 'visible') return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous
    }
  }, [mode])

  if (!allowed) {
    return <AssistantContextReact.Provider value={{ open: () => undefined, focus: () => undefined }}>{children}</AssistantContextReact.Provider>
  }

  return (
    <AssistantContextReact.Provider value={apiValue}>
      {children}
      {mode === 'minimized' && (
        <button
          type="button"
          data-assistant
          aria-label="Open AI Assistant"
          title="Open AI Assistant"
          className="fixed z-40 flex size-12 items-center justify-center rounded-full border border-slate-200 bg-white shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:border-slate-700 dark:bg-slate-900"
          style={{ left: fab.x, top: fab.y }}
          onPointerDown={(event) => drag(event, fab, (next) => setFab(next), () => setMode('visible'))}
        >
          <Sparkles className="size-4" />
        </button>
      )}
      {mode === 'visible' && (
        <button type="button" aria-label="Close AI Assistant" className="fixed inset-0 z-40 bg-overlay backdrop-blur-[2px]" onClick={() => setMode('closed')} />
      )}
      {mode === 'visible' && (
        <section
          data-assistant
          role="dialog"
          aria-label="AI Assistant"
          className={expanded
            ? narrow
              ? 'fixed inset-x-2 top-2 bottom-[calc(84px+env(safe-area-inset-bottom,0px))] z-50 flex flex-col overflow-hidden rounded-[20px] border border-border bg-surface shadow-[0_18px_48px_rgba(16,40,38,0.22)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.5)]'
              : 'fixed top-6 bottom-6 left-1/2 z-50 flex w-[min(960px,calc(100vw-3rem))] -translate-x-1/2 flex-col overflow-hidden rounded-[20px] border border-border bg-surface shadow-[0_24px_64px_rgba(16,40,38,0.28)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.55)]'
            : narrow
              ? 'fixed inset-x-2 bottom-[calc(84px+env(safe-area-inset-bottom,0px))] z-50 flex h-[min(560px,calc(100%-120px))] flex-col overflow-hidden rounded-[20px] border border-border bg-surface shadow-[0_18px_48px_rgba(16,40,38,0.22)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.5)]'
              : 'fixed z-50 flex flex-col overflow-hidden rounded-[20px] border border-border bg-surface shadow-[0_18px_48px_rgba(16,40,38,0.22)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.5)]'}
          style={expanded || narrow ? undefined : { left: box.x, top: box.y, width: box.width, height: box.height }}
        >
          <header
            className={`flex items-center gap-2.5 border-b border-border px-3 py-3 pl-3.5 ${expanded || narrow ? '' : 'cursor-grab'}`}
            onPointerDown={(event) => {
              if (expanded || narrow || (event.target as HTMLElement).closest('button')) return
              drag(event, { x: box.x, y: box.y }, (next) => setBox((current) => ({ ...current, x: next.x, y: next.y })), undefined, { width: box.width, height: box.height })
            }}
          >
            <span className={`grid size-[34px] flex-none place-items-center rounded-[10px] bg-surface-hover text-primary ${busy ? 'animate-pulse' : ''}`} aria-hidden>
              <Sparkles className="size-[18px]" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-[15px] leading-tight font-semibold">AI Assistant</b>
              <span className={`inline-flex items-center gap-1.5 text-xs ${configured ? 'text-[#1c8a4a]' : 'text-[#9a5b06] dark:text-[#f0b863]'}`}>
                <i className={`size-[7px] rounded-full ${configured ? 'bg-[#2fb866]' : 'bg-[#e89a1d]'}`} />
                {configured ? 'Ready' : 'Setup needed'}
              </span>
            </div>
            <button type="button" className="grid size-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text" aria-label="Recent chats" title="Recent chats" onClick={() => setShowRecent((value) => !value)}>
              <Clock className="size-[18px]" strokeWidth={1.8} />
            </button>
            <button type="button" className="grid size-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text" aria-label={expanded ? 'Shrink chat' : 'Expand chat'} title={expanded ? 'Shrink chat' : 'Expand chat'} aria-pressed={expanded} onClick={() => setExpanded((value) => !value)}>
              {expanded ? <Minimize2 className="size-[18px]" strokeWidth={1.8} /> : <Maximize2 className="size-[18px]" strokeWidth={1.8} />}
            </button>
            <button type="button" className="grid size-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text" aria-label="Minimize" title="Minimize" onClick={() => setMode('minimized')}>
              <Minus className="size-[18px]" strokeWidth={1.8} />
            </button>
            <button type="button" className="grid size-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text" aria-label="Close" title="Close" onClick={() => setMode('closed')}>
              <X className="size-[18px]" strokeWidth={1.8} />
            </button>
          </header>
          {showRecent && (
            <div className="border-b border-border bg-surface-hover/60 px-3 py-2">
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search conversations" className="mb-2 h-8 w-full rounded-[10px] border border-border bg-surface px-3 text-sm" />
              <div className="mb-1 flex gap-3 text-[13px] font-medium">
                <button type="button" onClick={() => { setConversationId(null); setMessages([]); setActions([]); setShowRecent(false) }}>New chat</button>
                {conversationId && <button type="button" className="text-text-muted" onClick={() => { if (window.confirm('Clear this conversation?')) void api.post(`/assistant/conversations/${conversationId}/clear`).then(() => { setMessages([]); setActions([]) }) }}>Clear</button>}
              </div>
              <ul className="max-h-40 overflow-y-auto text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(recent.data ?? []).map((row) => (
                  <li key={row.id} className="flex items-center gap-2 py-1">
                    <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => void loadConversation(row.id)}>{row.title}</button>
                    <button type="button" className="text-xs text-text-muted" onClick={() => {
                      const title = window.prompt('Rename conversation', row.title)
                      if (title?.trim()) void api.patch(`/assistant/conversations/${row.id}`, { title: title.trim() }).then(() => queryClient.invalidateQueries({ queryKey: ['assistant', 'conversations'] }))
                    }}>Rename</button>
                    <button type="button" className="text-xs text-text-muted" onClick={() => void api.patch(`/assistant/conversations/${row.id}`, { status: 'archived' }).then(() => queryClient.invalidateQueries({ queryKey: ['assistant', 'conversations'] }))}>Archive</button>
                    <button type="button" className="text-xs text-text-muted" onClick={() => void api.delete(`/assistant/conversations/${row.id}`).then(() => { if (conversationId === row.id) { setConversationId(null); setMessages([]) } void queryClient.invalidateQueries({ queryKey: ['assistant', 'conversations'] }) })}>Delete</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="relative min-h-0 flex-1">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(16,24,22,0.16)_0%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.72)_0%,rgba(0,0,0,0.28)_46%,transparent_78%)]"
            />
            <div ref={threadRef} className={`relative flex h-full flex-col gap-2.5 overflow-y-auto p-4 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${messages.length === 0 && !streaming && pendingActions.length === 0 && !outcome ? 'justify-center' : ''}`}>
            {status.data && !configured && messages.length === 0 && (
              <div className="rounded-[14px] bg-[#fff4e0] p-4 text-text dark:bg-[#35280f]">
                <h2 className="mb-1 text-[15px] font-semibold">The assistant isn&apos;t set up yet</h2>
                <p className="mb-3 text-text-muted">An administrator needs to add the OpenAI key on the server. Once it&apos;s added, you can start chatting here.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="rounded-[10px] border border-border bg-surface px-3 py-[7px] text-[13px] font-medium hover:bg-surface-hover" onClick={() => void navigator.clipboard.writeText('The AI Assistant needs the OpenAI key set on the server before it can be used.').then(() => toast.success('Note copied'))}>Copy note for admin</button>
                  <button type="button" className="rounded-[10px] border border-border bg-surface px-3 py-[7px] text-[13px] font-medium hover:bg-surface-hover" onClick={() => void status.refetch().then((result) => toast.message(result.data?.configured ? 'Assistant is ready' : 'Still not configured'))}>Check again</button>
                </div>
              </div>
            )}
            {messages.length === 0 && !streaming && configured && pendingActions.length === 0 && !outcome && !(slash && suggestions.length > 0) && (
              <div className="mx-auto flex w-full max-w-[280px] flex-col items-center gap-2 text-center">
                <p className="text-[13px] text-text-muted">What can I help with?</p>
                <p className="text-[12.5px] leading-5 text-text-muted">Type <span className="font-medium text-text">/</span> in the message box to open a command, such as rephrase, summarize, task, or note.</p>
              </div>
            )}
            {messages.map((message) => {
              const mine = message.role === 'user'
              return (
                <article key={message.id} className={mine ? 'max-w-[86%] self-end' : 'max-w-[86%] self-start'}>
                  <div className={`rounded-[14px] px-3 py-[9px] ${mine ? 'rounded-br-[4px] bg-primary text-on-primary' : 'rounded-bl-[4px] bg-surface-hover text-text'}`}>
                    {mine
                      ? <p className="whitespace-pre-wrap">{message.content}</p>
                      : <Markdown source={displayText(message.content)} />}
                  </div>
                  {!mine && (
                    <div className="mt-1 flex flex-wrap gap-2 px-1 text-xs text-text-muted">
                      <button type="button" onClick={() => void navigator.clipboard.writeText(message.content)}>Copy</button>
                      <button type="button" onClick={() => conversationId && void streamAgain(conversationId, message.id, 'regenerate')}>Regenerate</button>
                      <button type="button" onClick={() => conversationId && void streamAgain(conversationId, message.id, 'continue')}>Continue</button>
                      <button type="button" onClick={() => void api.post(`/assistant/messages/${message.id}/feedback`, { rating: 1 })}>Helpful</button>
                      <button type="button" onClick={() => setReportId(message.id)}>Report</button>
                      {onUse && <button type="button" onClick={() => { if (window.confirm('Use this text?')) onUse(message.content) }}>Use this text</button>}
                    </div>
                  )}
                  {reportId === message.id && (
                    <form className="mt-1 flex gap-1" onSubmit={(event) => { event.preventDefault(); void api.post(`/assistant/messages/${message.id}/feedback`, { report }).then(() => { setReportId(null); setReport(''); toast.success('Report sent') }) }}>
                      <input value={report} onChange={(event) => setReport(event.target.value)} className="h-8 flex-1 rounded-[10px] border border-border bg-surface px-3 text-sm" placeholder="What went wrong?" />
                      <Button size="sm" type="submit">Send</Button>
                    </form>
                  )}
                </article>
              )
            })}
            {busy && !streaming && (
              <div className="flex items-center gap-2 self-start text-[12.5px] text-text-muted">
                <span className="inline-flex gap-1 rounded-[14px] rounded-bl-[4px] bg-surface-hover px-3 py-2.5">
                  <i className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:0ms]" />
                  <i className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:150ms]" />
                  <i className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:300ms]" />
                </span>
                <span>{EMPLOYEES.find(([slug]) => slug === agentSlug)?.[1] ?? 'Assistant'} is thinking…</span>
              </div>
            )}
            {streaming && displayText(streaming) && (
              <div className="max-w-[86%] self-start rounded-[14px] rounded-bl-[4px] bg-surface-hover px-3 py-[9px] text-text after:ml-0.5 after:inline-block after:h-[1em] after:w-0.5 after:animate-pulse after:bg-primary after:align-[-2px] after:content-['']">
                <Markdown source={displayText(streaming)} />
              </div>
            )}
            {pendingActions.map((action) => {
              const noun = action.payload.parent_id ? 'subtask' : (ACTION_NOUN[action.type] ?? 'record')
              return (
                <div key={action.id} className="w-full max-w-[92%] self-start rounded-[14px] border border-border bg-surface p-3">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="rounded-full bg-surface-hover px-2 py-0.5 text-[11px] font-semibold tracking-wide text-text uppercase">Create {noun}</span>
                    <span className="text-xs text-text-muted">{action.payload.priority ?? 'medium'}</span>
                  </div>
                  <p className="font-medium">{action.payload.title}</p>
                  {action.payload.description && <p className="mt-1 line-clamp-4 text-text-muted">{action.payload.description}</p>}
                  <p className="mt-2 text-xs text-text-muted">Nothing is saved until you confirm.</p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="primary" disabled={confirm.isPending} onClick={() => confirm.mutate(action.id)}>Create {noun}</Button>
                    <Button size="sm" disabled={confirm.isPending} onClick={() => void api.post<{ data: ChatAction }>(`/assistant/actions/${action.id}/cancel`).then((response) => setActions((current) => current.map((item) => item.id === action.id ? response.data : item))).catch((error) => toast.error(errorMessage(error)))}>Cancel</Button>
                  </div>
                </div>
              )
            })}
            {outcome && (
              <div className="w-full max-w-[92%] self-start rounded-[14px] border border-border bg-surface p-3">
                <span className="rounded-full bg-surface-hover px-2 py-0.5 text-[11px] font-semibold tracking-wide text-text uppercase">{outcome.status === 'executed' ? 'Created' : 'Left uncreated'}</span>
                <p className="mt-2 font-medium">{outcome.status === 'executed' ? (outcome.result?.label ?? `Saved the ${ACTION_NOUN[outcome.type] ?? 'record'}.`) : `Left that ${ACTION_NOUN[outcome.type] ?? 'record'} uncreated.`}</p>
                {outcome.status === 'cancelled' && outcome.payload.title && <p className="mt-1 text-text-muted">{outcome.payload.title}</p>}
                {outcome.status === 'executed' && outcome.result?.href && (
                  <Link to={outcome.result.href} className="mt-2 inline-flex text-sm font-medium text-primary hover:underline">Open {ACTION_NOUN[outcome.type] ?? 'record'}</Link>
                )}
              </div>
            )}
            {showFollow && (
              <div className="flex max-w-full flex-col items-start gap-1.5 self-start">
                <p className="text-xs text-text-muted">Follow up</p>
                <div className="flex flex-wrap gap-1.5">
                  {followItems.map(([label, prompt]) => (
                    <button key={label} type="button" className={chipClass} onClick={() => void send(prompt)}>{label}</button>
                  ))}
                </div>
              </div>
            )}
            </div>
          </div>
          <form
            className="grid gap-2 border-t border-border bg-surface px-3 pt-2.5 pb-3"
            onSubmit={(event) => { event.preventDefault(); if (busy) abortRef.current?.abort(); else void send(draft) }}
          >
            {slash && suggestions.length > 0 && (
              <ul className="overflow-hidden rounded-[14px] border border-border bg-surface">
                {suggestions.map(([key, label]) => (
                  <li key={key}>
                    <button type="button" className="flex w-full items-center gap-2 px-2.5 py-1 text-left text-[12.5px] hover:bg-surface-hover" onClick={() => { setDraft(`/${key} `); focus() }}>
                      <span className="w-[6.25rem] flex-none font-medium">/{key}</span>
                      <span className="min-w-0 truncate text-text-muted">{label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Choose an assistant">
              <span className="mr-0.5 flex-none text-xs text-text-muted">Ask</span>
              {EMPLOYEES.map(([slug, name]) => (
                <button
                  key={slug}
                  type="button"
                  aria-pressed={agentSlug === slug}
                  className={`flex-none rounded-full border px-[11px] py-[3px] text-[12.5px] active:scale-95 ${agentSlug === slug ? 'border-text bg-text text-surface' : 'border-border bg-transparent text-text-muted hover:bg-surface-hover hover:text-text'}`}
                  onClick={() => setAgentSlug((current) => (current === slug ? null : slug))}
                >
                  {name}
                </button>
              ))}
            </div>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {attachments.map((file) => (
                  <span key={file.id} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-surface-hover py-0.5 pr-1 pl-[9px] text-xs">
                    <span className="truncate">{file.name.length > 26 ? `${file.name.slice(0, 23)}…` : file.name}</span>
                    <button type="button" aria-label={`Remove ${file.name}`} className="grid size-5 place-items-center rounded-md text-text-muted hover:bg-border hover:text-text" onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))}>×</button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-end gap-1.5 rounded-[14px] border border-border bg-surface py-1.5 pr-1.5 pl-2.5 transition focus-within:border-primary focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-primary)_22%,transparent)]">
              <label className="sr-only" htmlFor="assistant-input">Message</label>
              <textarea
                id="assistant-input"
                ref={inputRef}
                rows={1}
                value={draft}
                placeholder={agentSlug ? `Ask ${EMPLOYEES.find(([slug]) => slug === agentSlug)?.[1] ?? 'AI Assistant'}…` : 'Ask AI Assistant…'}
                className="max-h-24 min-h-[38px] flex-1 resize-none overflow-y-auto border-0 bg-transparent py-2 text-sm text-text outline-none [scrollbar-width:none] placeholder:text-text-muted [&::-webkit-scrollbar]:hidden"
                onChange={(event) => {
                  setDraft(event.target.value)
                  event.target.style.height = 'auto'
                  event.target.style.height = `${Math.min(event.target.scrollHeight, 96)}px`
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    if (busy) return
                    if (slash && suggestions.length === 1 && draft.trim() !== `/${suggestions[0][0]}`) {
                      setDraft(`/${suggestions[0][0]} `)
                      return
                    }
                    void send(draft)
                  }
                }}
              />
              <button
                type={busy ? 'button' : 'submit'}
                aria-label={busy ? 'Stop' : 'Send'}
                title={configured ? (busy ? 'Stop response' : 'Send') : 'Available once the assistant is set up'}
                disabled={!busy && (!configured || !draft.trim())}
                className="grid size-9 flex-none place-items-center rounded-[10px] bg-primary text-on-primary active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                onClick={() => { if (busy) abortRef.current?.abort() }}
              >
                {busy ? <Square className="size-3.5 fill-current" /> : <ArrowUp className="size-[18px]" strokeWidth={2} />}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <label className="inline-flex cursor-pointer items-center gap-[5px] rounded-lg px-2 py-1 text-[12.5px] text-text-muted hover:bg-surface-hover hover:text-text">
                <Paperclip className="size-[15px]" strokeWidth={1.8} />
                Attach
                <input type="file" className="sr-only" onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  const body = new FormData()
                  body.set('file', file)
                  void api.post<{ data: { id: number } }>('/assistant/attachments', body)
                    .then((result) => setAttachments((current) => [...current, { id: result.data.id, name: file.name }]))
                    .catch((error) => toast.error(errorMessage(error)))
                }} />
              </label>
              <button
                type="button"
                aria-pressed={Boolean(context)}
                className={`inline-flex items-center gap-[5px] rounded-lg px-2 py-1 text-[12.5px] hover:bg-surface-hover hover:text-text ${context ? 'bg-surface-hover text-primary' : 'text-text-muted'}`}
                onClick={() => {
                  if (context) {
                    setUseContext(false)
                    setDroppedContext(true)
                    setSeedContext(null)
                  } else {
                    setUseContext(true)
                    setDroppedContext(false)
                  }
                }}
              >
                <svg viewBox="0 0 24 24" className="size-[15px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 9h8M8 13h5" /></svg>
                {context ? 'Using this page' : 'Use this page'}
              </button>
            </div>
          </form>
          {!narrow && !expanded && (
            <button
              type="button"
              aria-label="Resize"
              className="absolute right-0 bottom-0 size-3 cursor-se-resize"
              onPointerDown={(event) => {
                event.stopPropagation()
                const start = { x: event.clientX, y: event.clientY, width: box.width, height: box.height }
                const move = (ev: PointerEvent) => {
                  const width = Math.min(720, Math.max(320, start.width + ev.clientX - start.x))
                  const height = Math.min(900, Math.max(360, start.height + ev.clientY - start.y))
                  setBox((current) => ({ ...clamp(current.x, current.y, width, height), width, height }))
                }
                const up = () => {
                  window.removeEventListener('pointermove', move)
                  window.removeEventListener('pointerup', up)
                }
                window.addEventListener('pointermove', move)
                window.addEventListener('pointerup', up)
              }}
            />
          )}
        </section>
      )}
    </AssistantContextReact.Provider>
  )
}

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)')
    const update = () => setNarrow(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return narrow
}

function drag(
  event: ReactPointerEvent,
  origin: { x: number; y: number },
  moveTo: (next: { x: number; y: number }) => void,
  onClick?: () => void,
  size: { width: number; height: number } = { width: 48, height: 48 },
) {
  const start = { x: event.clientX, y: event.clientY }
  let moved = false
  const move = (ev: PointerEvent) => {
    if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 4) moved = true
    moveTo(clamp(origin.x + ev.clientX - start.x, origin.y + ev.clientY - start.y, size.width, size.height))
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    if (!moved) onClick?.()
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

export function AskAiButton({
  label = 'Ask AI',
  prompt,
  quote,
  context,
  onUse,
  attachmentIds,
}: {
  label?: string
  prompt?: string
  quote?: string
  context?: AssistantContext
  onUse?: (text: string) => void
  attachmentIds?: number[]
}) {
  const { can } = useAuth()
  const assistant = useAssistant()
  if (!can('assistant.use')) return null
  return (
    <Button size="sm" onClick={() => assistant.open({ prompt, quote, context, onUse, attachmentIds })}>
      <Sparkles /> {label}
    </Button>
  )
}
