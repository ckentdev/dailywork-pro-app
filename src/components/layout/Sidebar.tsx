import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  AlignLeft,
  ArrowLeft,
  ArrowLeftRight,
  Ban,
  Bell,
  Bookmark,
  Bot,
  BookOpen,
  Box,
  Briefcase,
  Bug,
  Calculator,
  Calendar,
  Check,
  CheckSquare,
  ChevronsUpDown,
  Code2,
  DraftingCompass,
  Eye,
  FileText,
  Flag,
  FlaskConical,
  Folder,
  Globe,
  HardDrive,
  FolderKanban,
  FileCode,
  Key,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogOut,
  MessageSquare,
  Monitor,
  Moon,
  Pin as PinIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Presentation,
  Plus,
  Trash2,
  Receipt,
  ScrollText,
  Rocket,
  Server,
  Settings,
  Shield,
  Sun,
  Tag,
  Timer,
  User,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useMatches, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui/avatar'
import { OrganizationLogo } from '@/components/ui/organization-logo'
import { CanvaLogo, DrawioLogo, FigmaLogo, WhiteboardLogo } from '@/components/brand/logos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuLabel, MenuSeparator, Tooltip } from '@/components/ui/menu'
import { Pagination } from '@/components/ui/page'
import { navigation, visibleNavigation } from '@/config/navigation'
import { api, errorMessage } from '@/lib/api'
import { useResolvedImage } from '@/lib/image-src'
import { getTheme, setTheme } from '@/lib/theme'
import type { Activity as ActivityRecord, Dashboard, OrganizationSummary, Paginated, Project, ProjectDetail, Resource, Task } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useUnreadCount } from './Topbar'
import { CreateOrganizationDialog, DeleteOrganizationDialog, RenameOrganizationDialog } from './CreateOrganizationDialog'
import { usePins, type Pin } from './pins'
import { usePublishedCrumbs } from './breadcrumbs'
import { isRecentTarget, RECENT_LIMIT, recordRecent, useGroupRecents, type RecentItem } from './recents'

interface SideItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  count?: number
  section?: string
}

interface NavEntry {
  path: string
  end?: boolean
  label?: string
  icon?: LucideIcon
  section?: string
  /** Visible when this navigation path is allowed. Defaults to the entry path without a query. */
  gate?: string
  internalOnly?: boolean
}

interface NavGroup {
  id: string
  label: string
  icon: LucideIcon
  cluster: string
  items: SideItem[]
}

