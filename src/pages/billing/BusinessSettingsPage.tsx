import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { formatMoneyValue, setMoneyFormat } from '@/lib/money'
import type { BusinessPreferences } from '@/lib/types'
import { CURRENCIES } from '@/pages/billing/invoice-document'

const SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  PHP: '₱',
  JPY: '¥',
  AUD: 'A$',
  CAD: 'C$',
  SGD: 'S$',
  INR: '₹',
  AED: 'د.إ',
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function yearLabel(month: number): string {
  const today = new Date()
  const startYear = today.getMonth() + 1 < month ? today.getFullYear() - 1 : today.getFullYear()
  const start = new Date(startYear, month - 1, 1)
  const end = new Date(startYear + 1, month - 1, 0)
  const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return `${iso(start)} – ${iso(end)}`
}

export function BusinessSettingsPage() {
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['business-settings'],
    queryFn: () => api.get<{ data: BusinessPreferences }>('/organization/business').then((body) => body.data),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  return <BusinessSettingsForm key={JSON.stringify(data)} settings={data} />
}

function BusinessSettingsForm({ settings }: { settings: BusinessPreferences }) {
  const { can, refresh } = useAuth()
  const queryClient = useQueryClient()
  const canEdit = can('billing.edit')
  const [currency, setCurrency] = useState(settings.currency)
  const [symbol, setSymbol] = useState(settings.currency_symbol)
  const [position, setPosition] = useState<'before' | 'after'>(settings.symbol_position)
  const [decimal, setDecimal] = useState<'.' | ','>(settings.decimal_separator)
  const [thousands, setThousands] = useState(settings.thousands_separator === ' ' ? ' ' : settings.thousands_separator)
  const [places, setPlaces] = useState(String(settings.decimal_places))
  const [yearMonth, setYearMonth] = useState(String(settings.financial_year_start_month))
  const [taxName, setTaxName] = useState(settings.tax_name)
  const [taxPercent, setTaxPercent] = useState(String(settings.tax_percent))
  const [taxNumber, setTaxNumber] = useState(settings.tax_number ?? '')
  const [pricesIncludeTax, setPricesIncludeTax] = useState(settings.prices_include_tax)

  const currencies = CURRENCIES.includes(currency as (typeof CURRENCIES)[number]) ? CURRENCIES : [currency, ...CURRENCIES]
  const separatorClash = thousands !== '' && thousands === decimal
  const draft: BusinessPreferences = {
    currency,
    currency_symbol: symbol.trim() || currency,
    symbol_position: position,
    decimal_separator: decimal,
    thousands_separator: thousands,
    decimal_places: Number(places),
    financial_year_start_month: Number(yearMonth),
    financial_year_start: settings.financial_year_start,
    financial_year_end: settings.financial_year_end,
    tax_name: taxName.trim() || 'Tax',
    tax_percent: Number(taxPercent) || 0,
    prices_include_tax: pricesIncludeTax,
    tax_number: taxNumber.trim() || null,
  }
  const preview = formatMoneyValue(1234.5, currency, draft) ?? '1,234.50'

  const save = useMutation({
    mutationFn: () => api.patch<{ data: BusinessPreferences }>('/organization/business', {
      currency: currency.toUpperCase(),
      currency_symbol: symbol.trim(),
      symbol_position: position,
      decimal_separator: decimal,
      thousands_separator: thousands,
      decimal_places: Number(places),
      financial_year_start_month: Number(yearMonth),
      tax_name: taxName.trim(),
      tax_percent: taxPercent.trim() === '' ? 0 : Number(taxPercent),
      tax_number: taxNumber.trim() || null,
      prices_include_tax: pricesIncludeTax,
    }),
    onSuccess: (body) => {
      setMoneyFormat(body.data)
      toast.success('Business settings saved')
      queryClient.setQueryData(['business-settings'], body.data)
      void refresh()
      void queryClient.invalidateQueries({ queryKey: ['ledger'] })
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
      void queryClient.invalidateQueries({ queryKey: ['organization'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <Page>
      <PageHeader
        title="Business settings"
        meta="Currency, number format, financial year, and tax for income, expenses, and reports."
        actions={canEdit && (
          <Button variant="primary" size="sm" disabled={separatorClash || !symbol.trim() || !taxName.trim() || save.isPending} loading={save.isPending} onClick={() => save.mutate()}>
            Save changes
          </Button>
        )}
      />
      <p className="mb-4 text-body-sm text-text-muted">
        These choices change how amounts are shown and which currency new transactions use. Recorded amounts stay as they were entered.
        {!canEdit && ' Saving needs permission to edit billing.'}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Currency" meta={<span className="tabular-nums">{preview}</span>} />
          <CardBody className="space-y-3">
            <Field label="Default currency" hint="New income and expenses use this code. Older rows keep the currency they were recorded with.">
              <Select value={currency} disabled={!canEdit} onChange={(event) => {
                const next = event.target.value
                setCurrency(next)
                setSymbol(SYMBOLS[next] ?? next)
              }}>
                {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Symbol">
                <Input value={symbol} maxLength={8} disabled={!canEdit} onChange={(event) => setSymbol(event.target.value)} />
              </Field>
              <Field label="Symbol position">
                <Select value={position} disabled={!canEdit} onChange={(event) => setPosition(event.target.value === 'after' ? 'after' : 'before')}>
                  <option value="before">Before the amount</option>
                  <option value="after">After the amount</option>
                </Select>
              </Field>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Number format" />
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Decimal separator">
                <Select value={decimal} disabled={!canEdit} onChange={(event) => setDecimal(event.target.value === ',' ? ',' : '.')}>
                  <option value=".">Period (.)</option>
                  <option value=",">Comma (,)</option>
                </Select>
              </Field>
              <Field label="Thousands separator" hint={separatorClash ? 'Choose a separator that differs from the decimal separator.' : undefined}>
                <Select value={thousands === ' ' ? 'space' : thousands} disabled={!canEdit} aria-invalid={separatorClash} onChange={(event) => setThousands(event.target.value === 'space' ? ' ' : event.target.value)}>
                  <option value=",">Comma (,)</option>
                  <option value=".">Period (.)</option>
                  <option value="space">Space</option>
                  <option value="">None</option>
                </Select>
              </Field>
            </div>
            <Field label="Decimal places" hint="Amount fields use this many decimal places. Stored amounts keep their recorded value.">
              <Select value={places} disabled={!canEdit} onChange={(event) => setPlaces(event.target.value)}>
                {['0', '1', '2', '3', '4'].map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            </Field>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Financial year" meta={yearLabel(Number(yearMonth))} />
          <CardBody>
            <Field label="Starts in" hint="Income reports use the current financial year. The income list starts on these dates and can be cleared to show every transaction.">
              <Select value={yearMonth} disabled={!canEdit} onChange={(event) => setYearMonth(event.target.value)}>
                {MONTHS.map((name, index) => <option key={name} value={String(index + 1)}>{name}</option>)}
              </Select>
            </Field>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Tax" />
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tax name">
                <Input value={taxName} maxLength={40} disabled={!canEdit} onChange={(event) => setTaxName(event.target.value)} />
              </Field>
              <Field label="Tax percent">
                <Input inputMode="decimal" value={taxPercent} disabled={!canEdit} placeholder="0" onChange={(event) => setTaxPercent(event.target.value)} />
              </Field>
            </div>
            <Field label="Tax number" optional hint="Shown to people who can view billing. Hidden from clients.">
              <Input value={taxNumber} maxLength={40} disabled={!canEdit} onChange={(event) => setTaxNumber(event.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-body-sm">
              <Checkbox checked={pricesIncludeTax} disabled={!canEdit} onCheckedChange={setPricesIncludeTax} aria-label="Prices include tax" />
              Prices include tax
            </label>
          </CardBody>
        </Card>
      </div>
    </Page>
  )
}
