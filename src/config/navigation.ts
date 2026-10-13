import {
  Activity,
  BarChart3,
  Bot,
  Bell,
  BookOpen,
  Briefcase,
  Wallet,
  Bug,
  Building2,
  Calendar,
  CalendarCheck,
  CheckSquare,
  ContactRound,
  FileClock,
  FlaskConical,
  DraftingCompass,
  Presentation,
  Folder,
  FolderKanban,
  Gauge,
  FileCode,
  Key,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  Mail,
  MessageSquare,
  Phone,
  Plug,
  Rocket,
  Server,
  Settings,
  Shield,
  Sun,
  Tag,
  Timer,
  User,
  Users,
  UsersRound,
  Workflow,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

/**
 * The highest roadmap phase that has shipped. Items from later phases stay hidden. Phases ship in
 * slices: 2.1 requirements and QA, 2.2 knowledge, 2.3 calendar and communication; 3.1 releases and
 * deployments, 3.2 servers, domains and backups, 3.3 Git integration, 4 billing and maintenance,
 * 5 agents, automations, reports and integrations.
 */
export const CURRENT_PHASE = 6

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  phase: number
  /** Show when the user has any of these organization permissions. */
  permissions?: string[]
  /** Hide from external (client) users. */
  internalOnly?: boolean
  /** Show only to external (client) users. */
  clientOnly?: boolean
  /** Match the active state exactly. */
  end?: boolean
}

export interface NavSection {
  label: string
  items: NavItem[]
}

