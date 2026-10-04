import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { formatMoney } from '@/lib/utils'
import { QuotationAgentFocus } from './AgentFocus'
import { QuotationFrame } from './QuotationFrame'
import { loadLatestQuote, loadSavedQuotes, type QuoteSnapshot } from './session'

function percentText(ratio: number) {
  return `${Math.round(ratio * 10000) / 100}%`
}

function answerFor(question: string, quote: QuoteSnapshot) {
  const money = quote.currency
  if (question === 'margin-drop') {
    if (quote.discount <= 0) {
      return `The calculator’s target gross margin is ${percentText(quote.originalMargin)} at ${formatMoney(quote.targetPrice, money)}. No discount was applied, so the margin has not been reduced.`
    }
    return `The original target margin was ${percentText(quote.originalMargin)} at ${formatMoney(quote.targetPrice, money)}. After the ${formatMoney(quote.discount, money)} discount, the final selling price became ${formatMoney(quote.finalPrice, money)}, and the gross margin became ${percentText(quote.finalMargin)}. That is a reduction of ${Math.round(quote.marginReduction * 100) / 100} percentage points. These figures come from the Calculator.`
  }
  if (question === 'markup') {
    return `Markup is calculated against cost, while gross margin is calculated against selling price. On this calculation the adjusted cost is ${formatMoney(quote.adjustedCost, money)}. The calculator used ${quote.pricingMethod === 'markup' ? `a ${percentText(quote.targetMarkup)} markup, which produces a ${percentText(quote.grossMargin)} gross margin` : `a ${percentText(quote.targetMargin)} gross margin, which requires a ${percentText(quote.targetMarkup)} markup`}. A 40% markup is not a 40% gross margin.`
  }
  if (question === 'explain') {
    return `${quote.reason} Direct cost ${formatMoney(quote.direct, money)}, overhead ${formatMoney(quote.overhead, money)}, risk reserve ${formatMoney(quote.riskReserve, money)}, adjusted cost ${formatMoney(quote.adjustedCost, money)}. Target price ${formatMoney(quote.targetRaw, money)} before rounding, offered at ${formatMoney(quote.targetPrice, money)}. ${quote.riskExplanation}`
  }
  if (question === 'budget') {
    if (!quote.budget || quote.budget.gap <= 0) {
      return 'The calculator does not have a budget below the current price. Enter the customer’s budget in the Calculator and calculate again. This page will then explain the phase and managed-service figures the calculator produces. It will not choose a lower official price.'
    }
    return `The calculator’s current price is ${formatMoney(quote.targetPrice, money)}. The requested budget is ${formatMoney(quote.budget.budget, money)}, a gap of ${formatMoney(quote.budget.gap, money)}. The calculator’s alternatives are phase 1 at ${formatMoney(quote.budget.phaseOne, money)} and phase 2 at ${formatMoney(quote.budget.phaseTwo, money)}, or a managed start at ${formatMoney(quote.budget.managedInitial, money)} then ${formatMoney(quote.budget.managedMonthly, money)} per month. Reducing the rate is not one of those options.`
  }
  return ''
}

function drafts(quote: QuoteSnapshot) {
  const money = quote.currency
  const paymentLines = quote.payments.map((row) => `${row.percent}% ${row.label} (${formatMoney(row.amount, money)})`).join('; ')
  return [
    ['Scope', quote.scope.trim() || 'Describe the deliverables in the Calculator before drafting the scope.'],
    ['Assumptions', `The price assumes the scope entered in the Calculator. The adjusted cost is ${formatMoney(quote.adjustedCost, money)}, including overhead of ${formatMoney(quote.overhead, money)} and a risk reserve of ${formatMoney(quote.riskReserve, money)}. ${quote.riskOverridden ? `The applied risk level is ${quote.riskLevel} at ${percentText(quote.riskPercent)}; the recommendation was ${quote.recommendedRiskLevel} at ${percentText(quote.recommendedRiskPercent)}.` : ''} Work outside this scope is a change request.`],
    ['Exclusions', quote.exclusions.length > 0 ? quote.exclusions.join(' ') : 'No exclusions were returned with this calculation.'],
    ['Payment terms', paymentLines || 'Add a payment schedule in the Calculator. Milestone percentages must total 100%.'],
    ['Maintenance', `${quote.maintenanceText} Amount from the calculator: ${formatMoney(quote.maintenanceAmount, money)}.`],
  ]
}

