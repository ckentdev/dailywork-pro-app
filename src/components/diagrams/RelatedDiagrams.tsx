import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import type { DiagramRecord } from '@/lib/diagram/types'
import type { Resource } from '@/lib/types'

export function RelatedDiagrams({ type, id }: { type: string; id: number }) {
  const query = useQuery({
    queryKey: ['diagram-links', type, id],
    queryFn: () => api.get<Resource<DiagramRecord[]>>(`/diagrams/linked/${type}/${id}`).then((r) => r.data),
  })
  const rows = query.data ?? []
  if (rows.length === 0) return null

  return (
    <section className="mt-4">
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Related diagrams</h2>
      <ul className="space-y-1 text-sm">
        {rows.map((diagram) => (
          <li key={diagram.id}>
            <Link to={`/diagrams/drawio/${diagram.id}`} className="hover:underline">{diagram.name}</Link>
            <span className="ml-2 text-xs text-slate-500">{diagram.type.replace('_', ' ')}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
