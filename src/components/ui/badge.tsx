import { ArrowDown, ArrowUp, ChevronsUp, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import { DEPLOYMENT_STATUSES, ISSUE_STATUSES, PRIORITIES, PROJECT_STATUSES, REQUIREMENT_STATUSES, TASK_STATUS_LABEL, TASK_STATUS_TONE, TEST_RESULTS } from '@/lib/constants'
import type {
  DeploymentStatus,
  EnvironmentKind,
  HealthState,
  IssueSeverity,
  IssueStatus,
  Priority,
  ProjectStatus,
  ReleaseStatus,
  RequirementStatus,
  TaskStatus,
  TestResultStatus,
  Tone,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const tones: Record<Tone, string> = {
  neutral: 'bg-surface-hover text-text-muted',
  info: 'bg-primary-subtle text-primary',
  success: 'bg-primary-subtle text-success',
  warning: 'bg-amber-50 text-warning dark:bg-amber-950/50',
  danger: 'bg-red-50 text-danger dark:bg-red-950/40',
}

const dots: Record<Tone, string> = {
  neutral: 'bg-slate-400',
  info: 'bg-blue-500',
  success: 'bg-green-600',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
}

export function Badge({ tone = 'neutral', dot = false, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-px text-xs leading-none font-semibold whitespace-nowrap', tones[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', dots[tone])} />}
      {children}
    </span>
  )
}

export function StatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  return (
    <Badge tone={TASK_STATUS_TONE[status]} dot className={className}>
      {TASK_STATUS_LABEL[status]}
    </Badge>
  )
}

export function StatusDot({ status }: { status: TaskStatus }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', dots[TASK_STATUS_TONE[status]])} aria-hidden />
}

const priorityIcon = { urgent: ChevronsUp, high: ArrowUp, medium: Minus, low: ArrowDown } as const
const priorityColor = { urgent: 'text-red-600', high: 'text-amber-600', medium: 'text-slate-500', low: 'text-slate-400' } as const

export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  const Icon = priorityIcon[priority]
  return <Icon className={cn('size-3.5 shrink-0', priorityColor[priority], className)} aria-label={`${priority} priority`} />
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const meta = PRIORITIES.find((p) => p.value === priority)
  return (
    <span className="inline-flex items-center gap-1 text-body-sm text-slate-600 dark:text-slate-400">
      <PriorityIcon priority={priority} />
      {meta?.label}
    </span>
  )
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const meta = PROJECT_STATUSES.find((s) => s.value === status)
  return (
    <Badge tone={meta?.tone ?? 'neutral'} dot>
      {meta?.label ?? status}
    </Badge>
  )
}

function ToneBadge<T extends string>({ value, options }: { value: T; options: { value: T; label: string; tone: Tone }[] }) {
  const meta = options.find((option) => option.value === value)
  return (
    <Badge tone={meta?.tone ?? 'neutral'} dot>
      {meta?.label ?? value}
    </Badge>
  )
}

export function RequirementStatusBadge({ status }: { status: RequirementStatus }) {
  return <ToneBadge value={status} options={REQUIREMENT_STATUSES} />
}

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  return <ToneBadge value={status} options={ISSUE_STATUSES} />
}

export function TestResultBadge({ result }: { result: TestResultStatus }) {
  return <ToneBadge value={result} options={TEST_RESULTS} />
}

export function DeploymentStatusBadge({ status }: { status: DeploymentStatus }) {
  return <ToneBadge value={status} options={DEPLOYMENT_STATUSES} />
}

export function ReleaseStatusBadge({ status }: { status: ReleaseStatus }) {
  return (
    <Badge tone={status === 'released' ? 'success' : 'neutral'} dot>
      {status === 'released' ? 'Released' : 'Draft'}
    </Badge>
  )
}

export function EnvironmentBadge({ kind, name }: { kind: EnvironmentKind; name: string }) {
  return <Badge tone={kind === 'production' ? 'danger' : kind === 'staging' ? 'info' : 'neutral'}>{name}</Badge>
}

const severityStyle: Record<IssueSeverity, string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200',
  medium: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  low: 'text-slate-500 border border-slate-200 dark:border-slate-700',
}

export function SeverityBadge({ severity }: { severity: IssueSeverity }) {
  return <span className={cn('inline-flex items-center rounded-sm px-2 py-1 text-xs leading-none font-medium capitalize', severityStyle[severity])}>{severity}</span>
}

const healthTone: Record<HealthState, Tone> = { good: 'success', warning: 'warning', danger: 'danger', neutral: 'neutral' }

export function HealthDot({ state, className }: { state: HealthState; className?: string }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', dots[healthTone[state]], className)} aria-label={state} />
}

export function healthToneOf(state: HealthState): Tone {
  return healthTone[state]
}
