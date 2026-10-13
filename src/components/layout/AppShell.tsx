import { ChevronDown } from 'lucide-react'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '@/auth/AuthProvider'
import { AssistantRoot } from '@/components/assistant/assistant'
import { PageLoader } from '@/components/ui/feedback'
import { FloatingNotes } from '@/components/notes/StickyNotes'
import { StickyNotesProvider } from '@/components/notes/sticky-notes-context'
import { TaskDrawer } from '@/components/tasks/TaskDrawer'
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog'
import { LogTimeDialog } from '@/components/time/LogTimeDialog'
import { useTimer } from '@/hooks/useTimer'
import { CommandPalette } from './CommandPalette'
import { MobileNav } from './MobileNav'
import { PinProvider } from './pins'
import { useRouteDocumentTitle } from '@/lib/page-meta'
import { ContextNav, NavMenuProvider, WorkspaceRail, pageTitleForLocation } from './Sidebar'
import { Topbar } from './Topbar'
import { UiContext, type LogTimeDefaults, type NewTaskDefaults, type UiValue } from './ui-context'

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.closest('[role="dialog"]') !== null
}

export function AppShell() {
  const session = useSession()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [navOpen, setNavOpen] = useState(false)
  const [headerHidden, setHeaderHidden] = useState(false)
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width: 900px)').matches)
  const [navPath, setNavPath] = useState(pathname)
  const menuOpen = navOpen && navPath === pathname
  const [searchParams, setSearchParams] = useSearchParams()
  const screen = pageTitleForLocation(pathname, searchParams.toString())
  useRouteDocumentTitle(screen.label, screen.querySpecific)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [newTask, setNewTask] = useState<{ open: boolean; defaults?: NewTaskDefaults }>({ open: false })
  const [logTime, setLogTime] = useState<{ open: boolean; defaults?: LogTimeDefaults }>({ open: false })
  const timer = useTimer()
  const internal = !session.is_external

  const taskId = Number(searchParams.get('task')) || null

  const openTask = useCallback(
    (id: number) =>
      setSearchParams(
        (params) => {
          params.set('task', String(id))
          return params
        },
        { state: taskId && taskId !== id ? { fromTask: taskId } : null },
      ),
    [setSearchParams, taskId],
  )

  const closeTask = useCallback(
    () =>
      setSearchParams((params) => {
        params.delete('task')
        return params
      }),
    [setSearchParams],
  )

  const ui = useMemo<UiValue>(
    () => ({
      openPalette: () => setPaletteOpen(true),
      openNewTask: (defaults) => setNewTask({ open: true, defaults }),
      openLogTime: (defaults) => setLogTime({ open: true, defaults }),
      openTask,
    }),
    [openTask],
  )

  const pendingG = useRef(false)
  const timerRef = useRef(timer)
  useEffect(() => {
    timerRef.current = timer
  })

  useEffect(() => {
    const media = window.matchMedia('(min-width: 900px)')
    const sync = () => {
      setDesktop(media.matches)
      if (!media.matches) setHeaderHidden(false)
    }
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        window.dispatchEvent(new Event('assistant-toggle'))
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return

      const key = event.key.toLowerCase()
      if (pendingG.current) {
        pendingG.current = false
        const routes: Record<string, string> = { d: '/', m: '/my-day', p: '/projects', t: '/tasks', c: '/clients', n: '/notifications' }
        if (routes[key]) {
          event.preventDefault()
          navigate(routes[key])
        }
        return
      }
      if (key === 'g') {
        pendingG.current = true
        window.setTimeout(() => (pendingG.current = false), 1000)
      } else if (key === 'c' && internal) {
        event.preventDefault()
        setNewTask({ open: true })
      } else if (key === 't' && internal) {
        const { running, state, pause, resume } = timerRef.current
        if (running) void pause()
        else if (state?.last) void resume()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate, internal])

  return (
    <AssistantRoot>
    <UiContext.Provider value={ui}>
      <PinProvider>
      <StickyNotesProvider>
      <div className="flex h-dvh overflow-hidden bg-canvas">
        <NavMenuProvider>
          <WorkspaceRail />
          <ContextNav open={menuOpen} onClose={() => setNavOpen(false)} />
        </NavMenuProvider>
        {menuOpen && <button type="button" className="fixed inset-0 z-10 bg-overlay min-[900px]:hidden" aria-label="Close menu" onClick={() => setNavOpen(false)} />}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {desktop && headerHidden ? (
            <button
              type="button"
              aria-label="Show header"
              title="Show header"
              onClick={() => setHeaderHidden(false)}
              className="absolute top-0 left-1/2 z-30 flex h-5 w-10 -translate-x-1/2 items-center justify-center rounded-b-md border border-t-0 border-border bg-surface text-text-muted shadow-md hover:text-text"
            >
              <ChevronDown className="size-4" aria-hidden />
            </button>
          ) : (
            <Topbar
              onHide={() => setHeaderHidden(true)}
              onMenu={() => {
                setNavPath(pathname)
                setNavOpen(true)
              }}
            />
          )}
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-16 min-[900px]:pb-0">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
      <MobileNav />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      {internal && <TaskFormDialog open={newTask.open} defaults={newTask.defaults} onOpenChange={(open) => setNewTask((s) => ({ ...s, open }))} />}
      {internal && <LogTimeDialog open={logTime.open} defaults={logTime.defaults} onOpenChange={(open) => setLogTime((s) => ({ ...s, open }))} />}
      <TaskDrawer taskId={taskId} onClose={closeTask} />
      <FloatingNotes />
      </StickyNotesProvider>
      </PinProvider>
    </UiContext.Provider>
    </AssistantRoot>
  )
}
