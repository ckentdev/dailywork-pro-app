export type TaskStatus =
  | 'backlog'
  | 'planned'
  | 'in_progress'
  | 'blocked'
  | 'for_review'
  | 'qa_testing'
  | 'client_review'
  | 'approved'
  | 'ready_for_deployment'
  | 'deployed'
  | 'completed'

export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived' | 'cancelled'
export type ProjectPhase =
  | 'requirements'
  | 'development'
  | 'code_review'
  | 'qa'
  | 'release'
  | 'deployment'
  | 'client_review'
  | 'completed'
  | 'maintenance'
export type AccessLevel = 'full' | 'development' | 'qa' | 'files' | 'client_review' | 'read_only'
export type MemberStatus = 'active' | 'invited' | 'pending' | 'suspended' | 'deactivated'
export type Availability = 'available' | 'busy' | 'in_meeting' | 'on_leave' | 'offline'
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'
export type HealthState = 'good' | 'warning' | 'danger' | 'neutral'

export interface Resource<T> {
  data: T
}

export interface Paginated<T> {
  data: T[]
  meta: { current_page: number; last_page: number; per_page: number; total: number; from: number | null; to: number | null }
}

export interface Actor {
  type: 'user' | 'ai_agent'
  id: number
  name: string
  username?: string | null
  initials: string
  avatar_url: string | null
  availability?: Availability | null
  persona?: string | null
}

export interface WorkingDay {
  enabled: boolean
  start: string | null
  end: string | null
}

export interface Profile {
  id: number
  first_name: string | null
  last_name: string | null
  name: string
  initials: string
  email: string
  username: string | null
  phone: string | null
  position: string | null
  timezone: string | null
  availability: Availability | null
  working_hours: Record<string, WorkingDay> | null
  skills: { languages?: string[]; frameworks?: string[]; tools?: string[] } | null
  notification_preferences: { email: boolean; types: Record<string, boolean> }
  avatar_url: string | null
  email_verified: boolean
  two_factor_enabled: boolean
  onboarded: boolean
}

export interface OrganizationSummary {
  id: number
  name: string
  slug: string
  domain?: string | null
  logo_url?: string | null
  role?: string
  status?: MemberStatus
}

export interface Session {
  user: Profile
  organizations: OrganizationSummary[]
  current_organization: OrganizationSummary | null
  membership: {
    id: number
    department: string | null
    status: MemberStatus
    role: { id: number; name: string; slug: string; is_external: boolean }
  } | null
  permissions: string[]
  is_external: boolean
  business?: BusinessPreferences | null
}

export interface BusinessPreferences {
  currency: string
  currency_symbol: string
  symbol_position: 'before' | 'after'
  decimal_separator: '.' | ','
  thousands_separator: string
  decimal_places: number
  financial_year_start_month: number
  financial_year_start: string
  financial_year_end: string
  tax_name: string
  tax_percent: number
  prices_include_tax: boolean
  tax_number?: string | null
}

export type StickyNoteColor = 'yellow' | 'green' | 'blue' | 'pink' | 'purple' | 'gray'

export interface StickyNote {
  id: number
  title: string | null
  body: string | null
  color: StickyNoteColor
  /** Stuck to the screen as a floating card on every page. */
  is_pinned: boolean
  pos_x: number | null
  pos_y: number | null
  created_at: string
  updated_at: string
}

export interface TaskSummary {
  id: number
  key: string
  title: string
  status: TaskStatus
  assignee: Actor | null
  assignees?: Actor[] | null
}

export interface Tag {
  id: number
  name: string
  color: string
}

export interface ChecklistItem {
  id: number
  body: string
  is_done: boolean
  position: number
}

export interface Task {
  id: number
  key: string
  number: number
  title: string
  description: string | null
  status: TaskStatus
  status_label: string
  priority: Priority
  project?: { id: number; code: string; name: string; client: { id: number; name: string } | null }
  module?: { id: number; name: string } | null
  feature?: { id: number; name: string } | null
  parent?: TaskSummary | null
  /** Primary assignee: the first entry of `assignees`. */
  assignee?: Actor | null
  assignees?: Actor[]
  reporter?: Actor | null
  start_date: string | null
  due_date: string | null
  is_overdue: boolean
  estimate_minutes: number | null
  actual_minutes: number | null
  visibility: 'internal' | 'shared'
  position: number
  blocked_reason: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  tags?: Tag[]
  subtasks_count?: number
  subtasks_done_count?: number
  checklist_count?: number
  checklist_done_count?: number
  comments_count?: number
  subtasks?: Task[]
  dependencies?: TaskSummary[]
  dependents?: TaskSummary[]
  checklist?: ChecklistItem[]
  requirement_links?: TaskRequirementLink[]
  abilities: Partial<Record<'edit' | 'assign' | 'delete' | 'create' | 'link_requirements', boolean>>
}

