import { useQuery } from '@tanstack/react-query'
import { Bookmark, Bug, Building2, ChevronRight, ChevronUp, Clock, FolderPlus, ListChecks, Menu, Moon, Plus, Rocket, Search, Sparkles, Sun, Tag, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useMatches, useNavigate } from 'react-router-dom'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { useAssistant } from '@/components/assistant/assistant'
import { NotesButton } from '@/components/notes/StickyNotes'
import { Button } from '@/components/ui/button'
import { DropdownMenu, MenuItem } from '@/components/ui/menu'
import { api } from '@/lib/api'
import { getTheme, setTheme, type Theme } from '@/lib/theme'
import type { ProjectDetail } from '@/lib/types'
import { cn } from '@/lib/utils'
import { usePublishedCrumbs } from './breadcrumbs'
import { usePins } from './pins'
import { TimerWidget } from './TimerWidget'
import { useUi } from './ui-context'

const CRUMB: Record<string, string> = {
  '': 'Overview',
  'my-day': 'My Daily Progress',
  activity: 'Activity',
  notifications: 'Notifications',
  files: 'Files',
  library: 'Accounts',
  clients: 'Clients',
  projects: 'Projects',
  tasks: 'Tasks',
  requirements: 'Requirements',
  issues: 'Issues',
  qa: 'QA & Testing',
  diagrams: 'Diagram Studio',
  presentations: 'Presentation Studio',
  knowledge: 'Knowledge',
  calendar: 'Calendar',
  messages: 'Messages',
  'follow-ups': 'Follow-ups',
  infrastructure: 'Infrastructure',
  portal: 'Portal',
  billing: 'Billing',
  maintenance: 'Maintenance',
  tickets: 'Tickets',
  agents: 'Agents',
  automations: 'Automations',
  reports: 'Reports',
  time: 'Time',
  workload: 'Workload',
  admin: 'Administration',
  settings: 'Settings',
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api.get<{ unread_count: number }>('/notifications/unread-count').then((r) => r.unread_count),
    refetchInterval: 60_000,
  })
}

function useCrumbs(): { label: string; to?: string }[] {
  const { pathname } = useLocation()
  const id = Number(useMatches().map((match) => match.params.projectId).find(Boolean))
  const { data } = useQuery({
    queryKey: ['project', id],
    queryFn: () => api.get<ProjectDetail>(`/projects/${id}`),
    enabled: id > 0,
  })

  if (data?.data) {
    const project = data.data
    return [
      { label: 'Projects', to: '/projects' },
      ...(project.client ? [{ label: project.client.name, to: `/clients/${project.client.id}` }] : []),
      { label: project.name, to: `/projects/${project.id}` },
    ]
  }

  const segment = pathname.split('/').filter(Boolean)[0] ?? ''
  return [{ label: CRUMB[segment] ?? 'Overview' }]
}

function BookmarkButton({ label }: { label: string }) {
  const { pathname, search } = useLocation()
  const { pins, toggle } = usePins()
  const to = `${pathname}${search}`
  const pinned = pins.some((pin) => pin.to === to)
  return (
    <Button aria-label={pinned ? 'Remove bookmark' : 'Bookmark this page'} aria-pressed={pinned} onClick={() => toggle({ to, label })}>
      <Bookmark className={cn(pinned && 'fill-current text-primary')} />
      <span className="hidden md:inline">{pinned ? 'Bookmarked' : 'Bookmark'}</span>
    </Button>
  )
}

