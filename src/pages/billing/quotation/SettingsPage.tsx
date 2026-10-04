import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/form'
import { CURRENCIES } from '@/pages/billing/invoice-document'
import { QuotationFrame } from './QuotationFrame'
import { WikiHint } from './WikiHint'
import { loadQuoteSettings, saveQuoteSettings, type QuoteSettings } from './session'

function numberIn(value: string, max: number) {
  if (value.trim() === '') return true
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= max
}

export function QuotationSettingsPage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [form, setForm] = useState<QuoteSettings>(() => loadQuoteSettings(userId))
  const [error, setError] = useState('')

  function set<K extends keyof QuoteSettings>(key: K, value: QuoteSettings[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function save() {
    if (!userId) return
    if (!numberIn(form.overhead_percent, 100) || !numberIn(form.max_risk_percent, 100) || !numberIn(form.tax_percent, 100)) {
      setError('Overhead, maximum risk, and tax must be between 0 and 100.')
      return
    }
    if (!numberIn(form.minimum_margin, 90) || !numberIn(form.target_margin, 90) || !numberIn(form.premium_margin, 90)) {
      setError('Margins must be between 0 and 90, or left blank to use the offering default.')
      return
    }
    const minimum = form.minimum_margin.trim() === '' ? null : Number(form.minimum_margin)
    const target = form.target_margin.trim() === '' ? null : Number(form.target_margin)
    const premium = form.premium_margin.trim() === '' ? null : Number(form.premium_margin)
    if (minimum !== null && target !== null && minimum > target) {
      setError('The minimum margin cannot be higher than the target margin.')
      return
    }
    if (target !== null && premium !== null && target > premium) {
      setError('The target margin cannot be higher than the premium margin.')
      return
    }
    saveQuoteSettings(userId, { ...form, method_chosen: true })
    setError('')
    toast.success('Quotation defaults saved. The next calculator session uses them.')
  }

  return (
    <QuotationFrame
      title="Settings"
      meta="Defaults for the next calculator session. A saved default does not change a price you already calculated."
    >
      <Card>
        <CardHeader className="min-h-0 px-3 py-2" title="Pricing defaults" />
        <CardBody className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={<WikiHint slug="pricing-methods" label="Pricing method" />}>
            <Select value={form.pricing_method} onChange={(event) => set('pricing_method', event.target.value === 'markup' ? 'markup' : 'margin')}>
              <option value="margin">Gross margin</option>
              <option value="markup">Markup</option>
            </Select>
          </Field>
          <Field label="Currency">
            <Select value={form.currency} onChange={(event) => set('currency', event.target.value)}>
              {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
            </Select>
          </Field>
          <Field label={<WikiHint slug="overhead" label="Overhead method" />}>
            <Select value={form.overhead_method} onChange={(event) => set('overhead_method', event.target.value)}>
              <option value="rate">Percent of direct cost</option>
              <option value="fixed">Fixed amount</option>
              <option value="both">Percent and fixed amount</option>
            </Select>
          </Field>
          <Field label={<WikiHint slug="overhead" label="Overhead %" />}>
            <Input inputMode="decimal" value={form.overhead_percent} onChange={(event) => set('overhead_percent', event.target.value)} />
          </Field>
          <Field label={<WikiHint slug="risk" label="Risk level" />} hint="Blank lets the calculator score the project.">
            <Select value={form.risk_level} onChange={(event) => set('risk_level', event.target.value)}>
              <option value="">Automatic</option>
              <option value="very_low">Very low</option>
              <option value="low">Low</option>
              <option value="moderate">Moderate</option>
              <option value="high">High</option>
              <option value="very_high">Very high</option>
              <option value="extreme">Extreme</option>
            </Select>
          </Field>
          <Field label={<WikiHint slug="risk" label="Maximum automatic risk %" />}>
            <Input inputMode="decimal" value={form.max_risk_percent} onChange={(event) => set('max_risk_percent', event.target.value)} />
          </Field>
          <Field label={<WikiHint slug="minimum-margin" label="Minimum margin %" />} optional>
            <Input inputMode="decimal" value={form.minimum_margin} onChange={(event) => set('minimum_margin', event.target.value)} />
          </Field>
          <Field label={<WikiHint slug="gross-margin" label="Target margin %" />} optional>
            <Input inputMode="decimal" value={form.target_margin} onChange={(event) => set('target_margin', event.target.value)} />
          </Field>
          <Field label={<WikiHint slug="gross-margin" label="Premium margin %" />} optional>
            <Input inputMode="decimal" value={form.premium_margin} onChange={(event) => set('premium_margin', event.target.value)} />
          </Field>
          <Field label={<WikiHint slug="taxes" label="Tax %" />} optional>
            <Input inputMode="decimal" value={form.tax_percent} onChange={(event) => set('tax_percent', event.target.value)} />
          </Field>
          <Field label="Round to">
            <Select value={form.round_to} onChange={(event) => set('round_to', event.target.value)}>
              <option value="100">100</option>
              <option value="500">500</option>
              <option value="1000">1,000</option>
              <option value="5000">5,000</option>
            </Select>
          </Field>
          {error && <p className="text-body-md text-danger sm:col-span-2 lg:col-span-4">{error}</p>}
          <div className="sm:col-span-2 lg:col-span-4">
            <Button type="button" variant="primary" onClick={save}>Save defaults</Button>
          </div>
        </CardBody>
      </Card>
    </QuotationFrame>
  )
}