export interface TaskRequirementLink {
  id: number
  criterion_id: string | null
  requirement: { id: number; key: string; title: string; module: { id: number; name: string } | null }
  criterion: { id: string; text: string } | null
}

export interface HealthIndicator {
  key: string
  label: string
  state: HealthState
  value: string
  detail: string | null
}

export interface ProjectStats {
  tasks_total: number
  tasks_done: number
  tasks_open: number
  overdue: number
  blocked: number
  in_review: number
  client_review: number
  estimate_minutes: number
  actual_minutes: number
}

export interface Project {
  id: number
  code: string
  name: string
  description: string | null
  status: ProjectStatus
  phase: ProjectPhase
  priority: Priority
  client?: { id: number; name: string } | null
  owner?: Actor | null
  start_date: string | null
  due_date: string | null
  budget: string | number | null
  hourly_rate: string | number | null
  currency: string | null
  tech_stack: string[]
  repository_url: string | null
  production_url: string | null
  staging_url: string | null
  awaiting_client_since: string | null
  last_client_response_at: string | null
  completed_at: string | null
  created_at: string
  stats?: ProjectStats
  health?: HealthIndicator[]
  members_preview?: Actor[]
  abilities: Record<string, boolean>
}

export interface Feature {
  id: number
  name: string
  status: string
  description: string | null
}

export interface ProjectModule {
  id: number
  name: string
  description: string | null
  repo_path?: string | null
  repo_kind?: 'folder' | 'file' | null
  features: Feature[]
  tasks_count?: number
  open_tasks_count?: number
}

export interface ProjectDetail {
  data: Project
  modules: ProjectModule[]
  unassigned_features: Feature[]
  teams: { id: number; name: string }[]
  my_access: { project_role: string | null; access_level: AccessLevel | null }
}

export interface ProjectMember {
  id: number
  member: Actor | null
  organization_role: { name: string; is_external: boolean; status: string } | null
  project_role: { id: number; name: string; slug: string } | null
  access_level: AccessLevel
  created_at: string
  workload?: WorkloadStats | null
}

export interface Contact {
  id: number
  client_id: number
  client?: { id: number; name: string }
  name: string
  email: string | null
  phone: string | null
  position: string | null
  is_primary: boolean
  has_portal_access: boolean
}

export interface Client {
  id: number
  name: string
  company: string | null
  email: string | null
  phone: string | null
  website: string | null
  industry: string | null
  address: string | null
  status: string
  notes: string | null
  primary_contact?: Contact | null
  contacts?: Contact[]
  active_projects_count?: number
  completed_projects_count?: number
  awaiting_projects_count?: number
  open_tasks_count?: number
  created_at: string
}

export interface Comment {
  id: number
  parent_id: number | null
  body: string | null
  is_deleted: boolean
  visibility: 'internal' | 'shared'
  author: Actor | null
  mentions: number[]
  can_edit: boolean
  edited_at: string | null
  resolved_at?: string | null
  created_at: string
  replies?: Comment[]
}

export interface Activity {
  id: number
  event: string
  description: string
  actor: Actor | null
  subject_type: string | null
  subject_id: number | null
  link: string | null
  project: { id: number; code: string; name: string } | null
  client_id: number | null
  properties: Record<string, unknown> | null
  created_at: string
}

export interface TimeEntry {
  id: number
  user?: Actor
  task?: { id: number; key: string; title: string } | null
  project?: { id: number; code: string; name: string; client: { id: number; name: string } | null } | null
  description: string | null
  started_at: string
  ended_at: string | null
  duration_seconds: number
  is_running: boolean
  is_billable: boolean
  source: string
}

export interface TimerState {
  running: TimeEntry | null
  last: TimeEntry | null
  paused: boolean
  today_seconds: number
}

export interface AttentionItem {
  key: string
  tone: Tone
  count: number
  message: string
  link: string
}

