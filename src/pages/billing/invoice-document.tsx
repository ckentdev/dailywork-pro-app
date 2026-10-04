import { formatDate, formatMoney, humanize } from '@/lib/utils'

export const CURRENCIES = ['PHP', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'JPY', 'AED', 'INR'] as const

export type DiscountKind = 'none' | 'percent' | 'amount'

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function invoiceMath(subtotal: number, taxPercent: number, kind: DiscountKind, value: number) {
  const taxRate = Number.isFinite(taxPercent) ? Math.min(Math.max(taxPercent, 0), 100) : 0
  const safe = Number.isFinite(value) ? Math.max(value, 0) : 0
  const raw = kind === 'percent' ? roundMoney(subtotal * Math.min(safe, 100) / 100) : kind === 'amount' ? roundMoney(safe) : 0
  const discount = Math.min(raw, Math.max(subtotal, 0))
  const taxable = roundMoney(Math.max(subtotal, 0) - discount)
  const tax = roundMoney(taxable * taxRate / 100)
  return { discount, tax, total: roundMoney(taxable + tax) }
}

export function discountCaption(kind: DiscountKind, label: string, value: number) {
  const name = label.trim() || (kind === 'amount' ? 'Less' : 'Discount')
  return kind === 'percent' ? `${name} (${value}%)` : name
}

export interface InvoiceView {
  key: string
  status: string
  currency: string
  issueDate: string | null
  dueDate: string | null
  orgName: string
  clientName: string | null
  clientAddress: string | null
  projectName: string | null
  lines: { description: string; quantity: string; price: number; amount: number }[]
  subtotal: number
  discount: number
  discountLabel: string
  taxPercent: number
  tax: number
  total: number
  paid: number
  balance: number
  notes: string | null
}

const sheet = 'invoice-sheet bg-white p-6 text-[#10181b]'

export function InvoiceSheet({ view }: { view: InvoiceView }) {
  const money = (amount: number) => formatMoney(amount, view.currency)
  return (
    <article id="invoice-sheet" className={sheet}>
      <header className="flex items-start justify-between gap-6 border-b border-[#dde3e5] pb-4">
        <div>
          <p className="text-xs tracking-wide text-[#5c6b70] uppercase">Invoice</p>
          <h2 className="mt-1 text-[22px] leading-tight font-semibold">{view.key}</h2>
          <p className="mt-1 text-sm text-[#5c6b70]">{humanize(view.status)}</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold">{view.orgName}</p>
          <p className="mt-2 text-xs text-[#5c6b70]">Issued {formatDate(view.issueDate)}</p>
          <p className="text-xs text-[#5c6b70]">Due {formatDate(view.dueDate)}</p>
        </div>
      </header>
      <div className="grid gap-4 py-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-[#5c6b70]">Bill to</p>
          <p className="font-medium">{view.clientName ?? '—'}</p>
          {view.clientAddress && <p className="whitespace-pre-wrap text-[#5c6b70]">{view.clientAddress}</p>}
        </div>
        <div>
          <p className="text-xs text-[#5c6b70]">Project</p>
          <p className="font-medium">{view.projectName ?? '—'}</p>
        </div>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-y border-[#dde3e5] text-left text-xs text-[#5c6b70]">
            <th className="py-2 font-medium">Description</th>
            <th className="py-2 text-right font-medium">Qty</th>
            <th className="py-2 text-right font-medium">Price</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {view.lines.map((line, index) => (
            <tr key={`${line.description}-${index}`} className="border-b border-[#dde3e5]">
              <td className="py-2 pr-3">{line.description}</td>
              <td className="py-2 text-right tabular-nums">{line.quantity}</td>
              <td className="py-2 text-right tabular-nums">{money(line.price)}</td>
              <td className="py-2 text-right tabular-nums">{money(line.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-4 ml-auto w-full max-w-xs space-y-1 text-sm">
        <Total label="Subtotal" value={money(view.subtotal)} />
        {view.discount > 0 && <Total label={view.discountLabel} value={`−${money(view.discount)}`} />}
        <Total label={`Tax ${view.taxPercent}%`} value={money(view.tax)} />
        <Total label="Total" value={money(view.total)} strong />
        <Total label="Paid" value={money(view.paid)} />
        <Total label="Balance" value={money(view.balance)} strong />
      </dl>
      {view.notes && <p className="mt-6 text-sm whitespace-pre-wrap text-[#5c6b70]">{view.notes}</p>}
    </article>
  )
}

function Total({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between border-t border-[#dde3e5] pt-1 font-semibold' : 'flex justify-between text-[#5c6b70]'}>
      <dt>{label}</dt>
      <dd className="text-[#10181b] tabular-nums">{value}</dd>
    </div>
  )
}

export function downloadInvoice(view: InvoiceView) {
  const money = (amount: number) => formatMoney(amount, view.currency)
  const rows = view.lines.map((line) => `<tr><td>${escapeHtml(line.description)}</td><td class="num">${escapeHtml(line.quantity)}</td><td class="num">${escapeHtml(money(line.price))}</td><td class="num">${escapeHtml(money(line.amount))}</td></tr>`).join('')
  const discount = view.discount > 0 ? `<div class="row"><span>${escapeHtml(view.discountLabel)}</span><span>−${escapeHtml(money(view.discount))}</span></div>` : ''
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(view.key)}</title>
<style>
  body { margin: 32px; color: #10181b; font: 14px/1.5 "Instrument Sans", sans-serif; }
  header, .parties { display: flex; justify-content: space-between; gap: 24px; }
  h1 { margin: 0; font-size: 22px; }
  .muted { color: #5c6b70; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { padding: 8px 0; border-bottom: 1px solid #dde3e5; text-align: left; }
  .num { text-align: right; }
  .totals { width: 240px; margin-left: auto; margin-top: 16px; }
  .row { display: flex; justify-content: space-between; margin: 4px 0; }
  .strong { font-weight: 600; border-top: 1px solid #dde3e5; padding-top: 6px; }
</style></head><body>
<header><div><p class="muted">Invoice</p><h1>${escapeHtml(view.key)}</h1><p class="muted">${escapeHtml(humanize(view.status))}</p></div>
<div><strong>${escapeHtml(view.orgName)}</strong><p class="muted">Issued ${escapeHtml(formatDate(view.issueDate))}<br>Due ${escapeHtml(formatDate(view.dueDate))}</p></div></header>
<div class="parties"><div><p class="muted">Bill to</p><strong>${escapeHtml(view.clientName ?? '—')}</strong><p class="muted">${escapeHtml(view.clientAddress ?? '')}</p></div>
<div><p class="muted">Project</p><strong>${escapeHtml(view.projectName ?? '—')}</strong></div></div>
<table><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="totals">
<div class="row"><span>Subtotal</span><span>${escapeHtml(money(view.subtotal))}</span></div>
${discount}
<div class="row"><span>Tax ${view.taxPercent}%</span><span>${escapeHtml(money(view.tax))}</span></div>
<div class="row strong"><span>Total</span><span>${escapeHtml(money(view.total))}</span></div>
<div class="row"><span>Paid</span><span>${escapeHtml(money(view.paid))}</span></div>
<div class="row strong"><span>Balance</span><span>${escapeHtml(money(view.balance))}</span></div>
</div>
${view.notes ? `<p class="muted">${escapeHtml(view.notes)}</p>` : ''}
</body></html>`
  const file = new Blob([html], { type: 'text/html' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `${view.key}.html`
  link.click()
  URL.revokeObjectURL(link.href)
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
}
