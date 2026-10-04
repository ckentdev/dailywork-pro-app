import { TicketsPage } from '@/pages/tickets/TicketsPage'
import { useProject } from './ProjectLayout'

export function ProjectTickets() {
  const { project } = useProject()
  return <TicketsPage projectId={project.id} />
}