export interface Dashboard {
  greeting_name: string
  attention: AttentionItem[]
  my_work: Task[]
  today: Record<'overdue' | 'due_today' | 'high_priority' | 'blocked' | 'in_progress' | 'for_review' | 'client_review', Task[]>
  waiting: { for_review: number; qa_testing: number; client_review: number; blocked: number }
  projects: Project[]
  client_attention: { client: string | null; client_id: number | null; message: string; since: string | null; link: string; kind: string }[]
  time: { today_seconds: number; week_seconds: number; days: { date: string; seconds: number }[] } | null
  my_day: { planned: number; done: number } | null
  recent_activity: Activity[]
  is_external: boolean
}

export type DayItemStatus = 'planned' | 'in_progress' | 'paused' | 'done' | 'skipped'

export interface DayPlanItem {
  id: number
  title: string | null
  start_time: string | null
  end_time: string | null
  status: DayItemStatus
  notes: string | null
  blocker: string | null
  position: number
  task: Task | null
}

export interface MyDay {
  date: string
  notes: string | null
  items: DayPlanItem[]
  suggestions: Task[]
  summary: {
    planned_items: number
    done_items: number
    blocked_items: number
    planned_minutes: number
    logged_seconds: number
    tasks_completed: number
    activity_count: number
  }
}

export interface Member {
  id: number
  user_id: number
  name: string
  first_name: string | null
  last_name: string | null
  email: string
  username: string | null
  phone: string | null
  position: string | null
  initials: string
  avatar_url: string | null
  availability: Availability | null
  department: string | null
  status: MemberStatus
  role?: { id: number; name: string; slug: string; is_external: boolean }
  joined_at: string | null
  last_active_at: string | null
  created_at: string
  teams?: { id: number; name: string; team_role: string | null }[]
  projects?: { id: number; code: string; name: string; status: ProjectStatus; project_role: string | null; access_level: AccessLevel }[]
  projects_count?: number
}

export interface Role {
  id: number
  name: string
  slug: string
  description: string | null
  is_system: boolean
  is_external: boolean
  permissions?: string[]
  users_count?: number
}

export interface ProjectRole {
  id: number
  name: string
  slug: string
  permissions: string[]
}

export interface PermissionGroup {
  group: string
  permissions: { key: string; description: string; internal_only: boolean }[]
}

export interface Team {
  id: number
  name: string
  description: string | null
  status: string
  leader: Actor | null
  members?: { id: number; team_role: string | null; member: Actor }[]
  projects?: { id: number; code: string; name: string }[]
  members_count?: number
  projects_count?: number
  created_at: string
}

export interface Invitation {
  id: number
  email: string
  role: { id: number; name: string; slug: string } | null
  teams: { id: number; name: string }[]
  projects: { id: number; code: string; name: string }[]
  invited_by: Actor | null
  message: string | null
  status: 'pending' | 'accepted' | 'expired' | 'revoked'
  sent_at: string | null
  expires_at: string | null
  accepted_at: string | null
}

export interface AuditLog {
  id: number
  user: Actor | null
  action: string
  target_type: string | null
  target_id: number | null
  description: string
  ip_address: string | null
  user_agent: string | null
  meta: Record<string, unknown> | null
  created_at: string
}

export interface AppNotification {
  id: string
  kind: string
  title: string
  body: string | null
  link: string | null
  actor: string | null
  read_at: string | null
  created_at: string
}

export type RequirementStatus = 'draft' | 'proposed' | 'approved' | 'in_development' | 'testing' | 'completed'
export type IssueStatus = 'open' | 'investigating' | 'in_progress' | 'fixed' | 'qa_testing' | 'verified' | 'closed' | 'reopened'
export type IssueSeverity = 'critical' | 'high' | 'medium' | 'low'
export type Environment = 'development' | 'staging' | 'production'
export type TestResultStatus = 'pending' | 'passed' | 'failed' | 'blocked' | 'skipped'

export interface AcceptanceCriterion {
  id: string
  text: string
  met: boolean
}

