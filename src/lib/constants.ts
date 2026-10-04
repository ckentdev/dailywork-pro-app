import type {
  AccessLevel,
  Availability,
  ChangelogType,
  DeploymentStatus,
  Environment,
  IssueSeverity,
  IssueStatus,
  Priority,
  ProjectPhase,
  ProjectStatus,
  RequirementStatus,
  TaskStatus,
  TestResultStatus,
  Tone,
} from './types'

export const REQUIREMENT_STATUSES: { value: RequirementStatus; label: string; tone: Tone }[] = [
  { value: 'draft', label: 'Draft', tone: 'neutral' },
  { value: 'proposed', label: 'Awaiting approval', tone: 'warning' },
  { value: 'approved', label: 'Approved', tone: 'info' },
  { value: 'in_development', label: 'In development', tone: 'info' },
  { value: 'testing', label: 'Testing', tone: 'warning' },
  { value: 'completed', label: 'Completed', tone: 'success' },
]

export const ISSUE_STATUSES: { value: IssueStatus; label: string; tone: Tone }[] = [
  { value: 'open', label: 'Open', tone: 'neutral' },
  { value: 'investigating', label: 'Investigating', tone: 'info' },
  { value: 'in_progress', label: 'In progress', tone: 'info' },
  { value: 'fixed', label: 'Fixed', tone: 'success' },
  { value: 'qa_testing', label: 'QA testing', tone: 'warning' },
  { value: 'verified', label: 'Verified', tone: 'success' },
  { value: 'closed', label: 'Closed', tone: 'neutral' },
  { value: 'reopened', label: 'Reopened', tone: 'danger' },
]

export const RESOLVED_ISSUE_STATUSES: IssueStatus[] = ['verified', 'closed']

export const SEVERITIES: { value: IssueSeverity; label: string; tone: Tone }[] = [
  { value: 'critical', label: 'Critical', tone: 'danger' },
  { value: 'high', label: 'High', tone: 'warning' },
  { value: 'medium', label: 'Medium', tone: 'neutral' },
  { value: 'low', label: 'Low', tone: 'neutral' },
]

export const ENVIRONMENTS: { value: Environment; label: string }[] = [
  { value: 'production', label: 'Production' },
  { value: 'staging', label: 'Staging' },
  { value: 'development', label: 'Development' },
]

export const TEST_RESULTS: { value: TestResultStatus; label: string; tone: Tone }[] = [
  { value: 'pending', label: 'Not run', tone: 'neutral' },
  { value: 'passed', label: 'Passed', tone: 'success' },
  { value: 'failed', label: 'Failed', tone: 'danger' },
  { value: 'blocked', label: 'Blocked', tone: 'warning' },
  { value: 'skipped', label: 'Skipped', tone: 'neutral' },
]

export const CHANGELOG_TYPES: { value: ChangelogType; label: string; tone: Tone }[] = [
  { value: 'added', label: 'Added', tone: 'success' },
  { value: 'improved', label: 'Improved', tone: 'info' },
  { value: 'fixed', label: 'Fixed', tone: 'warning' },
  { value: 'removed', label: 'Removed', tone: 'neutral' },
  { value: 'security', label: 'Security', tone: 'danger' },
]

export const DEPLOYMENT_STATUSES: { value: DeploymentStatus; label: string; tone: Tone }[] = [
  { value: 'pending', label: 'Pending', tone: 'neutral' },
  { value: 'deploying', label: 'Deploying', tone: 'info' },
  { value: 'successful', label: 'Successful', tone: 'success' },
  { value: 'failed', label: 'Failed', tone: 'danger' },
  { value: 'rolled_back', label: 'Rolled back', tone: 'warning' },
]

export const SUITE_TYPES: { value: string; label: string }[] = [
  { value: 'regression', label: 'Regression' },
  { value: 'browser', label: 'Browser' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'ui_ux', label: 'UI / UX' },
  { value: 'accessibility', label: 'Accessibility' },
  { value: 'security', label: 'Security' },
]

export const TASK_STATUSES: { value: TaskStatus; label: string; tone: Tone }[] = [
  { value: 'backlog', label: 'Backlog', tone: 'neutral' },
  { value: 'planned', label: 'Planned', tone: 'neutral' },
  { value: 'in_progress', label: 'In Progress', tone: 'info' },
  { value: 'blocked', label: 'Blocked', tone: 'danger' },
  { value: 'for_review', label: 'For Review', tone: 'warning' },
  { value: 'qa_testing', label: 'QA Testing', tone: 'warning' },
  { value: 'client_review', label: 'Client Review', tone: 'warning' },
  { value: 'approved', label: 'Approved', tone: 'success' },
  { value: 'ready_for_deployment', label: 'Ready for Deployment', tone: 'success' },
  { value: 'deployed', label: 'Deployed', tone: 'success' },
  { value: 'completed', label: 'Completed', tone: 'success' },
]

