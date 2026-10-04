import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { useAssistant } from '@/components/assistant/assistant'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { formatMoney } from '@/lib/utils'
import type { QuoteSnapshot } from './session'

const FOCUSES = [
  ['Explain this price', 'Explain this quotation in plain language. Use only the figures below. Do not invent a new price.'],
  ['Draft the scope', 'Draft customer-facing scope from the calculation below. Keep the official price unchanged.'],
  ['Draft assumptions', 'Draft assumptions and exclusions from the calculation below. Do not change the price.'],
  ['Draft payment terms', 'Draft payment terms from the milestones in the calculation below.'],
] as const

function brief(quote: QuoteSnapshot) {
  const money = quote.currency
  const payments = quote.payments.map((row) => `${row.percent}% ${row.label} (${formatMoney(row.amount, money)})`).join('; ')
  return [
    quote.title || 'Quotation',
    quote.scope ? `Scope: ${quote.scope}` : '',
    `Direct cost ${formatMoney(quote.direct, money)}`,
    `Overhead ${formatMoney(quote.overhead, money)}`,
    `Risk reserve ${formatMoney(quote.riskReserve, money)}`,
    `Adjusted cost ${formatMoney(quote.adjustedCost, money)}`,
    `Target price ${formatMoney(quote.targetPrice, money)}`,
    `Discount ${formatMoney(quote.discount, money)}`,
    `Final price ${formatMoney(quote.finalPrice, money)}`,
    `Tax ${formatMoney(quote.tax, money)}`,
    `Customer total ${formatMoney(quote.customerTotal, money)}`,
    `Gross margin ${Math.round(quote.finalMargin * 10000) / 100}%`,
    payments ? `Payments: ${payments}` : '',
    quote.exclusions.length ? `Exclusions: ${quote.exclusions.join(' ')}` : '',
    'These figures come from the Calculator. They are the official price.',
  ].filter(Boolean).join('\n')
}

export function QuotationAgentFocus({ quote }: { quote: QuoteSnapshot | null }) {
  const { can } = useAuth()
  const assistant = useAssistant()
  const [prompt, setPrompt] = useState('')

  if (!quote) {
    return (
      <Card>
        <CardHeader className="min-h-0 px-3 py-2" title="Agent focus" meta="The agent explains a calculator result. It does not invent a price." />
        <CardBody className="grid gap-3 p-3">
          <p className="text-body-md">Calculate a price first. The agent focuses on that result.</p>
          <div><Button asChild variant="primary"><Link to="/billing/quote/calculator">Open the Calculator</Link></Button></div>
        </CardBody>
      </Card>
    )
  }

  if (!can('assistant.use')) return null

  const ask = (text: string) => {
    const body = text.trim()
    if (body === '') return
    assistant.open({ prompt: body, quote: brief(quote) })
  }

  return (
    <Card>
      <CardHeader className="min-h-0 px-3 py-2" title="Agent focus" meta="The agent explains this calculation. The official price stays in the Calculator." />
      <CardBody className="grid gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="size-4 text-primary" aria-hidden />
          <input
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') ask(prompt)
            }}
            placeholder="Ask about this quotation…"
            aria-label="Question for the quotation agent"
            autoFocus
            className="h-control min-w-0 flex-1 bg-transparent text-body-md text-text outline-none placeholder:text-text-muted"
          />
          <Button type="button" variant="primary" size="sm" disabled={prompt.trim() === ''} onClick={() => ask(prompt)}>Ask</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {FOCUSES.map(([label, text]) => (
            <Button key={label} type="button" size="sm" onClick={() => ask(text)}>{label}</Button>
          ))}
        </div>
        <p className="text-body-md text-text-muted">Focused on {quote.title.trim() || 'the latest calculation'}. Approving a draft does not replace the calculator price.</p>
      </CardBody>
    </Card>
  )
}