export interface Requirement {
  id: number
  key: string
  number: number
  title: string
  description: string | null
  status: RequirementStatus
  status_label: string
  priority: Priority
  visibility: 'internal' | 'shared'
  acceptance_criteria: AcceptanceCriterion[]
  criteria_met: number
  project?: { id: number; code: string; name: string; client_id: number | null }
  module?: { id: number; name: string } | null
  feature?: { id: number; name: string } | null
  creator?: Actor | null
  approved_by?: Actor | null
  approved_by_contact?: { id: number; name: string } | null
  approved_at: string | null
  proposed_at: string | null
  rejection_reason: string | null
  tasks_count?: number
  tasks_done_count?: number
  open_issues_count?: number
  linked_tasks_count?: number
  tasks?: (TaskSummary & { status_label: string })[]
  linked_tasks?: RequirementTaskLink[]
  created_at: string
  updated_at: string
  abilities: Partial<Record<'edit' | 'approve' | 'create_tasks' | 'delete' | 'link_tasks', boolean>>
}

export interface RequirementTaskLink {
  id: number
  criterion_id: string | null
  criterion: { id: string; text: string } | null
  task: TaskSummary & { status_label: string; parent: { id: number; key: string; title: string } | null }
}

export interface Issue {
  id: number
  key: string
  number: number
  title: string
  description: string | null
  status: IssueStatus
  status_label: string
  severity: IssueSeverity
  priority: Priority
  environment: Environment
  url: string | null
  browser: string | null
  device: string | null
  os: string | null
  steps_to_reproduce: string | null
  expected_result: string | null
  actual_result: string | null
  visibility: 'internal' | 'shared'
  reopen_count: number
  project?: { id: number; code: string; name: string }
  module?: { id: number; name: string } | null
  requirement?: { id: number; key: string; title: string } | null
  task?: { id: number; key: string; title: string; status: TaskStatus } | null
  source_test?: { result_id: number; run_id: number; run_name: string | null; case_title: string } | null
  assignee?: Actor | null
  reporter?: Actor | null
  comments_count?: number
  resolved_at: string | null
  closed_at: string | null
  created_at: string
  updated_at: string
  abilities: Partial<Record<'edit' | 'assign' | 'delete' | 'reopen' | 'create_task', boolean>>
}

export interface TestStep {
  action: string
  expected?: string | null
}

export interface TestCase {
  id: number
  suite_id: number
  title: string
  preconditions: string | null
  steps: TestStep[]
  expected_result: string | null
  priority: Priority
  position: number
  requirement?: { id: number; key: string; title: string } | null
}

export interface TestRunSummary {
  total: number
  passed: number
  failed: number
  blocked: number
  skipped: number
  pending: number
  pass_rate: number | null
}

export interface TestResult {
  id: number
  test_run_id: number
  test_case_id: number | null
  case_title: string
  case_steps: TestStep[]
  case_expected_result: string | null
  position: number
  result: TestResultStatus
  notes: string | null
  issue: { id: number; key: string; title: string; status: IssueStatus } | null
  issue_awaiting_verification: { id: number; key: string; status: IssueStatus } | null
  executor: Actor | null
  executed_at: string | null
}

export interface TestRun {
  id: number
  name: string
  environment: Environment
  status: 'in_progress' | 'completed'
  started_at: string | null
  finished_at: string | null
  summary: TestRunSummary
  project?: { id: number; code: string; name: string }
  suite?: { id: number; name: string } | null
  release?: { id: number; version: string; status: ReleaseStatus } | null
  executor?: Actor | null
  results?: TestResult[]
  abilities: Partial<Record<'execute', boolean>>
}

export type ReleaseStatus = 'draft' | 'released'
export type ReleaseBump = 'major' | 'minor' | 'patch'
export type ChangelogType = 'added' | 'improved' | 'fixed' | 'removed' | 'security'
export type EnvironmentKind = 'development' | 'staging' | 'production'
export type DeploymentStatus = 'pending' | 'deploying' | 'successful' | 'failed' | 'rolled_back'

export interface ChangelogEntry {
  id: number
  type: ChangelogType
  body: string
  position: number
  visibility?: 'internal' | 'shared'
  task?: { id: number; key: string; status: TaskStatus } | null
  issue?: { id: number; key: string; status: IssueStatus } | null
}

export interface Release {
  id: number
  key: string
  version: string
  title: string | null
  notes: string | null
  status: ReleaseStatus
  released_at: string | null
  project?: { id: number; code: string; name: string }
  entries_count?: number
  entries?: ChangelogEntry[]
  bump?: ReleaseBump | null
  commit_sha?: string | null
  gate_override_reason?: string | null
  creator?: Actor | null
  released_by?: Actor | null
  gate?: string[]
  test_runs?: { id: number; name: string; status: TestRun['status']; environment: Environment; started_at: string | null; summary: TestRunSummary }[]
  deployments?: Deployment[]
  comments_count?: number
  created_at?: string
  abilities: Partial<Record<'edit' | 'publish' | 'delete' | 'deploy', boolean>>
}