export const TASK_STATUS_LABEL = Object.fromEntries(TASK_STATUSES.map((s) => [s.value, s.label])) as Record<TaskStatus, string>
export const TASK_STATUS_TONE = Object.fromEntries(TASK_STATUSES.map((s) => [s.value, s.tone])) as Record<TaskStatus, Tone>
export const DONE_STATUSES: TaskStatus[] = ['deployed', 'completed']

/** Columns shown on the Kanban board, in workflow order. */
export const KANBAN_COLUMNS: TaskStatus[] = [
  'backlog',
  'planned',
  'in_progress',
  'blocked',
  'for_review',
  'qa_testing',
  'client_review',
  'approved',
  'ready_for_deployment',
  'completed',
]

export const PRIORITIES: { value: Priority; label: string; tone: Tone }[] = [
  { value: 'urgent', label: 'Urgent', tone: 'danger' },
  { value: 'high', label: 'High', tone: 'warning' },
  { value: 'medium', label: 'Medium', tone: 'neutral' },
  { value: 'low', label: 'Low', tone: 'neutral' },
]

export const PROJECT_STATUSES: { value: ProjectStatus; label: string; tone: Tone }[] = [
  { value: 'planning', label: 'Planning', tone: 'neutral' },
  { value: 'active', label: 'Active', tone: 'info' },
  { value: 'on_hold', label: 'On Hold', tone: 'warning' },
  { value: 'completed', label: 'Completed', tone: 'success' },
  { value: 'archived', label: 'Archived', tone: 'neutral' },
  { value: 'cancelled', label: 'Cancelled', tone: 'danger' },
]

export const PROJECT_PHASES: { value: ProjectPhase; label: string }[] = [
  { value: 'requirements', label: 'Requirements' },
  { value: 'development', label: 'Development' },
  { value: 'code_review', label: 'Code Review' },
  { value: 'qa', label: 'QA' },
  { value: 'release', label: 'Release' },
  { value: 'deployment', label: 'Deployment' },
  { value: 'client_review', label: 'Client Review' },
  { value: 'completed', label: 'Completed' },
  { value: 'maintenance', label: 'Maintenance' },
]

export const ACCESS_LEVELS: { value: AccessLevel; label: string; hint: string }[] = [
  { value: 'full', label: 'Full access', hint: 'Everything the project role allows' },
  { value: 'development', label: 'Development', hint: 'Tasks, code and comments' },
  { value: 'qa', label: 'QA', hint: 'Testing, bugs and task status' },
  { value: 'files', label: 'Files only', hint: 'Project documents' },
  { value: 'client_review', label: 'Client review', hint: 'Shared items and approvals' },
  { value: 'read_only', label: 'Read only', hint: 'View without changes' },
]

export const AVAILABILITY: { value: Availability; label: string; dot: string }[] = [
  { value: 'available', label: 'Available', dot: 'bg-emerald-500' },
  { value: 'busy', label: 'Busy', dot: 'bg-amber-500' },
  { value: 'in_meeting', label: 'In a meeting', dot: 'bg-sky-500' },
  { value: 'on_leave', label: 'On leave', dot: 'bg-slate-400' },
  { value: 'offline', label: 'Offline', dot: 'bg-slate-300' },
]

export const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

export const DOCUMENT_CATEGORIES = [
  { value: 'requirements', label: 'Requirements' },
  { value: 'contract', label: 'Contract' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'design', label: 'Design' },
  { value: 'screenshot', label: 'Screenshot' },
  { value: 'technical', label: 'Technical' },
  { value: 'manual', label: 'Manual' },
  { value: 'deployment', label: 'Deployment' },
  { value: 'qa_report', label: 'QA report' },
] as const

export const NOTE_TYPES = [
  { value: 'decision', label: 'Decision' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'technical', label: 'Technical' },
  { value: 'sop', label: 'SOP' },
  { value: 'internal', label: 'Internal' },
] as const

export const CALENDAR_TYPES = [
  { value: 'meeting', label: 'Meeting' },
  { value: 'client_call', label: 'Client call' },
  { value: 'deadline', label: 'Deadline' },
  { value: 'deployment', label: 'Deployment' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'reminder', label: 'Reminder' },
] as const
