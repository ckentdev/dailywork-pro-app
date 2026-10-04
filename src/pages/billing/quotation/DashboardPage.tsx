import { Link } from 'react-router-dom'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { QuotationFrame } from './QuotationFrame'

const modules = [
  {
    to: '/billing/quote/wiki',
    title: 'Wiki',
    purpose: 'Learn',
    body: 'Definitions and examples. The Wiki explains what a term means. It does not calculate a selling price or write the customer proposal.',
  },
  {
    to: '/billing/quote/calculator',
    title: 'Calculator',
    purpose: 'Calculate',
    body: 'The deterministic pricing engine. The same inputs always produce the same price. Official quotation numbers come from here.',
  },
  {
    to: '/billing/quote/assistant',
    title: 'AI Assistant',
    purpose: 'Analyze',
    body: 'Explains the calculator result, drafts wording, and points at options the calculator already priced. The assistant does not replace those numbers.',
  },
  {
    to: '/billing/quote/lifecycle',
    title: 'Lifecycle',
    purpose: 'Decide',
    body: 'Moves an inquiry from scope and pricing through approval, the customer’s decision, delivery, and closure. A sent price is revised, not overwritten.',
  },
]

const steps = [
  ['Learn', 'Quotation Wiki'],
  ['Enter data', 'Quotation Calculator'],
  ['Review numbers', 'Calculator results'],
  ['Ask questions', 'Quotation AI'],
  ['Adjust inputs', 'Quotation Calculator'],
  ['Analyze options', 'Quotation AI'],
  ['Approve the final numbers', 'Final quotation'],
]

export function QuotationDashboardPage() {
  return (
    <QuotationFrame
      title="Quotation"
      meta="Wiki teaches. Calculator calculates. AI assists. You decide."
    >
      <div className="grid gap-3 lg:grid-cols-4">
        {modules.map((module) => (
          <Link key={module.to} to={module.to} className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Card className="h-full hover:bg-surface-hover">
              <CardHeader className="min-h-0 px-3 py-2" title={module.title} meta={module.purpose} />
              <CardBody className="p-3">
                <p className="text-body-md">{module.body}</p>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="mt-3">
        <CardHeader className="min-h-0 px-3 py-2" title="How the price is built" />
        <CardBody className="p-3">
          <ol className="grid gap-1 text-body-md sm:grid-cols-2 lg:grid-cols-3">
            {['Estimated delivery cost', 'Allocated overhead', 'Risk reserve', 'Adjusted cost', 'Target gross margin', 'Selling price'].map((step, index) => (
              <li key={step}><span className="text-text-muted">{index + 1}.</span> {step}</li>
            ))}
          </ol>
          <p className="mt-3 text-body-md text-text-muted">Risk reserve protects the expected economics of the quotation. It is not guaranteed cost and it is not guaranteed profit.</p>
        </CardBody>
      </Card>

      <Card className="mt-3">
        <CardHeader className="min-h-0 px-3 py-2" title="A beginner’s path" />
        <CardBody className="p-3">
          <ol className="grid gap-2 sm:grid-cols-2">
            {steps.map(([action, place], index) => (
              <li key={action} className="text-body-md"><span className="text-text-muted">{index + 1}.</span> <span className="font-semibold">{action}.</span> {place}</li>
            ))}
          </ol>
        </CardBody>
      </Card>
    </QuotationFrame>
  )
}