const GROUP_DEFS: { id: string; label: string; icon: LucideIcon; cluster: string; to: NavEntry[] }[] = [
  {
    id: 'home',
    label: 'Home',
    icon: LayoutDashboard,
    cluster: 'personal',
    to: [
      { path: '/', end: true },
      { path: '/my-day', end: true },
      { path: '/?work=overdue', label: 'Overdue', icon: AlertTriangle, section: 'My work', gate: '/' },
      { path: '/?work=due_today', label: 'Due today', icon: Calendar, section: 'My work', gate: '/' },
      { path: '/?work=in_progress', label: 'In progress', icon: Timer, section: 'My work', gate: '/' },
      { path: '/?work=high_priority', label: 'High priority', icon: Flag, section: 'My work', gate: '/' },
      { path: '/?work=blocked', label: 'Blocked', icon: Ban, section: 'My work', gate: '/' },
      { path: '/?work=for_review', label: 'For review', icon: Eye, section: 'My work', gate: '/' },
      { path: '/?work=client_review', label: 'Client review', icon: Users, section: 'My work', gate: '/' },
    ],
  },
  {
    id: 'inbox',
    label: 'Inbox',
    icon: Bell,
    cluster: 'personal',
    to: [
      { path: '/activity', end: true },
      { path: '/notifications', end: true, label: 'All notifications' },
      { path: '/notifications?unread=1', label: 'Unread', icon: Bell, gate: '/notifications' },
    ],
  },
  {
    id: 'work',
    label: 'Work',
    icon: FolderKanban,
    cluster: 'delivery',
    to: [
      { path: '/projects', end: true },
      { path: '/tasks' },
      { path: '/tasks?assignee=me', label: 'My tasks', icon: User, gate: '/tasks' },
      { path: '/clients', end: true },
      { path: '/clients/contacts' },
    ],
  },
  {
    id: 'plan',
    label: 'Plan',
    icon: ListChecks,
    cluster: 'delivery',
    to: [
      { path: '/requirements', label: 'Active', section: 'Requirements' },
      { path: '/requirements?awaiting=me', label: 'Awaiting my approval', icon: ListChecks, section: 'Requirements', gate: '/requirements' },
      { path: '/issues', label: 'Open', section: 'Issues' },
      { path: '/issues?view=mine', label: 'Assigned to me', icon: Bug, section: 'Issues', gate: '/issues', internalOnly: true },
      { path: '/issues?view=reported', label: 'Reported by me', icon: Bug, section: 'Issues', gate: '/issues' },
      { path: '/qa', section: 'Quality' },
    ],
  },
  {
    id: 'build',
    label: 'Build',
    icon: Rocket,
    cluster: 'delivery',
    to: [
      { path: '/releases', label: 'All releases' },
      { path: '/releases?status=draft', label: 'Drafts', icon: Tag, gate: '/releases' },
      { path: '/deployments' },
      { path: '/infrastructure', label: 'Servers', icon: Server, section: 'Infrastructure' },
      { path: '/infrastructure?tab=domains', label: 'Domains', icon: Globe, section: 'Infrastructure', gate: '/infrastructure' },
      { path: '/infrastructure?tab=backups', label: 'Backups', icon: HardDrive, section: 'Infrastructure', gate: '/infrastructure' },
    ],
  },
  {
    id: 'library',
    label: 'Library',
    icon: Folder,
    cluster: 'delivery',
    to: [
      { path: '/files' },
      { path: '/knowledge', label: 'Documents', icon: FileText, section: 'Knowledge' },
      { path: '/knowledge?tab=wiki', label: 'Wiki', icon: BookOpen, section: 'Knowledge', gate: '/knowledge' },
      { path: '/knowledge?tab=articles', label: 'Articles', icon: FileText, section: 'Knowledge', gate: '/knowledge' },
      { path: '/knowledge?tab=decisions', label: 'Decisions', icon: Flag, section: 'Knowledge', gate: '/knowledge' },
      { path: '/library/accounts', label: 'Credentials', icon: KeyRound, section: 'Accounts' },
      { path: '/library/api-keys', label: 'API Keys', icon: Key, section: 'Accounts' },
      { path: '/library/env', label: 'ENV Files', icon: FileCode, section: 'Accounts' },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    icon: Timer,
    cluster: 'operations',
    to: [
      { path: '/time', end: true },
      { path: '/time/timesheets' },
      { path: '/workload', label: 'Everyone', section: 'Workload' },
      { path: '/workload?view=overloaded', label: 'Overloaded', icon: AlertTriangle, section: 'Workload', gate: '/workload' },
      { path: '/workload?view=available', label: 'Has capacity', icon: Users, section: 'Workload', gate: '/workload' },
      { path: '/time/reports' },
      { path: '/calendar' },
    ],
  },
  {
    id: 'communicate',
    label: 'Communicate',
    icon: MessageSquare,
    cluster: 'operations',
    to: [
      { path: '/messages' },
      { path: '/follow-ups', label: 'Open', section: 'Follow-ups' },
      { path: '/follow-ups?status=done', label: 'Completed', icon: CheckSquare, section: 'Follow-ups', gate: '/follow-ups' },
      { path: '/tickets' },
      { path: '/portal' },
    ],
  },
  {
    id: 'business',
    label: 'Business & Maintenance',
    icon: Briefcase,
    cluster: 'operations',
    to: [
      { path: '/billing/overview', label: 'Overview', icon: LayoutDashboard, gate: '/billing', end: true },
      { path: '/billing', label: 'Invoices', icon: Receipt, section: 'Billing' },
      { path: '/billing?tab=proposals', label: 'Proposals', icon: FileText, section: 'Billing', gate: '/billing' },
      { path: '/billing?tab=contracts', label: 'Contracts', icon: FileText, section: 'Billing', gate: '/billing' },
      { path: '/billing?tab=expenses', label: 'Expenses', icon: Receipt, section: 'Billing', gate: '/billing', internalOnly: true },
      { path: '/billing/income', label: 'Income', icon: Wallet, section: 'Billing', gate: '/billing/income', internalOnly: true },
      { path: '/billing/settings', label: 'Business settings', icon: Settings, section: 'Billing', gate: '/billing/settings', internalOnly: true },
      { path: '/billing/templates', label: 'Invoice templates', icon: ScrollText, section: 'Templates', gate: '/billing', internalOnly: true },
      { path: '/billing/templates/proposals', label: 'Proposal templates', icon: ScrollText, section: 'Templates', gate: '/billing', internalOnly: true },
      { path: '/billing/templates/contracts', label: 'Contract templates', icon: ScrollText, section: 'Templates', gate: '/billing', internalOnly: true },
      { path: '/billing/convert', label: 'Currency', icon: ArrowLeftRight, section: 'Tools', gate: '/billing', internalOnly: true },
      { path: '/billing/quote', label: 'Quotation', icon: Calculator, section: 'Tools', gate: '/billing', internalOnly: true },
      { path: '/maintenance', section: 'Maintenance' },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    icon: Presentation,
    cluster: 'operations',
    to: [
      { path: '/diagrams/drawio', label: 'Create with Draw.io', icon: DrawioLogo as LucideIcon, section: 'Diagram Studio', gate: '/diagrams' },
      { path: '/diagrams/whiteboard', label: 'Discuss with Whiteboard', icon: WhiteboardLogo as LucideIcon, section: 'Diagram Studio', gate: '/diagrams' },
      { path: '/presentations/canva', label: 'Explore with Canva', icon: CanvaLogo as LucideIcon, section: 'Presentation Studio', gate: '/presentations' },
      { path: '/presentations/figma', label: 'Explore with Figma', icon: FigmaLogo as LucideIcon, section: 'Presentation Studio', gate: '/presentations' },
    ],
  },
  { id: 'intelligence', label: 'Intelligence', icon: Bot, cluster: 'system', to: [{ path: '/agents' }, { path: '/automations' }, { path: '/reports' }] },
  {
    id: 'admin',
    label: 'Administration',
    icon: Shield,
    cluster: 'system',
    to: [
      { path: '/admin', end: true },
      { path: '/admin/users' },
      { path: '/admin/invitations' },
      { path: '/admin/teams' },
      { path: '/admin/roles' },
      { path: '/admin/audit' },
      { path: '/admin/integrations' },
      { path: '/admin/settings' },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    icon: User,
    cluster: 'system',
    to: [
      { path: '/settings/profile', label: 'Profile', icon: User, gate: '/settings/profile' },
      { path: '/settings/security', label: 'Security', icon: KeyRound, gate: '/settings/profile' },
      { path: '/settings/availability', label: 'Availability', icon: Calendar, gate: '/settings/profile' },
      { path: '/settings/notifications', label: 'Notifications', icon: Bell, gate: '/settings/profile' },
    ],
  },
]

function visibleGroups(can: (permission: string) => boolean, isExternal: boolean): NavGroup[] {
  const byPath = new Map(visibleNavigation(can, isExternal).flatMap((section) => section.items).map((item) => [item.to, item]))
  return GROUP_DEFS.flatMap((group) => {
    const items = group.to.flatMap((entry) => {
      if (entry.internalOnly && isExternal) return []
      const gate = entry.gate ?? entry.path.split('?')[0]
      const source = byPath.get(gate)
      if (!source) return []
      return [{ to: entry.path, label: entry.label ?? source.label, icon: entry.icon ?? source.icon, end: entry.end, section: entry.section }]
    })
    return items.length > 0 ? [{ id: group.id, label: group.label, icon: group.icon, cluster: group.cluster, items }] : []
  })
}

function itemPath(to: string) {
  return to.split('?')[0]
}

function matchGroup(pathname: string, groups: NavGroup[]): string | null {
  if (pathname.startsWith('/settings')) return groups.some((group) => group.id === 'account') ? 'account' : null
  let best: { id: string; length: number } | null = null
  for (const group of groups) {
    for (const item of group.items) {
      const path = itemPath(item.to)
      const hit = path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)
      if (hit && (!best || path.length > best.length)) best = { id: group.id, length: path.length }
    }
  }
  return best?.id ?? null
}

const PROJECT_SECTIONS: Record<string, string> = {
  '': 'Overview',
  tasks: 'Tasks',
  board: 'Board',
  requirements: 'Requirements',
  timeline: 'Timeline',
  repository: 'Repository',
  modules: 'Modules',
  releases: 'Releases',
  deployments: 'Deployments',
  issues: 'Issues',
  qa: 'QA & Testing',
  files: 'Files',
  docs: 'Docs',
  members: 'Members',
  calendar: 'Calendar',
  activity: 'Activity',
  time: 'Time',
  billing: 'Billing',
  tickets: 'Tickets',
}

const QUOTE_SECTIONS: Record<string, string> = {
  '': 'Quotation',
  calculator: 'Calculator',
  assistant: 'AI Assistant',
  lifecycle: 'Lifecycle',
  wiki: 'Wiki',
  saved: 'Saved calculations',
  settings: 'Quotation settings',
}

/** The name of the current screen, including filtered views such as Overdue or Proposals. */
export function pageTitleForLocation(pathname: string, search: string): { label: string; querySpecific: boolean } {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const quote = pathname.match(/^\/billing\/quote(?:\/([^/]+))?/)
  if (quote) {
    const section = quote[1] ?? ''
    if (section in QUOTE_SECTIONS) return { label: QUOTE_SECTIONS[section], querySpecific: false }
  }

  const project = pathname.match(/^\/projects\/\d+(?:\/([^/]+))?/)
  if (project) {
    const section = project[1] ?? ''
    if (section === 'diagrams') {
      return { label: pathname.includes('/whiteboard') ? 'Discuss with Whiteboard' : 'Create with Draw.io', querySpecific: false }
    }
    if (section === 'presentations') {
      return { label: pathname.includes('/figma') ? 'Explore with Figma' : 'Explore with Canva', querySpecific: false }
    }
    return { label: PROJECT_SECTIONS[section] ?? 'Project', querySpecific: false }
  }

  const byPath = new Map(navigation.flatMap((section) => section.items).map((item) => [item.to, item.label]))
  let best: { label: string; score: number; querySpecific: boolean } | null = null
  for (const group of GROUP_DEFS) {
    for (const entry of group.to) {
      const [path, query = ''] = entry.path.split('?')
      const gate = entry.gate ?? path
      const label = entry.label ?? byPath.get(gate) ?? byPath.get(path)
      if (!label) continue
      const pathHit = path === '/' ? pathname === '/' : pathname === path || (!entry.end && pathname.startsWith(`${path}/`))
      if (!pathHit) continue
      const required = new URLSearchParams(query)
      let matchedParams = 0
      let missing = false
      required.forEach((value, key) => {
        if (params.get(key) !== value) missing = true
        else matchedParams += 1
      })
      if (missing) continue
      const score = path.length * 10 + matchedParams * 100 + (pathname === path ? 5 : 0)
      if (!best || score > best.score) best = { label, score, querySpecific: matchedParams > 0 }
    }
  }

  if (pathname.startsWith('/presentations/canva/callback')) return { label: 'Connecting Canva', querySpecific: false }
  if (pathname.startsWith('/presentations/figma/callback')) return { label: 'Connecting Figma', querySpecific: false }
  if (pathname.startsWith('/github/setup')) return { label: 'GitHub', querySpecific: false }
  if (pathname.startsWith('/people/')) return { label: 'Person', querySpecific: false }
  if (best) return { label: best.label, querySpecific: best.querySpecific }
  return { label: 'Page not found', querySpecific: false }
}

const SUBMENU_KEY = 'dailywork.sidebar.submenu'

interface NavMenuValue {
  groups: NavGroup[]
  activeId: string
  openGroup: (id: string) => void
  showProject: boolean
  projectId: number
  backToGroup: () => void
  pickingGroup: boolean
  openGroupPicker: () => void
  submenuOpen: boolean
  toggleSubmenu: () => void
}

const NavMenuContext = createContext<NavMenuValue | null>(null)

function useNavMenu() {
  const value = useContext(NavMenuContext)
  if (!value) throw new Error('Navigation is unavailable')
  return value
}

export function NavMenuProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const session = useSession()
  const { can } = useAuth()
  const groups = visibleGroups(can, session.is_external)
  const matched = matchGroup(pathname, groups)
  const [sticky, setSticky] = useState(matched ?? 'home')
  if (matched && sticky !== matched) setSticky(matched)
  const routeGroup = matched ?? sticky
  const routeProjectId = Number(useMatches().map((match) => match.params.projectId).find(Boolean)) || 0
  const taskDetailId = Number(pathname.match(/^\/tasks\/(\d+)$/)?.[1] ?? 0)
  const taskProject = useQuery({
    queryKey: ['task', taskDetailId],
    queryFn: () => api.get<Resource<Task>>(`/tasks/${taskDetailId}`),
    enabled: taskDetailId > 0,
    select: (response) => response.data.project?.id ?? 0,
  })
  const taskProjectId = taskProject.data ?? 0
  const [heldProjectId, setHeldProjectId] = useState(0)
  const projectId = routeProjectId || taskProjectId || (taskDetailId > 0 && taskProject.isPending ? heldProjectId : 0)
  if (projectId !== heldProjectId) setHeldProjectId(projectId)
  const [opened, setOpened] = useState<{ id: string; path: string } | null>(null)
  const [pickingPath, setPickingPath] = useState<string | null>(null)
  const [submenuOpen, setSubmenuOpen] = useState(() => {
    try {
      return localStorage.getItem(SUBMENU_KEY) !== 'hidden'
    } catch {
      return true
    }
  })
  const activeId = opened?.path === pathname ? opened.id : routeGroup
  const showProject = projectId > 0 && activeId === 'work'
  const pickingGroup = pickingPath === pathname

  const toggleSubmenu = () => {
    setSubmenuOpen((open) => {
      const next = !open
      try {
        localStorage.setItem(SUBMENU_KEY, next ? 'shown' : 'hidden')
      } catch {
        /* The menu still toggles for this visit. */
      }
      return next
    })
  }

  return (
    <NavMenuContext.Provider
      value={{
        groups,
        activeId,
        openGroup: (id) => {
          setPickingPath(null)
          setOpened({ id, path: pathname })
          setSubmenuOpen(true)
          try {
            localStorage.setItem(SUBMENU_KEY, 'shown')
          } catch {
            /* Opening a group still shows the menu. */
          }
        },
        showProject,
        projectId,
        backToGroup: () => {
          setOpened(null)
          navigate('/projects')
        },
        pickingGroup,
        openGroupPicker: () => setPickingPath(pathname),
        submenuOpen,
        toggleSubmenu,
      }}
    >
      {children}
    </NavMenuContext.Provider>
  )
}

const PIN_LIMIT = 7

const itemClass =
  'relative flex h-control w-full items-center justify-start gap-2.5 rounded-md px-2.5 text-left text-sm text-text hover:bg-surface-hover aria-[current=page]:bg-primary-subtle aria-[current=page]:font-semibold aria-[current=page]:text-primary aria-[current=page]:hover:bg-primary-subtle aria-[current=page]:before:absolute aria-[current=page]:before:top-1.5 aria-[current=page]:before:bottom-1.5 aria-[current=page]:before:-left-3 aria-[current=page]:before:w-[3px] aria-[current=page]:before:rounded-r-[3px] aria-[current=page]:before:bg-primary aria-[current=page]:before:content-[""] [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:[stroke-width:1.8px]'

function SideHeading({ children, first = false, className }: { children: ReactNode; first?: boolean; className?: string }) {
  return <p className={cn('mb-1 px-2.5 text-xs font-semibold tracking-wide text-text uppercase', !first && 'mt-3.5', className)}>{children}</p>
}

const PROJECT_PIN_ICONS: [string, LucideIcon][] = [
  ['/tasks', CheckSquare],
  ['/board', FolderKanban],
  ['/requirements', ListChecks],
  ['/timeline', AlignLeft],
  ['/repository', Code2],
  ['/modules', Box],
  ['/diagrams', DraftingCompass],
  ['/presentations', Presentation],
  ['/releases', Tag],
  ['/deployments', Rocket],
  ['/issues', Bug],
  ['/qa', FlaskConical],
  ['/files', Folder],
  ['/docs', BookOpen],
  ['/members', Users],
  ['/calendar', Calendar],
  ['/activity', Activity],
  ['/time', Timer],
  ['/billing', Briefcase],
  ['/tickets', LifeBuoy],
]

function pinIcon(to: string, catalog: { to: string; icon: LucideIcon }[]): LucideIcon {
  const entry = GROUP_DEFS.flatMap((group) => group.to).find((item) => item.path === to)
  if (entry?.icon) return entry.icon
  const path = to.split('?')[0]
  const projectRest = path.match(/^\/projects\/\d+(.*)$/)?.[1]
  if (projectRest !== undefined) {
    return PROJECT_PIN_ICONS.find(([suffix]) => projectRest === suffix || projectRest.startsWith(`${suffix}/`))?.[1] ?? LayoutDashboard
  }
  const gate = entry?.gate ?? path
  const match = catalog
    .filter((item) => gate === item.to || (item.to !== '/' && gate.startsWith(`${item.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0]
  return match?.icon ?? Bookmark
}

export function WorkspaceRail() {
  const { groups, activeId, openGroup, submenuOpen, toggleSubmenu } = useNavMenu()
  const { data: unread = 0 } = useUnreadCount()

  return (
    <nav className="hidden h-full w-rail shrink-0 flex-col items-center bg-rail py-3 min-[900px]:flex" aria-label="Workspace">
      <div className="scrollbar-thin flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto">
        {groups.map((group, index) => {
          const active = group.id === activeId
          const divided = index > 0 && group.cluster !== groups[index - 1].cluster
          return (
            <div key={group.id} className="flex flex-col items-center">
              {divided && <div className="my-1.5 h-px w-5 bg-rail-ink/40" role="separator" />}
              <Tooltip content={group.label} side="right">
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  aria-label={group.id === 'inbox' && unread > 0 ? `${group.label}, ${unread} unread` : group.label}
                  onClick={() => openGroup(group.id)}
                  className={cn(
                    'relative grid size-[38px] place-items-center rounded-lg text-rail-ink transition-colors hover:bg-rail-hover hover:text-white',
                    active && 'bg-primary text-on-primary hover:bg-primary hover:text-on-primary',
                  )}
                >
                  <group.icon className="size-[18px]" aria-hidden />
                  {group.id === 'inbox' && unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-danger" />}
                </button>
              </Tooltip>
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex flex-col items-center gap-1">
        <Tooltip content={submenuOpen ? 'Hide menu' : 'Show menu'} side="right">
          <button
            type="button"
            aria-expanded={submenuOpen}
            aria-controls="context-nav"
            aria-label={submenuOpen ? 'Hide menu' : 'Show menu'}
            onClick={toggleSubmenu}
            className="grid size-[38px] place-items-center rounded-lg text-rail-ink transition-colors hover:bg-rail-hover hover:text-white"
          >
            {submenuOpen ? <PanelLeftClose className="size-[18px]" aria-hidden /> : <PanelLeftOpen className="size-[18px]" aria-hidden />}
          </button>
        </Tooltip>
        <UserMenu variant="mark" />
      </div>
    </nav>
  )
}

function RecentRecorder({ groupId }: { groupId: string }) {
  const { pathname } = useLocation()
  const crumbs = usePublishedCrumbs()
  const userId = useSession().user.id
  const projectId = Number(useMatches().map((match) => match.params.projectId).find(Boolean))
  const { data } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api.get<ProjectDetail>(`/projects/${projectId}`),
    enabled: projectId > 0 && pathname === `/projects/${projectId}`,
  })
  const label = pathname === `/projects/${projectId}` ? data?.data.name : crumbs?.[crumbs.length - 1]?.label

  useEffect(() => {
    if (!label || !isRecentTarget(pathname)) return
    recordRecent(userId, groupId, { to: pathname, label })
  }, [userId, groupId, pathname, label])

  return null
}

function RecentLinks({ groupId, onNavigate }: { groupId: string; onNavigate: () => void }) {
  const userId = useSession().user.id
  const stored = useGroupRecents(userId, groupId)
  const { groups } = useNavMenu()
  const { can } = useAuth()
  const catalog = visibleNavigation(can, useSession().is_external).flatMap((section) => section.items)
  const { data: activity } = useQuery({
    queryKey: ['activity', 'menu-recents'],
    queryFn: () => api.get<Paginated<ActivityRecord>>('/activity', { per_page: 40 }).then((response) => response.data),
    staleTime: 60_000,
  })

  const seen = new Set<string>()
  const rows: RecentItem[] = []
  const push = (item: RecentItem) => {
    if (!isRecentTarget(item.to) || seen.has(item.to) || rows.length >= RECENT_LIMIT) return
    if (matchGroup(item.to, groups) !== groupId) return
    seen.add(item.to)
    rows.push(item)
  }
  stored.forEach(push)
  activity?.forEach((item) => {
    if (item.link) push({ to: item.link.split('?')[0], label: item.description })
  })
  if (rows.length === 0) return null

  return (
    <div>
      <SideHeading className="text-text-muted">Recent</SideHeading>
      <ul>
        {rows.map((item) => {
          const Icon = pinIcon(item.to, catalog)
          return (
            <li key={item.to}>
              <Link to={item.to} onClick={onNavigate} className={cn(itemClass, 'text-text-muted')}>
                <Icon aria-hidden />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function ContextNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useSession()
  const { groups, activeId, openGroup, showProject, projectId, backToGroup, pickingGroup, openGroupPicker, submenuOpen } = useNavMenu()
  const projectQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api.get<ProjectDetail>(`/projects/${projectId}`),
    enabled: showProject,
  })
  const project = projectQuery.data?.data
  const group = groups.find((item) => item.id === activeId) ?? groups[0]

  return (
    <aside
      id="context-nav"
      aria-label={showProject ? 'Project' : (group?.label ?? 'Menu')}
      className={cn(
        'z-20 flex h-full w-sidebar min-w-0 shrink-0 flex-col items-stretch overflow-x-hidden border-r border-border bg-surface text-left',
        'max-[899px]:fixed max-[899px]:inset-y-0 max-[899px]:right-auto max-[899px]:left-0 max-[899px]:transition-transform max-[899px]:duration-200',
        !submenuOpen && 'min-[900px]:hidden',
        open ? 'max-[899px]:translate-x-0' : 'max-[899px]:-translate-x-full',
      )}
    >
      <header className="h-13 min-w-0 shrink-0 overflow-hidden border-b border-border">
        <OrganizationSwitcher />
      </header>
      <div className="scrollbar-hairline flex-1 overflow-y-auto p-3">
        {pickingGroup && (
          <div className="min-[900px]:hidden text-left">
            <SideHeading first>Groups</SideHeading>
            <ul>
              {groups.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-current={item.id === activeId ? 'page' : undefined} onClick={() => openGroup(item.id)} className={itemClass}>
                    <item.icon aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className={cn(pickingGroup && 'max-[899px]:hidden')}>
          {group && <RecentRecorder groupId={group.id} />}
          {showProject ? (
            project ? (
              <ProjectNav project={project} internal={!session.is_external} onNavigate={onClose} onBack={backToGroup} />
            ) : (
              <div className="h-14 animate-pulse rounded-lg bg-surface-hover" />
            )
          ) : (
            group && (
              <>
                <button type="button" onClick={openGroupPicker} className="mb-2 flex h-control w-full items-center justify-start gap-2 rounded-md px-2.5 text-left text-sm font-medium text-text-muted hover:bg-surface-hover hover:text-text min-[900px]:hidden">
                  <ArrowLeft className="size-4" aria-hidden />
                  Groups
                </button>
                <SideHeading first>{group.label}</SideHeading>
                <ItemLinks items={group.items} onNavigate={onClose} />
                {group.id === 'home' && <HomePins onNavigate={onClose} />}
                <RecentLinks groupId={group.id} onNavigate={onClose} />
              </>
            )
          )}
        </div>
      </div>
      <PinFooter onNavigate={onClose} />
      <div className="border-t border-border p-3 min-[900px]:hidden">
        <UserMenu variant="row" />
      </div>
    </aside>
  )
}

function locationQuery(pathname: string, search: string) {
  const params = new URLSearchParams(search)
  if (pathname.startsWith('/knowledge/wiki')) params.set('tab', 'wiki')
  else if (pathname.startsWith('/knowledge/articles')) params.set('tab', 'articles')
  else if (pathname.startsWith('/knowledge/documents')) params.set('tab', 'documents')
  return params
}

function matchScore(pathname: string, search: string, item: SideItem) {
  if (pathname.startsWith('/billing/proposals') && item.to.startsWith('/billing?tab=proposals')) return 200
  if (pathname.startsWith('/billing/contracts') && item.to.startsWith('/billing?tab=contracts')) return 200
  if (/^\/tasks\/\d+$/.test(pathname) && /^\/projects\/\d+\/tasks$/.test(item.to.split('?')[0])) return 200
  const target = new URL(item.to, 'http://dailywork.local')
  const path = target.pathname
  const actual = locationQuery(pathname, search)
  const pathHit = path === '/' ? pathname === '/' : path === '/clients' ? pathname === '/clients' || /^\/clients\/\d+/.test(pathname) : item.end ? pathname === path : pathname === path || pathname.startsWith(`${path}/`)
  if (!pathHit) return null
  for (const [key, value] of target.searchParams) {
    if (actual.get(key) !== value) return null
  }
  return path.length + target.searchParams.size * 100
}

function workKey(to: string): keyof Dashboard['today'] | null {
  const key = new URL(to, 'http://dailywork.local').searchParams.get('work')
  if (key === 'overdue' || key === 'due_today' || key === 'high_priority' || key === 'blocked' || key === 'in_progress' || key === 'for_review' || key === 'client_review') return key
  return null
}

function ItemLinks({ items, onNavigate }: { items: SideItem[]; onNavigate: () => void }) {
  const { pathname, search } = useLocation()
  const { data: unread = 0 } = useUnreadCount()
  const needsWork = items.some((item) => workKey(item.to))
  const { data: dashboard } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<Dashboard>('/dashboard'),
    enabled: needsWork,
    staleTime: 60_000,
  })
  const scores = items.map((item) => matchScore(pathname, search, item))
  const best = Math.max(-1, ...scores.map((score) => score ?? -1))
  const blocks: { label?: string; items: { item: SideItem; active: boolean }[] }[] = []
  items.forEach((item, index) => {
    const row = { item, active: scores[index] === best && best >= 0 }
    const last = blocks[blocks.length - 1]
    if (last && last.label === item.section) last.items.push(row)
    else blocks.push({ label: item.section, items: [row] })
  })

  return (
    <>
      {blocks.map((block) => (
        <div key={block.label ?? 'links'}>
          {block.label && <SideHeading>{block.label}</SideHeading>}
          <ul>
            {block.items.map(({ item, active }) => {
              const key = workKey(item.to)
              const workCount = key && dashboard ? dashboard.today[key].length : null
              const count = item.count ?? workCount ?? (item.to === '/notifications?unread=1' ? unread : 0)
              const urgent = key === 'overdue' || key === 'blocked'
              return (
                <li key={item.to}>
                  <Link to={item.to} aria-current={active ? 'page' : undefined} onClick={onNavigate} className={itemClass}>
                    <item.icon aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {key && workCount ? (
                      <Badge tone={urgent ? 'danger' : 'neutral'} className="ml-auto min-w-5 justify-center px-1.5 tabular-nums">
                        {workCount}
                      </Badge>
                    ) : (
                      !key && count > 0 && <span className="ml-auto text-xs text-text-muted tabular-nums">{count}</span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </>
  )
}

function PinLinks({ pins, onNavigate }: { pins: Pin[]; onNavigate: () => void }) {
  const { can } = useAuth()
  const external = useSession().is_external
  const catalog = visibleNavigation(can, external).flatMap((section) => section.items)
  const [more, setMore] = useState(false)
  const shown = more ? pins : pins.slice(0, PIN_LIMIT)
  if (pins.length === 0) return <p className="px-2.5 py-1 text-xs text-text-muted">Bookmark a page from the header to keep it here.</p>
  return (
    <>
      <ul>
        {shown.map((pin) => {
          const Icon = pinIcon(pin.to, catalog)
          return (
            <li key={pin.to}>
              <Link to={pin.to} onClick={onNavigate} className={itemClass}>
                <Icon aria-hidden />
                <span className="min-w-0 flex-1 truncate">{pin.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      {pins.length > PIN_LIMIT && (
        <button type="button" onClick={() => setMore((open) => !open)} className="px-2.5 py-1 text-xs font-medium text-primary">
          {more ? 'See less' : `See more (${pins.length - PIN_LIMIT})`}
        </button>
      )}
    </>
  )
}

function HomePins({ onNavigate }: { onNavigate: () => void }) {
  const { pins, showOnHome, homeTitle } = usePins()
  if (!showOnHome || pins.length === 0) return null
  return (
    <div>
      <SideHeading className="text-[#0B7A6E]">{homeTitle}</SideHeading>
      <PinLinks pins={pins} onNavigate={onNavigate} />
    </div>
  )
}

function PinFooter({ onNavigate }: { onNavigate: () => void }) {
  const { pins, toggle, showOnHome, setShowOnHome, homeTitle, setHomeTitle } = usePins()
  const { can } = useAuth()
  const external = useSession().is_external
  const catalog = visibleNavigation(can, external).flatMap((section) => section.items)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(homeTitle)
  const [onHome, setOnHome] = useState(showOnHome)

  const openSettings = () => {
    setTitle(homeTitle)
    setOnHome(showOnHome)
    setOpen(true)
  }

  return (
    <div className="border-t border-border px-3 py-2">
      <div className="mb-1 flex items-center justify-between gap-2 px-2.5">
        <p className="text-xs font-semibold text-text-muted">Bookmarked</p>
        <button type="button" onClick={openSettings} className="inline-flex items-center gap-1 text-xs font-medium text-text-muted hover:text-text">
          <Settings className="size-3.5" aria-hidden />
          Settings
        </button>
      </div>
      <PinLinks pins={pins} onNavigate={onNavigate} />
      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title="Home bookmarks"
        description="Choose whether pinned pages appear in the Home menu, and what that section is called."
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                setHomeTitle(title)
                setShowOnHome(onHome)
                setOpen(false)
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={onHome} onCheckedChange={setOnHome} aria-label="Show bookmarks on Home" />
          Show bookmarks on Home
        </label>
        <Field label="Home name" hint="Shown above the bookmarks in the Home menu.">
          {(id) => <Input id={id} value={title} onChange={(event) => setTitle(event.target.value)} />}
        </Field>
        <div className="space-y-2">
          <p className="text-sm font-medium">Bookmarked pages</p>
          {pins.length === 0 ? (
            <p className="text-sm text-text-muted">Bookmark a page from the header to add it here.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {pins.map((pin) => {
                const Icon = pinIcon(pin.to, catalog)
                return (
                  <li key={pin.to} className="flex items-center gap-2 px-2.5 py-1.5">
                    <Icon className="size-4 shrink-0 text-text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm">{pin.label}</span>
                    <Button size="sm" onClick={() => toggle(pin)}>
                      Remove
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </Dialog>
    </div>
  )
}

function ProjectNav({ project, internal, onNavigate, onBack }: { project: Project; internal: boolean; onNavigate: () => void; onBack: () => void }) {
  const allow = (ability: string) => Boolean(project.abilities[ability])
  const base = `/projects/${project.id}`
  const sections: { label: string; items: SideItem[] }[] = [
    {
      label: 'Plan',
      items: [
        { to: base, label: 'Overview', icon: LayoutDashboard, end: true },
        { to: `${base}/tasks`, label: 'Tasks', icon: CheckSquare, count: project.stats?.tasks_open },
        { to: `${base}/board`, label: 'Board', icon: FolderKanban },
        ...(allow('requirements.view') ? [{ to: `${base}/requirements`, label: 'Requirements', icon: ListChecks }] : []),
        { to: `${base}/timeline`, label: 'Timeline', icon: AlignLeft },
      ],
    },
    {
      label: 'Build',
      items: [
        ...(internal && allow('repositories.view') ? [{ to: `${base}/repository`, label: 'Repository', icon: Code2 }] : []),
        { to: `${base}/modules`, label: 'Modules', icon: Box },
        ...(allow('deployments.view') ? [{ to: `${base}/releases`, label: 'Releases', icon: Tag }] : []),
        ...(internal && allow('deployments.view') ? [{ to: `${base}/deployments`, label: 'Deployments', icon: Rocket }] : []),
      ],
    },
    {
      label: 'Quality',
      items: [
        ...(allow('issues.view') ? [{ to: `${base}/issues`, label: 'Issues', icon: Bug }] : []),
        ...(internal && allow('qa.view') ? [{ to: `${base}/qa`, label: 'QA & Testing', icon: FlaskConical }] : []),
      ],
    },
    {
      label: 'Library',
      items: [
        ...(allow('files.view') || allow('knowledge.view') ? [{ to: `${base}/files`, label: 'Files', icon: Folder }] : []),
        ...(allow('knowledge.view') ? [{ to: `${base}/docs`, label: 'Docs', icon: BookOpen }] : []),
      ],
    },
    {
      label: 'Team',
      items: [
        { to: `${base}/members`, label: 'Members', icon: Users },
        ...(allow('calendar.view') ? [{ to: `${base}/calendar`, label: 'Calendar', icon: Calendar }] : []),
        { to: `${base}/activity`, label: 'Activity', icon: Activity },
        ...(internal ? [{ to: `${base}/time`, label: 'Time', icon: Timer }] : []),
      ],
    },
    {
      label: 'Business',
      items: [
        ...(allow('billing.view') ? [{ to: `${base}/billing`, label: 'Billing', icon: Briefcase }] : []),
        ...(allow('support.view') ? [{ to: `${base}/tickets`, label: 'Tickets', icon: LifeBuoy }] : []),
      ],
    },
    {
      label: 'Diagram Studio',
      items: [
        ...(allow('diagrams.view') ? [{ to: `${base}/diagrams/drawio`, label: 'Create with Draw.io', icon: DrawioLogo as LucideIcon }] : []),
        ...(allow('diagrams.view') ? [{ to: `${base}/diagrams/whiteboard`, label: 'Discuss with Whiteboard', icon: WhiteboardLogo as LucideIcon }] : []),
      ],
    },
    {
      label: 'Presentation Studio',
      items: [
        ...(allow('presentations.view') ? [{ to: `${base}/presentations/canva`, label: 'Explore with Canva', icon: CanvaLogo as LucideIcon }] : []),
        ...(allow('presentations.view') ? [{ to: `${base}/presentations/figma`, label: 'Explore with Figma', icon: FigmaLogo as LucideIcon }] : []),
      ],
    },
  ].filter((section) => section.items.length > 0)

  return (
    <>
      <button type="button" onClick={onBack} className="mb-3 flex h-control items-center gap-2 rounded-md px-2.5 text-sm font-medium text-text-muted hover:bg-surface-hover hover:text-text">
        <ArrowLeft className="size-4" aria-hidden />
        Back
      </button>
      {sections.map((section) => (
        <div key={section.label}>
          <SideHeading>{section.label}</SideHeading>
          <ItemLinks items={section.items} onNavigate={onNavigate} />
        </div>
      ))}
    </>
  )
}

const ORGANIZATION_MENU_LIMIT = 2
const ORGANIZATION_PAGE_SIZE = 5

function orgMenuKey(userId: number) {
  return `dailywork.org-menu.${userId}`
}

function loadPinnedOrganizations(userId: number): number[] {
  try {
    const raw = localStorage.getItem(orgMenuKey(userId))
    const parsed = raw ? JSON.parse(raw) as unknown : []
    return Array.isArray(parsed) ? parsed.filter((id): id is number => Number.isInteger(id)).slice(0, ORGANIZATION_MENU_LIMIT) : []
  } catch {
    return []
  }
}

function OrganizationSwitcher() {
  const session = useSession()
  const { can, switchOrganization } = useAuth()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [browsing, setBrowsing] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pinnedIds, setPinnedIds] = useState<number[]>(() => loadPinnedOrganizations(session.user.id))
  const current = session.current_organization
  const canManage = can('settings.manage')
  const isOwner = session.membership?.role.slug === 'owner'
  const ordered = [
    ...session.organizations.filter((organization) => organization.id === current?.id),
    ...session.organizations.filter((organization) => organization.id !== current?.id),
  ]
  const pinned = pinnedIds
    .map((id) => ordered.find((organization) => organization.id === id))
    .filter((organization): organization is OrganizationSummary => Boolean(organization))
  const visible = [...pinned, ...ordered.filter((organization) => !pinned.some((item) => item.id === organization.id))].slice(0, ORGANIZATION_MENU_LIMIT)
  const hiddenCount = ordered.length - visible.length
  const needle = query.trim().toLowerCase()
  const matches = needle
    ? ordered.filter((organization) => [organization.name, organization.domain, organization.role].filter(Boolean).join(' ').toLowerCase().includes(needle))
    : ordered
  const lastPage = Math.max(1, Math.ceil(matches.length / ORGANIZATION_PAGE_SIZE))
  const currentPage = Math.min(page, lastPage)
  if (currentPage !== page) setPage(currentPage)
  const pageStart = (currentPage - 1) * ORGANIZATION_PAGE_SIZE
  const pageRows = matches.slice(pageStart, pageStart + ORGANIZATION_PAGE_SIZE)

  const togglePin = (id: number) => {
    const next = pinnedIds.includes(id)
      ? pinnedIds.filter((item) => item !== id)
      : pinnedIds.length >= ORGANIZATION_MENU_LIMIT
        ? null
        : [...pinnedIds, id]
    if (!next) {
      toast.error('The menu shows 2 organizations. Unpin one to pin another.')
      return
    }
    setPinnedIds(next)
    localStorage.setItem(orgMenuKey(session.user.id), JSON.stringify(next))
  }

  const choose = async (id: number) => {
    if (id === current?.id) return
    try {
      await switchOrganization(id)
      navigate('/')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <div className="h-full min-w-0">
      <DropdownMenu
        align="start"
        className="w-60"
        scroll={false}
        trigger={
          <button type="button" aria-label="Switch organization" title={[current?.name ?? 'Dailywork', session.membership?.role.name, current?.domain].filter(Boolean).join(' | ')} className="flex h-13 w-full min-w-0 items-center gap-2.5 overflow-hidden px-3 text-left hover:bg-surface-hover">
            <OrganizationLogo name={current?.name ?? 'Dailywork'} src={current?.logo_url} className="size-8 text-xs" />
            <span className="min-w-0 flex-1 overflow-hidden">
              <span className="block truncate text-sm leading-tight font-semibold">{current?.name ?? 'Dailywork'}</span>
              <span className="block truncate text-xs text-text-muted">
                {session.membership?.role.name}
                {current?.domain ? ` | ${current.domain}` : ''}
              </span>
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 text-text-muted" aria-hidden />
          </button>
        }
      >
        <MenuLabel>Organizations</MenuLabel>
        {visible.map((organization) => (
          <OrganizationChoice key={organization.id} organization={organization} current={organization.id === current?.id} onSelect={() => void choose(organization.id)} />
        ))}
        {hiddenCount > 0 && (
          <MenuItem onSelect={() => { setQuery(''); setPage(1); setBrowsing(true) }}>
            +{hiddenCount} more {hiddenCount === 1 ? 'organization' : 'organizations'}
          </MenuItem>
        )}
        <MenuSeparator />
        {canManage && current && (
          <MenuItem icon={<Pencil />} onSelect={() => setRenaming(true)}>
            Rename organization
          </MenuItem>
        )}
        {canManage && (
          <MenuItem icon={<Settings />} onSelect={() => navigate('/admin/settings')}>
            Organization settings
          </MenuItem>
        )}
        <MenuItem icon={<Plus />} onSelect={() => setCreating(true)}>
          Create organization
        </MenuItem>
        {isOwner && current && (
          <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(true)}>
            Delete organization
          </MenuItem>
        )}
      </DropdownMenu>
      <Dialog
        open={browsing}
        onOpenChange={setBrowsing}
        title="Organizations"
        description={hiddenCount > 0 ? `${ordered.length} organizations` : undefined}
      >
        <Input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search organizations" autoFocus />
        <p className="text-xs text-text-muted">Pin up to 2 organizations to keep them in the menu.</p>
        <div className="space-y-1">
          {pageRows.map((organization) => {
            const pinnedHere = pinnedIds.includes(organization.id)
            return (
              <div key={organization.id} className="flex min-w-0 items-center gap-1 rounded-md pr-1 hover:bg-surface-hover">
                <button
                  type="button"
                  disabled={organization.status !== 'active'}
                  onClick={() => {
                    setBrowsing(false)
                    void choose(organization.id)
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <OrganizationMark organization={organization} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium" title={organization.name}>{organization.name}</span>
                    <span className="block truncate text-xs text-text-muted">
                      {organization.role}
                      {organization.domain ? ` | ${organization.domain}` : ''}
                      {organization.status !== 'active' && ` · ${organization.status}`}
                    </span>
                  </span>
                  {organization.id === current?.id && <Check className="size-4 shrink-0 text-primary" aria-label="Current" />}
                </button>
                <button
                  type="button"
                  aria-pressed={pinnedHere}
                  aria-label={pinnedHere ? `Unpin ${organization.name}` : `Pin ${organization.name}`}
                  title={pinnedHere ? 'Shown in the menu' : 'Show in the menu'}
                  onClick={() => togglePin(organization.id)}
                  className={cn('grid size-8 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface hover:text-text', pinnedHere && 'text-primary')}
                >
                  <PinIcon className={cn('size-4', pinnedHere && 'fill-current')} />
                </button>
              </div>
            )
          })}
          {matches.length === 0 && <p className="px-2 py-3 text-sm text-text-muted">No organizations match.</p>}
        </div>
        <Pagination
          meta={{
            current_page: currentPage,
            last_page: lastPage,
            total: matches.length,
            from: matches.length === 0 ? null : pageStart + 1,
            to: matches.length === 0 ? null : Math.min(pageStart + ORGANIZATION_PAGE_SIZE, matches.length),
          }}
          onPage={setPage}
        />
      </Dialog>
      <CreateOrganizationDialog open={creating} onOpenChange={setCreating} />
      {current && <RenameOrganizationDialog open={renaming} onOpenChange={setRenaming} name={current.name} />}
      {current && <DeleteOrganizationDialog open={deleting} onOpenChange={setDeleting} name={current.name} />}
    </div>
  )
}

function OrganizationMark({ organization }: { organization: OrganizationSummary }) {
  return <OrganizationLogo name={organization.name} src={organization.logo_url} className="size-8 text-xs" />
}

function OrganizationChoice({ organization, current, onSelect }: { organization: OrganizationSummary; current: boolean; onSelect: () => void }) {
  return (
    <MenuItem onSelect={onSelect} checked={current} disabled={organization.status !== 'active'}>
      <span className="block truncate" title={organization.name}>{organization.name}</span>
      <span className="block truncate text-xs text-text-muted" title={[organization.role, organization.domain].filter(Boolean).join(' | ')}>
        {organization.role}
        {organization.domain ? ` | ${organization.domain}` : ''}
        {organization.status !== 'active' && ` · ${organization.status}`}
      </span>
    </MenuItem>
  )
}

function UserMenu({ variant }: { variant: 'mark' | 'row' }) {
  const session = useSession()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [theme, setThemeState] = useState(getTheme())
  const user = session.user
  const photo = useResolvedImage(user.avatar_url)

  const changeTheme = (next: 'light' | 'dark' | 'system') => {
    setTheme(next)
    setThemeState(next)
  }

  return (
    <DropdownMenu
      align={variant === 'mark' ? 'end' : 'start'}
      side={variant === 'mark' ? 'right' : 'bottom'}
      className="w-56"
      trigger={
        variant === 'mark' ? (
          <button type="button" aria-label={`${user.name}, account menu`} className="relative grid size-[30px] place-items-center rounded-full bg-[#26383C] text-[11px] font-semibold text-white">
            {photo.src ? (
              <img src={photo.src} alt="" className="size-[30px] rounded-full object-cover" onError={photo.onError} />
            ) : (
              user.initials
            )}
            <span className="absolute -right-px -bottom-px size-[9px] rounded-full border-2 border-rail bg-[#22C55E]" />
          </button>
        ) : (
          <button type="button" className="flex h-control w-full items-center gap-2 rounded-md px-2 text-left hover:bg-surface-hover">
            <Avatar name={user.name} initials={user.initials} src={user.avatar_url} availability={user.availability} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user.name}</span>
              <span className="block truncate text-xs text-text-muted">{user.email}</span>
            </span>
          </button>
        )
      }
    >
      <MenuItem icon={<Settings />} onSelect={() => navigate('/settings/profile')}>
        Settings
      </MenuItem>
      <MenuSeparator />
      <MenuLabel>Theme</MenuLabel>
      <MenuItem icon={<Sun />} onSelect={() => changeTheme('light')} checked={theme === 'light'}>
        Light
      </MenuItem>
      <MenuItem icon={<Moon />} onSelect={() => changeTheme('dark')} checked={theme === 'dark'}>
        Dark
      </MenuItem>
      <MenuItem icon={<Monitor />} onSelect={() => changeTheme('system')} checked={theme === 'system'}>
        System
      </MenuItem>
      <MenuSeparator />
      <MenuItem
        icon={<LogOut />}
        onSelect={() => void logout()}
      >
        Sign out
      </MenuItem>
    </DropdownMenu>
  )
}
