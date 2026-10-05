import { useQuery } from '@tanstack/react-query'
import { Command } from 'cmdk'
import { BookOpen, Bug, Building2, CheckSquare, Clock, CornerDownLeft, DraftingCompass, FileText, Folder, FolderKanban, Library, LifeBuoy, ListChecks, Pause, Play, Plus, Presentation, Receipt, Rocket, Star, Tag, User } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { CanvaLogo, DrawioLogo, FigmaLogo, WhiteboardLogo } from '@/components/brand/logos'
import { Spinner } from '@/components/ui/feedback'
import { visibleNavigation } from '@/config/navigation'
import { useDebounce } from '@/hooks/useDebounce'
import { useTimer } from '@/hooks/useTimer'
import { api } from '@/lib/api'
import type { SearchResult } from '@/lib/types'
import { useUi } from './ui-context'

const typeIcon = { task: CheckSquare, requirement: ListChecks, issue: Bug, release: Tag, invoice: Receipt, ticket: LifeBuoy, project: FolderKanban, client: Building2, user: User, document: FileText, wiki: BookOpen, article: Library, diagram: DraftingCompass, presentation: Presentation, file: Folder } as const
const typeLabel = { task: 'Tasks', requirement: 'Requirements', issue: 'Bugs', release: 'Releases', invoice: 'Invoices', ticket: 'Tickets', project: 'Projects', client: 'Clients', user: 'People', document: 'Documents', wiki: 'Wiki', article: 'Articles', diagram: 'Diagrams', presentation: 'Presentations', file: 'Files' } as const

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const session = useSession()
  const { can } = useAuth()
  const navigate = useNavigate()
  const { openNewTask, openLogTime, openTask } = useUi()
  const timer = useTimer()
  const [search, setSearch] = useState('')
  const term = useDebounce(search.trim(), 200)

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['search', term],
    queryFn: ({ signal }) => api.get<{ data: SearchResult[] }>('/search', { q: term }, signal).then((r) => r.data),
    enabled: open && term.length >= 2,
    staleTime: 30_000,
  })

  const close = () => {
    onOpenChange(false)
    setSearch('')
  }

  const run = (action: () => void) => {
    close()
    action()
  }

  const grouped = (['task', 'issue', 'requirement', 'release', 'invoice', 'ticket', 'diagram', 'presentation', 'file', 'document', 'wiki', 'article', 'project', 'client', 'user'] as const)
    .map((type) => ({ type, items: results.filter((result) => result.type === type) }))
    .filter((group) => group.items.length > 0)

  const internal = !session.is_external
  const pages = visibleNavigation(can, session.is_external).flatMap((section) => section.items)

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/40 data-[state=open]:animate-in" />
        <DialogPrimitive.Content className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-md border border-slate-200 bg-white shadow-xl data-[state=open]:animate-in dark:border-slate-800 dark:bg-slate-900">
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Search tasks, bugs, requirements, releases, projects, clients and people, or run an action.</DialogPrimitive.Description>
          <Command shouldFilter={term.length < 2} loop className="flex flex-col">
            <div className="flex items-center border-b border-slate-200 px-3 dark:border-slate-800">
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder="Search tasks (TCC-12), bugs, releases (v1.4), projects, people…"
                className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
              {isFetching && <Spinner className="size-3.5" />}
            </div>
            <Command.List className="scrollbar-thin max-h-[55vh] overflow-y-auto p-1.5 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:uppercase">
              <Command.Empty className="px-3 py-6 text-center text-slate-500">{term.length >= 2 && !isFetching ? 'No results.' : 'Type to search.'}</Command.Empty>

              {grouped.map((group) => {
                const Icon = typeIcon[group.type]
                return (
                  <Command.Group key={group.type} heading={typeLabel[group.type]}>
                    {group.items.map((result) => (
                      <PaletteItem
                        key={`${result.type}-${result.id}`}
                        value={`${result.type}-${result.id}-${result.title}`}
                        onSelect={() => run(() => (result.type === 'task' ? openTask(result.id) : navigate(result.link)))}
                      >
                        <Icon className="size-3.5 text-slate-400" />
                        <span className="min-w-0 flex-1 truncate">{result.title}</span>
                        {result.subtitle && <span className="max-w-[40%] truncate text-xs text-slate-400">{result.subtitle}</span>}
                      </PaletteItem>
                    ))}
                  </Command.Group>
                )
              })}

              {term.length < 2 && (
                <>
                  {internal && (
                    <Command.Group heading="Actions">
                      <PaletteItem value="new task create" onSelect={() => run(() => openNewTask())}>
                        <Plus className="size-3.5 text-slate-400" />
                        <span className="flex-1">New task</span>
                        <Kbd>C</Kbd>
                      </PaletteItem>
                      {timer.running ? (
                        <PaletteItem value="pause timer stop" onSelect={() => run(() => void timer.pause())}>
                          <Pause className="size-3.5 text-slate-400" />
                          <span className="flex-1">Pause timer</span>
                          <Kbd>T</Kbd>
                        </PaletteItem>
                      ) : timer.state?.last ? (
                        <PaletteItem value="resume timer start" onSelect={() => run(() => void timer.resume())}>
                          <Play className="size-3.5 text-slate-400" />
                          <span className="flex-1">Resume timer</span>
                          <Kbd>T</Kbd>
                        </PaletteItem>
                      ) : null}
                      <PaletteItem value="log time manual entry" onSelect={() => run(() => openLogTime())}>
                        <Clock className="size-3.5 text-slate-400" />
                        <span className="flex-1">Log time</span>
                      </PaletteItem>
                      {can('presentations.view') && (
                        <PaletteItem value="explore with canva presentation studio" onSelect={() => run(() => navigate('/presentations/canva'))}>
                          <CanvaLogo className="size-3.5" />
                          <span className="flex-1">Explore with Canva</span>
                        </PaletteItem>
                      )}
                      {can('presentations.view') && (
                        <PaletteItem value="explore with figma presentation studio" onSelect={() => run(() => navigate('/presentations/figma'))}>
                          <FigmaLogo className="size-3.5" />
                          <span className="flex-1">Explore with Figma</span>
                        </PaletteItem>
                      )}
                      {can('diagrams.view') && (
                        <PaletteItem value="create with draw.io diagram studio" onSelect={() => run(() => navigate('/diagrams/drawio'))}>
                          <DrawioLogo className="size-3.5" />
                          <span className="flex-1">Create with Draw.io</span>
                        </PaletteItem>
                      )}
                      {can('diagrams.view') && (
                        <PaletteItem value="discuss with whiteboard diagram studio" onSelect={() => run(() => navigate('/diagrams/whiteboard'))}>
                          <WhiteboardLogo className="size-3.5" />
                          <span className="flex-1">Discuss with Whiteboard</span>
                        </PaletteItem>
                      )}
                      {can('projects.create') && (
                        <PaletteItem value="new project create" onSelect={() => run(() => navigate('/projects?new=1'))}>
                          <FolderKanban className="size-3.5 text-slate-400" />
                          <span className="flex-1">New project</span>
                        </PaletteItem>
                      )}
                      {can('clients.create') && (
                        <PaletteItem value="new client create" onSelect={() => run(() => navigate('/clients?new=1'))}>
                          <Building2 className="size-3.5 text-slate-400" />
                          <span className="flex-1">New client</span>
                        </PaletteItem>
                      )}
                      {can('requirements.create') && (
                        <PaletteItem value="new requirement create" onSelect={() => run(() => navigate('/requirements?new=1'))}>
                          <ListChecks className="size-3.5 text-slate-400" />
                          <span className="flex-1">New requirement</span>
                        </PaletteItem>
                      )}
                      {can('issues.create') && (
                        <PaletteItem value="report bug issue create" onSelect={() => run(() => navigate('/issues?new=1'))}>
                          <Bug className="size-3.5 text-slate-400" />
                          <span className="flex-1">Report a bug</span>
                        </PaletteItem>
                      )}
                      {can('deployments.create') && (
                        <PaletteItem value="new release draft changelog version" onSelect={() => run(() => navigate('/releases?new=1'))}>
                          <Tag className="size-3.5 text-slate-400" />
                          <span className="flex-1">New release</span>
                        </PaletteItem>
                      )}
                      {can('files.view') && (
                        <PaletteItem value="upload file files" onSelect={() => run(() => navigate('/files?upload=1'))}>
                          <Folder className="size-3.5 text-slate-400" />
                          <span className="flex-1">Upload file</span>
                        </PaletteItem>
                      )}
                      {can('files.upload') && (
                        <PaletteItem value="new folder files" onSelect={() => run(() => navigate('/files?folder=1'))}>
                          <Plus className="size-3.5 text-slate-400" />
                          <span className="flex-1">New folder</span>
                        </PaletteItem>
                      )}
                      {can('files.view') && (
                        <PaletteItem value="search files recent starred shared project" onSelect={() => run(() => navigate('/files/recent'))}>
                          <Star className="size-3.5 text-slate-400" />
                          <span className="flex-1">Open recent files</span>
                        </PaletteItem>
                      )}
                      {can('files.view') && (
                        <PaletteItem value="starred files" onSelect={() => run(() => navigate('/files/starred'))}>
                          <Star className="size-3.5 text-slate-400" />
                          <span className="flex-1">Open starred files</span>
                        </PaletteItem>
                      )}
                      {can('files.view') && (
                        <PaletteItem value="project files" onSelect={() => run(() => navigate('/files/projects'))}>
                          <FolderKanban className="size-3.5 text-slate-400" />
                          <span className="flex-1">Go to project files</span>
                        </PaletteItem>
                      )}
                      {can('files.view') && (
                        <PaletteItem value="shared files" onSelect={() => run(() => navigate('/files/shared'))}>
                          <FileText className="size-3.5 text-slate-400" />
                          <span className="flex-1">Go to shared files</span>
                        </PaletteItem>
                      )}
                      {(can('deployments.create') || can('deployments.deploy')) && (
                        <PaletteItem value="record deployment deploy" onSelect={() => run(() => navigate('/deployments?new=1'))}>
                          <Rocket className="size-3.5 text-slate-400" />
                          <span className="flex-1">Record a deployment</span>
                        </PaletteItem>
                      )}
                    </Command.Group>
                  )}
                  <Command.Group heading="Go to">
                    {pages.map((page) => (
                      <PaletteItem key={page.to} value={`go ${page.label}`} onSelect={() => run(() => navigate(page.to))}>
                        <page.icon className="size-3.5 text-slate-400" />
                        <span className="flex-1">{page.label}</span>
                      </PaletteItem>
                    ))}
                  </Command.Group>
                </>
              )}
            </Command.List>
            <div className="flex items-center gap-3 border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-400 dark:border-slate-800">
              <span className="flex items-center gap-1">
                <CornerDownLeft className="size-3" /> open
              </span>
              <span>↑↓ navigate</span>
              <span>esc close</span>
            </div>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function PaletteItem({ value, onSelect, children }: { value: string; onSelect: () => void; children: ReactNode }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex h-8 cursor-default items-center gap-2 rounded px-2 text-sm select-none data-[selected=true]:bg-slate-100 dark:data-[selected=true]:bg-slate-800"
    >
      {children}
    </Command.Item>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-slate-200 px-1 font-mono text-[10px] text-slate-400 dark:border-slate-700">{children}</kbd>
}
