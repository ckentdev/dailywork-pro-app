import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/form'
import { QuotationFrame } from './QuotationFrame'
import { WIKI_ARTICLES, WIKI_CATEGORIES, wikiArticle, wikiInCategory } from './wiki'
import { WikiReading } from './WikiSpeech'

export function QuotationWikiPage() {
  const { slug } = useParams()
  const article = wikiArticle(slug)
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return WIKI_ARTICLES
    return WIKI_ARTICLES.filter((item) => `${item.title} ${item.summary} ${item.category}`.toLowerCase().includes(needle))
  }, [query])

  return (
    <QuotationFrame
      title="Wiki"
      meta="Reference for quotation words and rules. This module does not calculate a price."
    >
      <div className="grid items-start gap-3 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <Card>
          <CardBody className="grid gap-3 p-3">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the wiki" aria-label="Search the wiki" />
            {WIKI_CATEGORIES.map((category) => {
              const items = wikiInCategory(category).filter((item) => filtered.includes(item))
              if (items.length === 0) return null
              return (
                <div key={category}>
                  <p className="text-label-md font-semibold tracking-wide text-text uppercase">{category}</p>
                  <ul className="mt-1">
                    {items.map((item) => (
                      <li key={item.slug}>
                        <Link to={`/billing/quote/wiki/${item.slug}`} className={`block rounded-md px-2 py-1 text-body-md hover:bg-surface-hover ${item.slug === slug ? 'bg-accent-soft font-semibold text-accent' : ''}`} aria-current={item.slug === slug ? 'page' : undefined}>
                          {item.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </CardBody>
        </Card>

        {article ? (
          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title={article.title} meta={article.category} />
            <CardBody className="grid gap-3 p-3">
              <WikiReading article={article} />
              <div>
                <p className="text-label-md">Related</p>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {article.related.map((related) => {
                    const item = wikiArticle(related)
                    if (!item) return null
                    return (
                      <li key={related}>
                        <Link to={`/billing/quote/wiki/${item.slug}`} className="text-body-md text-accent hover:underline">{item.title}</Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
              <p className="text-body-md text-text-muted">To price a real project, use the Calculator. This article does not produce a selling price.</p>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Start with a question" />
            <CardBody className="grid gap-3 p-3 sm:grid-cols-2">
              {[
                ['what-is-a-quotation', 'What is a quotation?'],
                ['margin-vs-markup', 'What is the difference between margin and markup?'],
                ['risk-reserve', 'What is the risk reserve?'],
                ['formulas', 'Which formula does the calculator use?'],
              ].map(([itemSlug, label]) => (
                <Link key={itemSlug} to={`/billing/quote/wiki/${itemSlug}`} className="rounded-md border border-border p-3 hover:bg-surface-hover">
                  <p className="text-headline-md">{label}</p>
                  <p className="mt-1 text-body-md text-text-muted">{wikiArticle(itemSlug)?.summary}</p>
                </Link>
              ))}
            </CardBody>
          </Card>
        )}
      </div>
    </QuotationFrame>
  )
}
