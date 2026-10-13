import { FileQuestion } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { usePageDocumentTitle } from '@/lib/page-meta'

export function NotFoundPage() {
  usePageDocumentTitle('Page not found')
  return (
    <EmptyState
      icon={FileQuestion}
      title="Page not found"
      hint="It may have been moved, or you may not have access to it."
      action={
        <Button asChild variant="primary">
          <Link to="/">Back to dashboard</Link>
        </Button>
      }
      className="py-24"
    />
  )
}