export interface Deployment {
  id: number
  label: string
  status: DeploymentStatus
  status_label: string
  branch: string | null
  commit_sha: string | null
  notes: string | null
  gate_override_reason: string | null
  rollback_of_id: number | null
  started_at: string | null
  finished_at: string | null
  duration_seconds: number | null
  project?: { id: number; code: string; name: string }
  environment: { id: number; name: string; kind: EnvironmentKind } | null
  release?: { id: number; version: string; status: ReleaseStatus } | null
  deployer?: Actor | null
  abilities: Partial<Record<'complete' | 'rollback', boolean>>
}

export interface DeployEnvironment {
  id: number
  name: string
  kind: EnvironmentKind
  url: string | null
  position: number
  server?: { id: number; name: string } | null
  project?: { id: number; code: string; name: string }
  current?: Deployment | null
  latest?: Deployment | null
  deployments_count?: number
  abilities: Partial<Record<'deploy', boolean>>
}

export interface TestSuite {
  id: number
  name: string
  description: string | null
  type: string
  project?: { id: number; code: string; name: string }
  cases_count?: number
  cases?: TestCase[]
  last_run?: TestRun | null
  created_at: string
  abilities: Partial<Record<'edit' | 'execute', boolean>>
}

export interface LineItem {
  id: number
  description: string
  quantity: string | number
  unit_price: string | number
  amount: number
}

export interface Proposal {
  id: number
  key: string
  kind: 'proposal' | 'estimate'
  title: string
  status: string
  valid_until: string | null
  currency: string
  notes: string | null
  body: string | null
  sent_at: string | null
  total: number | null
  items?: LineItem[] | null
  project?: { id: number; code: string; name: string } | null
  client?: { id: number; name: string } | null
}

export interface Contract {
  id: number
  title: string
  value: string | number
  currency: string
  status: string
  start_date: string | null
  end_date: string | null
  notes: string | null
  body: string | null
  document_id: number | null
  project?: { id: number; code: string; name: string } | null
  client?: { id: number; name: string } | null
}

export interface Payment {
  id: number
  amount: string | number
  paid_at: string | null
  method: string | null
  reference: string | null
}

export interface Invoice {
  id: number
  key: string
  status: string
  issue_date: string | null
  due_date: string | null
  currency: string
  tax_percent: string | number
  discount_kind: 'none' | 'percent' | 'amount'
  discount_value: string | number
  discount_label: string | null
  discount: string | number
  subtotal: string | number
  tax: string | number
  total: string | number
  amount_paid: string | number
  notes: string | null
  sent_at: string | null
  items?: LineItem[] | null
  payments?: Payment[] | null
  project?: { id: number; code: string; name: string } | null
  client?: { id: number; name: string; address?: string | null } | null
}

export interface InvoiceTemplate {
  id: number
  name: string
  currency: string
  tax_percent: string | number
  discount_kind: 'none' | 'percent' | 'amount'
  discount_value: string | number
  discount_label: string | null
  notes: string | null
  items: { description: string; quantity: string | number; unit_price: string | number }[]
}

export interface DocumentTemplate {
  id: number
  kind: 'proposal' | 'contract'
  name: string
  title: string | null
  currency: string
  value: number | null
  sections: { heading: string; body: string }[]
  body: string | null
  notes: string | null
}

export interface Expense {
  id: number
  category: string
  amount: string | number
  currency: string
  incurred_on: string | null
  notes: string | null
  project?: { id: number; name: string } | null
}

export interface LedgerEntry {
  id: number
  type: 'income' | 'expense'
  category: string
  amount: number
  currency: string
  occurred_on: string | null
  description: string
  notes: string | null
  project: { id: number; name: string } | null
}

export interface LedgerSummary {
  currency: string
  income: number
  expenses: number
  net: number
  by_category: { type: 'income' | 'expense'; category: string; total: number }[]
  financial_year_start?: string
  financial_year_end?: string
  tax_name?: string
  tax_percent?: number
  prices_include_tax?: boolean
}