export function Topbar({ onMenu, onHide }: { onMenu: () => void; onHide: () => void }) {
  const session = useSession()
  const { can } = useAuth()
  const { openPalette, openNewTask, openLogTime } = useUi()
  const assistant = useAssistant()
  const navigate = useNavigate()
  const pageCrumbs = usePublishedCrumbs()
  const routeCrumbs = useCrumbs()
  const crumbs = pageCrumbs ?? routeCrumbs
  const internal = !session.is_external
  const [theme, setThemeState] = useState<Theme>(getTheme())
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const themeLabel = dark ? 'Switch to light mode' : 'Switch to dark mode'

  const toggleTheme = () => {
    const next: Theme = dark ? 'light' : 'dark'
    setTheme(next)
    setThemeState(next)
  }

  return (
    <header className="flex h-13 shrink-0 items-center gap-3 border-b border-border bg-surface px-3 md:px-6">
      <Button size="icon" className="min-[900px]:hidden" aria-label="Open menu" onClick={onMenu}>
        <Menu />
      </Button>

      <nav className="flex min-w-0 items-center gap-1.5 text-text-muted" aria-label="Breadcrumb">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1
          return (
            <span key={`${crumb.label}-${index}`} className={cn('flex min-w-0 items-center gap-1.5', !last && 'max-md:hidden')}>
              {index > 0 && <ChevronRight className="size-3.5 shrink-0 max-md:hidden" aria-hidden />}
              {crumb.to && !last ? (
                <Link to={crumb.to} className="truncate hover:text-text">
                  {crumb.label}
                </Link>
              ) : (
                <span className={cn('truncate', last && 'font-medium text-text')}>{crumb.label}</span>
              )}
            </span>
          )
        })}
      </nav>

      <span className="flex-1" />

      {internal && <TimerWidget className="hidden md:flex" />}

      <button
        type="button"
        onClick={openPalette}
        className="hidden h-control shrink-0 items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm font-medium whitespace-nowrap hover:bg-surface-hover md:inline-flex"
      >
        <Search className="size-4 text-text-muted" aria-hidden />
        <span className="hidden xl:inline">Search or jump to</span>
        <kbd className="rounded-sm border border-border px-1.5 text-[11px] text-text-muted">Ctrl K</kbd>
      </button>
      <Button size="icon" className="md:hidden" aria-label="Search" onClick={openPalette}>
        <Search />
      </Button>

      <BookmarkButton label={crumbs[crumbs.length - 1]?.label ?? 'This page'} />

      <NotesButton />

      <Button aria-label={themeLabel} title={themeLabel} onClick={toggleTheme}>
        {dark ? <Sun /> : <Moon />}
        <span className="hidden md:inline">{dark ? 'Light' : 'Dark'}</span>
      </Button>

      {can('assistant.use') && (
        <Button aria-label="AI Assistant" onClick={() => assistant.open()}>
          <Sparkles />
          <span className="hidden sm:inline">Ask AI</span>
        </Button>
      )}

      {internal && (
        <DropdownMenu
          scroll={false}
          trigger={
            <Button variant="primary" aria-label="Create">
              <Plus />
              <span className="hidden sm:inline">New</span>
            </Button>
          }
        >
          <MenuItem icon={<Plus />} onSelect={() => openNewTask()}>
            Task
          </MenuItem>
          {can('requirements.create') && (
            <MenuItem icon={<ListChecks />} onSelect={() => navigate('/requirements?new=1')}>
              Requirement
            </MenuItem>
          )}
          {can('issues.create') && (
            <MenuItem icon={<Bug />} onSelect={() => navigate('/issues?new=1')}>
              Bug report
            </MenuItem>
          )}
          {can('deployments.create') && (
            <MenuItem icon={<Tag />} onSelect={() => navigate('/releases?new=1')}>
              Release
            </MenuItem>
          )}
          {(can('deployments.create') || can('deployments.deploy')) && (
            <MenuItem icon={<Rocket />} onSelect={() => navigate('/deployments?new=1')}>
              Deployment record
            </MenuItem>
          )}
          {can('projects.create') && (
            <MenuItem icon={<FolderPlus />} onSelect={() => navigate('/projects?new=1')}>
              Project
            </MenuItem>
          )}
          {can('clients.create') && (
            <MenuItem icon={<Building2 />} onSelect={() => navigate('/clients?new=1')}>
              Client
            </MenuItem>
          )}
          <MenuItem icon={<Clock />} onSelect={() => openLogTime()}>
            Log time
          </MenuItem>
          {can('users.invite') && (
            <MenuItem icon={<UserPlus />} onSelect={() => navigate('/admin/invitations?new=1')}>
              Invite people
            </MenuItem>
          )}
        </DropdownMenu>
      )}

      <Button size="icon" className="hidden min-[900px]:inline-flex" aria-label="Hide header" title="Hide header" onClick={onHide}>
        <ChevronUp />
      </Button>
    </header>
  )
}
