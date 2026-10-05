import { useNavigate } from 'react-router-dom'
import { ActorName, AvatarStack } from '@/components/ui/avatar'
import { HealthDot, ProjectStatusBadge } from '@/components/ui/badge'
import { Tooltip } from '@/components/ui/menu'
import { Table, Td, Th, Tr } from '@/components/ui/page'
import { PROJECT_PHASES } from '@/lib/constants'
import type { Project } from '@/lib/types'
import { cn, dueLabel } from '@/lib/utils'

export function ProgressBar({ done, total, className }: { done: number; total: number; className?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="h-1 flex-1 rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-1 rounded-full bg-slate-900 dark:bg-slate-100" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-9 text-right text-xs text-slate-500 tabular-nums">{pct}%</span>
    </div>
  )
}

export function HealthStrip({ project }: { project: Project }) {
  if (!project.health?.length) return <span className="text-slate-400">—</span>
  return (
    <span className="inline-flex items-center gap-1">
      {project.health.map((h) => (
        <Tooltip key={h.key} content={`${h.label}: ${h.value}${h.detail ? ` — ${h.detail}` : ''}`}>
          <span className="inline-flex p-0.5">
            <HealthDot state={h.state} />
          </span>
        </Tooltip>
      ))}
    </span>
  )
}

export function ProjectTable({ projects, showClient = true }: { projects: Project[]; showClient?: boolean }) {
  const navigate = useNavigate()
  return (
    <Table className="table-fixed">
      <thead>
        <tr>
          <Th className="w-[34%] min-w-72">Project</Th>
          {showClient && <Th className="hidden w-[18%] md:table-cell">Client</Th>}
          <Th className="w-28">Status</Th>
          <Th className="hidden w-32 lg:table-cell">Phase</Th>
          <Th className="hidden w-36 sm:table-cell">Progress</Th>
          <Th className="w-28">Health</Th>
          <Th className="hidden w-40 xl:table-cell">Manager</Th>
          <Th className="hidden w-28 lg:table-cell">Team</Th>
          <Th className="w-24">Due</Th>
        </tr>
      </thead>
      <tbody>
        {projects.map((project) => {
          const overdue = project.due_date && project.status !== 'completed' && new Date(`${project.due_date}T23:59:59`) < new Date()
          return (
            <Tr key={project.id} onClick={() => navigate(`/projects/${project.id}`)}>
              <Td className="w-[34%] min-w-72">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="mono-id w-14 shrink-0 text-xs text-slate-500">{project.code}</span>
                  <span className="min-w-0 flex-1 truncate font-medium" title={project.name}>{project.name}</span>
                  {project.awaiting_client_since && <span className="shrink-0 rounded-sm bg-amber-50 px-1 text-[11px] text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Waiting on client</span>}
                </div>
              </Td>
              {showClient && <Td className="hidden truncate text-slate-600 md:table-cell dark:text-slate-400" title={project.client?.name ?? undefined}>{project.client?.name ?? '—'}</Td>}
              <Td>
                <ProjectStatusBadge status={project.status} />
              </Td>
              <Td className="hidden text-slate-600 lg:table-cell dark:text-slate-400">{PROJECT_PHASES.find((p) => p.value === project.phase)?.label}</Td>
              <Td className="hidden sm:table-cell">
                <ProgressBar done={project.stats?.tasks_done ?? 0} total={project.stats?.tasks_total ?? 0} />
              </Td>
              <Td>
                <HealthStrip project={project} />
              </Td>
              <Td className="hidden max-w-40 xl:table-cell">
                <ActorName actor={project.owner} fallback="—" />
              </Td>
              <Td className="hidden lg:table-cell">{project.members_preview?.length ? <AvatarStack actors={project.members_preview} max={4} size="xs" /> : <span className="text-slate-400">—</span>}</Td>
              <Td className={cn('text-xs whitespace-nowrap', overdue ? 'font-medium text-red-600' : 'text-slate-600 dark:text-slate-400')}>{project.due_date ? dueLabel(project.due_date) : '—'}</Td>
            </Tr>
          )
        })}
      </tbody>
    </Table>
  )
}
