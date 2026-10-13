import type { BusinessPreferences } from '@/lib/types'

let active: BusinessPreferences | null = null

export function setMoneyFormat(format: BusinessPreferences | null): void {
  active = format
}

export function moneyFormat(): BusinessPreferences | null {
  return active
}

export function moneyPlaceholder(format: BusinessPreferences | null = active): string {
  const places = clampPlaces(format?.decimal_places)
  const decimal = decimalSeparator(format)
  if (places <= 0) return '0'
  return `0${decimal}${'0'.repeat(places)}`
}

export function sanitizeMoneyInput(raw: string, format: BusinessPreferences | null = active): string {
  const decimal = decimalSeparator(format)
  const places = clampPlaces(format?.decimal_places)
  const cleaned = raw.replace(decimal === ',' ? /[^\d,]/g : /[^\d.]/g, '')
  if (places === 0) return cleaned.replace(/\D/g, '')
  const index = cleaned.indexOf(decimal)
  if (index === -1) return cleaned
  const whole = cleaned.slice(0, index).replace(/\D/g, '')
  const fraction = cleaned.slice(index + 1).replace(/\D/g, '').slice(0, places)
  return `${whole}${decimal}${fraction}`
}

export function parseMoney(raw: string, format: BusinessPreferences | null = active): number | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === '.' || trimmed === ',') return null
  const decimal = decimalSeparator(format)
  const normalized = decimal === ',' && trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed.replace(/,/g, '')
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

/** Keep at least the stored cents so opening a field does not drop an existing amount. */
export function moneyDraft(amount: number, format: BusinessPreferences | null = active): string {
  if (!Number.isFinite(amount)) return ''
  const places = Math.max(clampPlaces(format?.decimal_places), 2)
  return Math.abs(amount).toFixed(places).replace('.', decimalSeparator(format))
}

export function formatMoneyValue(amount: number, currency: string, format: BusinessPreferences | null = active): string | null {
  if (!format || !Number.isFinite(amount)) return null
  const places = clampPlaces(format.decimal_places)
  const decimal = decimalSeparator(format)
  const thousands = thousandsSeparator(format, decimal)
  const negative = amount < 0
  const [whole, fraction = ''] = Math.abs(amount).toFixed(places).split('.')
  const grouped = thousands ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) : whole
  const number = places > 0 ? `${grouped}${decimal}${fraction}` : grouped
  const symbol = currency.toUpperCase() === format.currency.toUpperCase()
    ? (format.currency_symbol || format.currency)
    : intlSymbol(currency)
  const body = format.symbol_position === 'after' ? `${number} ${symbol}` : `${symbol}${number}`
  return negative ? `-${body}` : body
}

function clampPlaces(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 2
  return Math.min(4, Math.max(0, Math.trunc(value)))
}

function decimalSeparator(format: BusinessPreferences | null): '.' | ',' {
  return format?.decimal_separator === ',' ? ',' : '.'
}

function thousandsSeparator(format: BusinessPreferences, decimal: string): string {
  const separator = format.thousands_separator ?? ','
  if (separator !== ',' && separator !== '.' && separator !== ' ' && separator !== '') {
    return decimal === '.' ? ',' : '.'
  }
  if (separator === decimal) return decimal === '.' ? ',' : '.'
  return separator
}

function intlSymbol(code: string): string {
  try {
    const part = new Intl.NumberFormat(undefined, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0)
      .find((item) => item.type === 'currency')
    return part?.value || code
  } catch {
    return code
  }
}