const questions = [
  ['explain', 'Explain this price'],
  ['margin-drop', 'Why did the margin change?'],
  ['markup', 'Markup or margin?'],
  ['budget', 'The budget is lower'],
]

export function QuotationAssistantPage() {
  const { session } = useAuth()
  const quote = useMemo(() => loadLatestQuote(session?.user.id), [session?.user.id])
  const saved = loadSavedQuotes(session?.user.id)
  const [question, setQuestion] = useState('explain')
  const [copied, setCopied] = useState('')

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
    } catch {
      toast.error('The draft could not be copied.')
    }
  }

  return (
    <QuotationFrame
      title="AI Assistant"
      meta="Explains the latest calculator result. Official prices stay in the Calculator."
    >
      <div className="grid gap-3">
        <QuotationAgentFocus quote={quote} />
        {!quote ? null : (
        <>
          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title={quote.title || 'Latest calculation'} meta="From the Calculator" />
            <CardBody className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Direct cost', quote.direct],
                ['Overhead', quote.overhead],
                ['Risk reserve', quote.riskReserve],
                ['Adjusted cost', quote.adjustedCost],
                ['Target price', quote.targetPrice],
                ['Discount', quote.discount],
                ['Final price', quote.finalPrice],
                ['Customer total', quote.customerTotal],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-body-md text-text-muted">{label}</p>
                  <p className="text-base font-semibold tabular-nums">{formatMoney(Number(value), quote.currency)}</p>
                </div>
              ))}
              <p className="text-body-md sm:col-span-2 lg:col-span-4">Gross margin {percentText(quote.finalMargin)}. Effective markup {percentText(quote.effectiveMarkup)}. Tax {formatMoney(quote.tax, quote.currency)}.</p>
              {quote.belowMinimum && <p className="text-body-md text-danger sm:col-span-2 lg:col-span-4">The calculator marked this price below the minimum gross margin of {percentText(quote.minimumMargin)}.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Ask about this result" />
            <CardBody className="grid gap-3 p-3">
              <div className="flex flex-wrap gap-2">
                {questions.map(([id, label]) => (
                  <Button key={id} type="button" size="sm" variant={question === id ? 'primary' : 'secondary'} onClick={() => setQuestion(id)}>{label}</Button>
                ))}
              </div>
              <p className="text-body-md">{answerFor(question, quote)}</p>
              <p className="text-body-md">
                <Link to="/billing/quote/wiki/margin-vs-markup" className="text-accent hover:underline">Learn: Margin vs Markup</Link>
                <span className="text-text-muted"> · </span>
                <Link to="/billing/quote/wiki/risk-reserve" className="text-accent hover:underline">Learn: Risk Reserve</Link>
                <span className="text-text-muted"> · </span>
                <Link to="/billing/quote/wiki/discounts" className="text-accent hover:underline">Learn: Discounts</Link>
              </p>
              {quote.alternatives.length > 0 && (
                <div>
                  <p className="text-label-md">If the discount is too deep, the calculator suggested</p>
                  <ul className="mt-1 list-disc pl-5 text-body-md">{quote.alternatives.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              )}
            </CardBody>
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            {drafts(quote).map(([label, text]) => (
              <Card key={label}>
                <CardHeader className="min-h-0 px-3 py-2" title={label} actions={<Button type="button" size="sm" onClick={() => void copy(label, text)}>{copied === label ? 'Copied' : 'Copy'}</Button>} />
                <CardBody className="p-3"><p className="text-body-md">{text}</p></CardBody>
              </Card>
            ))}
          </div>

          {quote.illustration.length > 0 && (
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Same cost, two methods" meta="Calculator illustration" />
              <CardBody className="grid gap-1 p-3">
                {quote.illustration.map((row) => (
                  <p key={row.label} className="text-body-md">{row.label}: {formatMoney(row.price, quote.currency)}, margin {row.margin}%, markup {row.markup}%.</p>
                ))}
              </CardBody>
            </Card>
          )}
        </>
        )}
      </div>
      {saved.length > 0 && (
        <p className="mt-3 text-body-md text-text-muted">{saved.length} saved calculation{saved.length === 1 ? '' : 's'}. Open one from Saved calculations to make it the result this page explains.</p>
      )}
    </QuotationFrame>
  )
}