export const navigation: NavSection[] = [
  {
    label: 'Dashboard',
    items: [
      { label: 'Overview', to: '/', icon: LayoutDashboard, phase: 1, end: true },
      { label: 'My Daily Progress', to: '/my-day', icon: Sun, phase: 1, internalOnly: true },
      { label: 'Activity', to: '/activity', icon: Activity, phase: 1 },
      { label: 'Notifications', to: '/notifications', icon: Bell, phase: 1 },
    ],
  },
  {
    label: 'File Manager',
    items: [
      { label: 'File Manager', to: '/files', icon: Folder, phase: 6, permissions: ['files.view'] },
      { label: 'Credentials', to: '/library/accounts', icon: KeyRound, phase: 6, permissions: ['vault.view'], internalOnly: true },
      { label: 'API keys', to: '/library/api-keys', icon: Key, phase: 6, permissions: ['vault.view'], internalOnly: true },
      { label: 'Env files', to: '/library/env', icon: FileCode, phase: 6, permissions: ['vault.view'], internalOnly: true },
    ],
  },
  {
    label: 'Work',
    items: [
      { label: 'Clients', to: '/clients', icon: Building2, phase: 1, permissions: ['clients.view'], internalOnly: true, end: true },
      { label: 'Contacts', to: '/clients/contacts', icon: ContactRound, phase: 1, permissions: ['clients.view'], internalOnly: true },
      { label: 'Projects', to: '/projects', icon: FolderKanban, phase: 1, permissions: ['projects.view'] },
      { label: 'Tasks', to: '/tasks', icon: CheckSquare, phase: 1, permissions: ['tasks.view'] },
      { label: 'Requirements', to: '/requirements', icon: ListChecks, phase: 2.1, permissions: ['requirements.view'] },
      { label: 'Issues', to: '/issues', icon: Bug, phase: 2.1, permissions: ['issues.view'] },
      { label: 'QA & Testing', to: '/qa', icon: FlaskConical, phase: 2.1, permissions: ['qa.view'], internalOnly: true },
      { label: 'Knowledge', to: '/knowledge', icon: BookOpen, phase: 2.2, permissions: ['knowledge.view'] },
      { label: 'Releases', to: '/releases', icon: Tag, phase: 3.1, permissions: ['deployments.view'] },
      { label: 'Deployments', to: '/deployments', icon: Rocket, phase: 3.1, permissions: ['deployments.view'], internalOnly: true },
      { label: 'Infrastructure', to: '/infrastructure', icon: Server, phase: 3.2, permissions: ['infrastructure.view'], internalOnly: true },
    ],
  },
  {
    label: 'Time',
    items: [
      { label: 'Time Tracker', to: '/time', icon: Timer, phase: 1, internalOnly: true, end: true },
      { label: 'Timesheets', to: '/time/timesheets', icon: CalendarCheck, phase: 1, internalOnly: true },
      { label: 'Workload', to: '/workload', icon: Gauge, phase: 1, permissions: ['users.view'], internalOnly: true },
      { label: 'Time Reports', to: '/time/reports', icon: BarChart3, phase: 1, permissions: ['reports.view', 'time.view_all'], internalOnly: true },
      { label: 'Calendar', to: '/calendar', icon: Calendar, phase: 2.3, permissions: ['calendar.view'] },
      { label: 'Messages', to: '/messages', icon: MessageSquare, phase: 2.3, permissions: ['communication.view'] },
      { label: 'Follow-ups', to: '/follow-ups', icon: Phone, phase: 2.3, permissions: ['communication.view'], internalOnly: true },
      { label: 'Portal', to: '/portal', icon: LayoutDashboard, phase: 2.3, clientOnly: true },
      { label: 'Billing', to: '/billing', icon: Briefcase, phase: 4, permissions: ['billing.view'] },
      { label: 'Income', to: '/billing/income', icon: Wallet, phase: 4, permissions: ['billing.view'], internalOnly: true },
      { label: 'Business settings', to: '/billing/settings', icon: Settings, phase: 4, permissions: ['billing.view'], internalOnly: true },
      { label: 'Maintenance', to: '/maintenance', icon: Wrench, phase: 4, permissions: ['maintenance.view'], internalOnly: true },
      { label: 'Tickets', to: '/tickets', icon: LifeBuoy, phase: 4, permissions: ['support.view'] },
      { label: 'Diagram Studio', to: '/diagrams', icon: DraftingCompass, phase: 6, permissions: ['diagrams.view'] },
      { label: 'Presentation Studio', to: '/presentations', icon: Presentation, phase: 6, permissions: ['presentations.view'] },
      { label: 'Agents', to: '/agents', icon: Bot, phase: 5, permissions: ['ai.view'], internalOnly: true },
      { label: 'Automations', to: '/automations', icon: Workflow, phase: 5, permissions: ['automations.view'], internalOnly: true },
      { label: 'Reports', to: '/reports', icon: BarChart3, phase: 5, permissions: ['reports.view'], internalOnly: true },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Overview', to: '/admin', icon: Shield, phase: 1, permissions: ['users.view'], end: true },
      { label: 'Users', to: '/admin/users', icon: Users, phase: 1, permissions: ['users.view'] },
      { label: 'Invitations', to: '/admin/invitations', icon: Mail, phase: 1, permissions: ['users.invite'] },
      { label: 'Teams', to: '/admin/teams', icon: UsersRound, phase: 1, permissions: ['teams.view', 'teams.manage'] },
      { label: 'Roles & Permissions', to: '/admin/roles', icon: KeyRound, phase: 1, permissions: ['roles.manage'] },
      { label: 'Audit Log', to: '/admin/audit', icon: FileClock, phase: 1, permissions: ['audit.view'] },
      { label: 'Integrations', to: '/admin/integrations', icon: Plug, phase: 5, permissions: ['integrations.manage'] },
      { label: 'Organization', to: '/admin/settings', icon: Settings, phase: 1, permissions: ['settings.manage'] },
    ],
  },
  {
    label: 'Account',
    items: [{ label: 'Settings', to: '/settings/profile', icon: User, phase: 1 }],
  },
]

export function visibleNavigation(can: (permission: string) => boolean, isExternal: boolean): NavSection[] {
  return navigation
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          item.phase <= CURRENT_PHASE &&
          !(item.internalOnly && isExternal) &&
          !(item.clientOnly && !isExternal) &&
          (!item.permissions || item.permissions.some((permission) => can(permission))),
      ),
    }))
    .filter((section) => section.items.length > 0)
}
