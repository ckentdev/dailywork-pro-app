import { Info } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { wikiArticle } from './wiki'
import { stopWikiSpeech, WikiReading } from './WikiSpeech'

export function WikiHint({ slug, label }: { slug: string; label: string }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(slug)
  const article = wikiArticle(view) ?? wikiArticle(slug)
  if (!article) return label

  return (
    <span className="inline-flex items-center gap-1">
      {label}
      <button
        type="button"
        aria-label={`What is ${label}?`}
        title="What is this?"
        className="text-text-muted hover:text-text"
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setView(slug)
          setOpen(true)
        }}
      >
        <Info className="size-3.5" aria-hidden />
      </button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) stopWikiSpeech()
          setOpen(next)
          if (!next) setView(slug)
        }}
        title={article.title}
        description={article.category}
        footer={(
          <Button asChild>
            <Link to={`/billing/quote/wiki/${article.slug}`} onClick={() => setOpen(false)}>Open in Wiki</Link>
          </Button>
        )}
      >
        <WikiReading article={article} />
        {article.related.length > 0 && (
          <div>
            <p className="text-label-md">Related</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {article.related.map((related) => {
                const item = wikiArticle(related)
                if (!item) return null
                return (
                  <li key={related}>
                    <button type="button" className="text-body-md text-accent hover:underline" onClick={() => { stopWikiSpeech(); setView(related) }}>
                      {item.title}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </Dialog>
    </span>
  )
}