export interface BillingSummary {
  currency: string
  hourly_rate: string | number | null
  value: number
  invoiced: number
  paid: number
  outstanding: number
  expenses: number
  profit: number
}

export interface MaintenancePlan {
  id: number
  tier: string
  status: string
  monthly_fee: string | number
  currency: string
  sla_response_hours: number | null
  support_hours: string | null
  included_services: string[]
  start_date: string | null
  end_date: string | null
  renewal_date: string | null
  notes: string | null
  project?: { id: number; code: string; name: string } | null
  client?: { id: number; name: string } | null
}

export interface SupportTicket {
  id: number
  key: string
  subject: string
  body: string
  priority: string
  status: string
  sla_due_at: string | null
  created_at: string | null
  project?: { id: number; code: string; name: string } | null
  task?: { id: number; key: string; title: string } | null
}

export interface SearchResult {
  type: 'task' | 'requirement' | 'issue' | 'release' | 'project' | 'client' | 'user' | 'document' | 'wiki' | 'article' | 'invoice' | 'ticket' | 'diagram' | 'presentation' | 'file'
  id: number
  title: string
  subtitle: string | null
  link: string
}

export interface FileVersion {
  id: number
  version: number
  name: string
  mime: string
  size: number
  uploaded_at: string | null
  uploader: Actor | null
}

export interface KnowledgeDocument {
  id: number
  title: string
  category: string
  visibility?: 'internal' | 'shared'
  project?: { id: number; code: string; name: string } | null
  client?: { id: number; name: string } | null
  creator?: Actor | null
  current_version?: FileVersion | null
  versions?: FileVersion[]
  comments_count?: number
  created_at?: string
  updated_at?: string
  abilities: Partial<Record<'edit' | 'delete', boolean>>
}

export interface WikiEntry {
  id: number
  title: string
  slug: string
  category?: string | null
  body_markdown?: string
  excerpt?: string
  visibility?: 'internal' | 'shared'
  project?: { id: number; name: string } | null
  creator?: { id: number; name: string } | null
  children?: { id: number; title: string }[]
  updated_at?: string
  abilities: Partial<Record<'edit' | 'delete', boolean>>
}

export interface KnowledgeNote {
  id: number
  type: 'internal' | 'meeting' | 'technical' | 'decision' | 'sop'
  title: string
  body: string
  visibility?: 'internal' | 'shared' | null
  decided_at: string | null
  project?: { id: number; name: string } | null
  creator?: { id: number; name: string } | null
  created_at?: string
  abilities: Partial<Record<'edit' | 'delete', boolean>>
}

export interface CalendarItem {
  id: number
  type: 'meeting' | 'client_call' | 'deadline' | 'deployment' | 'maintenance' | 'reminder'
  title: string
  description: string | null
  starts_at: string
  ends_at: string
  all_day: boolean
  visibility?: 'internal' | 'shared' | null
  project?: { id: number; name: string } | null
  client?: { id: number; name: string } | null
  attendees: { id: number; name: string }[]
  abilities: { edit: boolean }
}

export interface FollowUp {
  id: number
  subject: string
  notes: string | null
  status: 'open' | 'done' | 'cancelled'
  due_at: string | null
  completed_at: string | null
  client?: { id: number; name: string } | null
  project?: { id: number; name: string } | null
  owner?: { id: number; name: string } | null
  task?: { id: number; key: string } | null
}

export interface Conversation {
  id: number
  type: 'direct' | 'group' | 'project' | 'team' | 'client'
  title: string
  project?: { id: number; name: string } | null
  participants: { id: number; name: string }[]
  latest?: { body: string; at: string | null } | null
  unread: boolean
}

export interface ChatMessage {
  id: number
  body: string
  references: { type: string; id: number; key: string }[]
  author?: { id: number; name: string } | null
  created_at: string | null
  mine: boolean
}

export interface SecretRef {
  id: number
  provider: string
  key_path: string
  description: string | null
}

export interface InfraServer {
  id: number
  name: string
  provider: string | null
  ip_address: string | null
  os: string | null
  status: 'active' | 'maintenance' | 'decommissioned'
  ssh_user: string | null
  ssh_host: string | null
  ssh_port: number | null
  ssh_secret: SecretRef | null
  notes: string | null
  projects: { id: number; code: string; name: string; role: string }[]
}

export interface InfraDomain {
  id: number
  name: string
  registrar: string | null
  dns_provider: string | null
  expires_at: string | null
  ssl_expires_at: string | null
  ssl_issuer: string | null
  status: 'active' | 'expiring' | 'expired'
  project?: { id: number; name: string } | null
  environment?: { id: number; name: string } | null
}

export interface BackupRecord {
  id: number
  type: 'database' | 'files' | 'full'
  status: 'ok' | 'failed' | 'overdue'
  last_run_at: string | null
  location_ref: string | null
  notes: string | null
  server?: { id: number; name: string } | null
  project?: { id: number; name: string } | null
}

export interface RepositoryRecord {
  id: number
  provider: 'fake' | 'github' | 'gitlab'
  full_name: string
  default_branch: string
  webhook_secret: { id: number; key_path: string; description: string | null } | null
  project?: { id: number; code: string; name: string } | null
  commits_count?: number | null
  pull_requests_count?: number | null
  html_url?: string | null
  webhook_path?: string | null
}

export interface GithubConnection {
  configured: boolean
  connected: boolean
  account: string | null
  install_url: string | null
}

export interface GithubRepoOption {
  id: number
  full_name: string
  default_branch: string
  private: boolean
}

export interface RepoDeployment {
  id: number
  environment: string
  sha: string
  ref: string | null
  status: string
  description: string | null
  url: string | null
  deployed_at: string | null
  repository?: { id: number; full_name: string } | null
  project?: { id: number; name: string } | null
}

export interface RepoCheck {
  id: number
  name: string
  status: string
  conclusion: string | null
  head_sha: string | null
  head_branch: string | null
  url: string | null
  started_at: string | null
  completed_at: string | null
  repository?: { id: number; full_name: string } | null
  project?: { id: number; name: string } | null
}

export interface RepoCommit {
  id: number
  sha: string
  message: string
  author_name: string | null
  committed_at: string | null
  url: string | null
  tasks: { id: number; key: string }[]
}

export interface RepoPullRequest {
  id: number
  number: number
  title: string
  state: 'open' | 'merged' | 'closed'
  author_name: string | null
  url: string | null
  tasks: { id: number; key: string }[]
}

export interface TimelineItem {
  at: string | null
  kind: string
  title: string
  actor: string | null
  link: string | null
}

export interface AiAgent {
  id: number
  name: string
  slug: string
  persona: string | null
  description: string | null
  status: string
  model: string | null
}

export interface AiRun {
  id: number
  kind: string
  status: 'pending' | 'approved' | 'rejected'
  agent: { id: number; name: string; slug: string; persona: string | null } | null
  subject_type: string
  subject_id: number
  input: Record<string, unknown> | null
  output: Record<string, unknown> | null
  created_at: string | null
  approved_at?: string | null
}

export interface AutomationRuleRow {
  id: number
  name: string
  trigger_event: string
  conditions: Record<string, string>
  actions: { type: string }[]
  is_active: boolean
  latest_run: { id: number; status: string; subject_type: string; subject_id: number; created_at: string | null } | null
}

export interface OrgReport {
  delivery: { open_requirements: number; open_tasks: number; open_bugs: number; failed_tests: number }
  billing: { currency: string; contract_value: number; invoiced: number; paid: number; outstanding: number; expenses: number; profit: number } | null
  maintenance: { renewals_due: number; tickets_past_sla: number }
  ledger?: LedgerSummary | null
  assistant?: { requests: number; input_tokens: number; output_tokens: number; estimated_cost: number }
  files?: { count: number; bytes: number }
}

export interface IntegrationConnection {
  id: number
  provider: string
  account_label: string
  status: string
  connected_as: string
  key_path: string | null
}

export interface WebhookEndpoint {
  id: number
  url: string
  events: string[]
  key_path: string | null
}

export interface WorkloadStats {
  assigned: number
  in_progress: number
  blocked: number
  completed_this_week: number
  overdue: number
  estimated_hours: number
  remaining_hours: number
  week_hours: number
  logged_hours_week: number
  capacity_hours: number
  is_overloaded: boolean
}

export interface WorkloadRow extends WorkloadStats {
  user: { id: number; name: string; initials: string; avatar_url: string | null; position: string | null; availability: Availability | null }
  role: string
  department: string | null
}

export interface MemberDetail {
  data: Member
  skills: Profile['skills']
  working_hours: Profile['working_hours']
  workload: WorkloadStats | null
}
