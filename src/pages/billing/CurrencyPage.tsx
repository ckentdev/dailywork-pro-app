import { useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, Star } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { parseMoney } from '@/lib/money'
import { formatDate } from '@/lib/utils'
import { CURRENCIES } from '@/pages/billing/invoice-document'

const CODES = [
  ...CURRENCIES,
  'CHF', 'CNY', 'HKD', 'NZD', 'KRW', 'THB', 'MYR', 'IDR', 'VND', 'TWD',
  'MXN', 'BRL', 'ZAR', 'SEK', 'NOK', 'DKK', 'SAR', 'QAR', 'KWD', 'BHD',
] as const

const NAMES: Record<string, string> = {
  USD: 'US Dollar', PHP: 'Philippine Peso', EUR: 'Euro', GBP: 'British Pound', AUD: 'Australian Dollar',
  CAD: 'Canadian Dollar', SGD: 'Singapore Dollar', JPY: 'Japanese Yen', AED: 'UAE Dirham', INR: 'Indian Rupee',
  CHF: 'Swiss Franc', CNY: 'Chinese Yuan', HKD: 'Hong Kong Dollar', NZD: 'New Zealand Dollar', KRW: 'South Korean Won',
  THB: 'Thai Baht', MYR: 'Malaysian Ringgit', IDR: 'Indonesian Rupiah', VND: 'Vietnamese Dong', TWD: 'New Taiwan Dollar',
  MXN: 'Mexican Peso', BRL: 'Brazilian Real', ZAR: 'South African Rand', SEK: 'Swedish Krona', NOK: 'Norwegian Krone',
  DKK: 'Danish Krone', SAR: 'Saudi Riyal', QAR: 'Qatari Riyal', KWD: 'Kuwaiti Dinar', BHD: 'Bahraini Dinar',
}

const QUICK = [1, 10, 100, 1000, 10000]
const RANGES = [
  { label: '7D', days: 7 },
  { label: '30D', days: 30 },
  { label: '90D', days: 90 },
  { label: '1Y', days: 365 },
] as const
const COMPARE = ['USD', 'PHP', 'EUR', 'GBP', 'JPY', 'SGD', 'AUD', 'CAD', 'CNY', 'HKD', 'KRW', 'INR', 'AED', 'SAR']

interface RateBook {
  date: string
  rates: Record<string, number>
}

interface Point {
  date: string
  value: number
}

interface Alert {
  pair: string
  target: number
}

interface Prefs {
  favs: string[]
  alert: Alert | null
}

function prefsKey(userId: number) {
  return `dailywork.currency.${userId}`
}

function loadPrefs(userId: number): Prefs {
  const fallback: Prefs = { favs: ['USD/PHP', 'EUR/PHP', 'JPY/PHP'], alert: null }
  try {
    const saved = JSON.parse(localStorage.getItem(prefsKey(userId)) ?? 'null') as Partial<Prefs> | null
    if (!saved) return fallback
    return {
      favs: Array.isArray(saved.favs) ? saved.favs.filter((pair) => typeof pair === 'string') : fallback.favs,
      alert: saved.alert && typeof saved.alert.pair === 'string' && typeof saved.alert.target === 'number' ? saved.alert : null,
    }
  } catch {
    return fallback
  }
}

function iso(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function daysAgo(days: number) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() - days)
  return iso(date)
}

function sampleDates(days: number) {
  const count = days <= 7 ? days : days <= 30 ? 15 : days <= 90 ? 18 : 24
  const dates: string[] = []
  for (let index = 0; index < count; index += 1) {
    const back = Math.round(((count - 1 - index) * (days - 1)) / Math.max(count - 1, 1))
    dates.push(daysAgo(back))
  }
  return [...new Set(dates)]
}

async function rates(code: string, date?: string): Promise<RateBook> {
  const lower = code.toLowerCase()
  const url = date
    ? `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/${lower}.min.json`
    : `https://latest.currency-api.pages.dev/v1/currencies/${lower}.json`
  const response = await fetch(url)
  if (!response.ok) throw new Error('The latest rates are unavailable.')
  const body = (await response.json()) as { date?: string } & Record<string, unknown>
  const table = body[lower]
  if (!table || typeof table !== 'object') throw new Error('The latest rates are unavailable.')
  return { date: typeof body.date === 'string' ? body.date : date ?? '', rates: table as Record<string, number> }
}

async function ratesNear(code: string, days: number) {
  let last: unknown
  for (let extra = 0; extra < 5; extra += 1) {
    try {
      return await rates(code, daysAgo(days + extra))
    } catch (error) {
      last = error
    }
  }
  throw last instanceof Error ? last : new Error('The earlier rate is unavailable.')
}

async function historyBooks(code: string, days: number) {
  const books = await Promise.all(sampleDates(days).map(async (date) => {
    try {
      return await rates(code, date)
    } catch {
      return null
    }
  }))
  return books.filter((book): book is RateBook => book !== null).sort((left, right) => left.date.localeCompare(right.date))
}

function quote(book: RateBook | undefined, from: string, to: string) {
  if (from === to) return 1
  const value = book?.rates[to.toLowerCase()]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function formatFigure(value: number) {
  const abs = Math.abs(value)
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6
  return value.toLocaleString(undefined, { minimumFractionDigits: Math.min(digits, 2), maximumFractionDigits: digits })
}

function formatRate(value: number) {
  return value.toLocaleString(undefined, { maximumFractionDigits: value >= 1 ? 4 : 6 })
}

export function CurrencyPage() {
  const { session } = useAuth()
  const userId = session?.user.id ?? 0
  const convertRef = useRef<HTMLDivElement>(null)
  const [amount, setAmount] = useState('1')
  const [from, setFrom] = useState('USD')
  const [to, setTo] = useState('PHP')
  const [range, setRange] = useState<(typeof RANGES)[number]['days']>(30)
  const [prefs, setPrefs] = useState(() => loadPrefs(userId))
  const [target, setTarget] = useState('')
  const [copied, setCopied] = useState(false)
  const latest = useQuery({
    queryKey: ['fx', from],
    queryFn: () => rates(from),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })
  const month = useQuery({
    queryKey: ['fx-month', from],
    queryFn: () => ratesNear(from, 30),
    staleTime: 12 * 60 * 60_000,
  })
  const history = useQuery({
    queryKey: ['fx-history', from, range],
    queryFn: () => historyBooks(from, range),
    staleTime: 6 * 60 * 60_000,
  })

  const quantity = parseMoney(amount) ?? Number.NaN
  const safeAmount = Number.isFinite(quantity) ? quantity : 0
  const rate = quote(latest.data, from, to)
  const converted = rate == null ? null : safeAmount * rate
  const pair = `${from}/${to}`
  const saved = prefs.favs.includes(pair)
  const series = seriesFor(history.data, latest.data, from, to)

  function remember(next: Prefs) {
    setPrefs(next)
    localStorage.setItem(prefsKey(userId), JSON.stringify(next))
  }

  function swap() {
    setFrom(to)
    setTo(from)
  }

  async function copyResult() {
    if (converted == null) return
    const text = `${formatFigure(converted)} ${to}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      toast.error('The result could not be copied.')
    }
  }

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        breadcrumbs={[{ label: 'Billing', to: '/billing' }, { label: 'Currency' }]}
        title="Currency"
        meta="Convert, compare and track exchange rates between any two currencies."
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3">
          <div ref={convertRef}>
          <Card>
            <CardHeader className="min-h-0 px-4 py-3" title="Convert" meta={latest.isFetching && latest.data ? 'Updating' : latest.data ? 'Live' : undefined} />
            <div className="px-4 pb-4">
              <Field label="Amount">
                <MoneyInput className="!h-[52px] !text-[22px] !font-semibold" value={amount} onChange={setAmount} />
              </Field>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {QUICK.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={safeAmount === value}
                    className={`rounded-full border px-2.5 py-0.5 text-body-sm ${safeAmount === value ? 'border-primary bg-primary-subtle text-primary' : 'border-border bg-surface-hover text-text hover:border-primary hover:text-primary'}`}
                    onClick={() => setAmount(String(value))}
                  >
                    {value.toLocaleString()}
                  </button>
                ))}
              </div>
              <div className="mt-3.5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <Field label="From">
                  <Select value={from} onChange={(event) => setFrom(event.target.value)}>
                    {CODES.map((code) => <option key={code} value={code}>{code} · {NAMES[code] ?? code}</option>)}
                  </Select>
                </Field>
                <Button size="icon" aria-label="Swap currencies" onClick={swap} className="mb-0.5"><ArrowLeftRight /></Button>
                <Field label="To" className="col-span-2 sm:col-span-1">
                  <Select value={to} onChange={(event) => setTo(event.target.value)}>
                    {CODES.map((code) => <option key={code} value={code}>{code} · {NAMES[code] ?? code}</option>)}
                  </Select>
                </Field>
              </div>
              <div className="mt-4 border-t border-border pt-4" aria-live="polite">
                {latest.error ? <ErrorState error={latest.error} onRetry={() => void latest.refetch()} /> : latest.isLoading || !latest.data ? (
                  <p className="text-sm text-text-muted">Loading the latest rate…</p>
                ) : rate == null || converted == null ? (
                  <p className="text-sm text-text-muted">No rate is published for {from} to {to}.</p>
                ) : (
                  <>
                    <p className="text-body-sm text-text-muted">{formatFigure(safeAmount)} {from} =</p>
                    <p className="text-[38px] leading-none font-bold tracking-tight break-words max-md:text-[30px]">{formatFigure(converted)} {to}</p>
                    <p className="mt-1.5 text-body-sm text-text-muted tabular-nums">1 {to} = {formatRate(1 / rate)} {from}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="primary" size="sm" onClick={() => void copyResult()}>{copied ? 'Copied' : 'Copy result'}</Button>
                      <Button size="sm" onClick={() => remember({ ...prefs, favs: saved ? prefs.favs.filter((item) => item !== pair) : [...prefs.favs, pair] })}>
                        <Star className={saved ? 'fill-current' : undefined} /> {saved ? 'Saved' : 'Save pair'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </Card>
          </div>
          <ChartCard from={from} to={to} range={range} onRange={setRange} series={series} loading={history.isLoading} alert={prefs.alert} />
        </div>
        <div className="grid gap-3 self-start">
          <Card>
            <CardHeader className="min-h-0 px-4 py-3" title="Latest rate" />
            <div className="px-4 pb-4">
              {rate == null || !latest.data ? (
                <p className="text-sm text-text-muted">{latest.isLoading ? 'Loading the latest rate…' : 'No rate is published for this pair.'}</p>
              ) : (
                <>
                  <p className="text-[26px] leading-none font-bold tracking-tight tabular-nums">{formatRate(rate)} {to}</p>
                  <p className="mt-1 text-body-sm text-text-muted tabular-nums">1 {from} = {formatRate(rate)} {to}</p>
                  <p className="mt-1.5 text-body-sm text-text-muted">Rate date {formatDate(latest.data.date, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                </>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader className="min-h-0 px-4 py-3" title="Saved pairs" />
            <div className="flex flex-wrap gap-1.5 px-4 pb-4">
              {prefs.favs.length === 0 ? <p className="text-body-sm text-text-muted">Save a pair to find it here later.</p> : prefs.favs.map((item) => {
                const [left, right] = item.split('/')
                const active = item === pair
                return (
                  <button
                    key={item}
                    type="button"
                    className={`rounded-full border px-2.5 py-0.5 text-body-sm ${active ? 'border-primary bg-primary-subtle text-primary' : 'border-border bg-surface-hover hover:border-primary hover:text-primary'}`}
                    onClick={() => { if (left && right) { setFrom(left); setTo(right) } }}
                  >
                    {left} → {right}
                  </button>
                )
              })}
            </div>
          </Card>
          <Card>
            <CardHeader className="min-h-0 px-4 py-3" title="Rate alert" />
            <div className="px-4 pb-4">
              <div className="flex gap-2">
                <Input inputMode="decimal" aria-label="Target rate" placeholder="Target rate" value={target} onChange={(event) => setTarget(event.target.value)} />
                <Button variant="primary" size="sm" onClick={() => {
                  const next = Number(target)
                  if (!(next > 0)) {
                    toast.error('Enter a target rate greater than 0.')
                    return
                  }
                  remember({ ...prefs, alert: { pair, target: next } })
                }}>Set</Button>
              </div>
              <AlertNote alert={prefs.alert} rate={prefs.alert?.pair === pair ? rate : null} onClear={() => remember({ ...prefs, alert: null })} />
            </div>
          </Card>
          <Card>
            <CardHeader className="min-h-0 px-4 py-3" title={`${formatFigure(safeAmount || 1)} ${from} in other currencies`} />
            <Table>
              <thead><tr><Th>Currency</Th><Th className="text-right">Amount</Th><Th className="text-right">30D</Th></tr></thead>
              <tbody>
                {COMPARE.filter((code) => code !== from).slice(0, 9).map((code) => {
                  const now = quote(latest.data, from, code)
                  const then = quote(month.data, from, code)
                  const change = now != null && then ? (now / then - 1) * 100 : null
                  return (
                    <Tr key={code} onClick={() => { setTo(code); convertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
                      <Td className="font-medium">{code}</Td>
                      <Td className="text-right tabular-nums">{now == null ? '—' : formatFigure((safeAmount || 1) * now)}</Td>
                      <Td className={`text-right tabular-nums ${change == null ? 'text-text-muted' : change >= 0 ? 'text-success' : 'text-danger'}`}>
                        {change == null ? '—' : `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`}
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </Table>
          </Card>
        </div>
      </div>
      <p className="mt-4 text-xs text-text-muted">Published mid-market rates. The latest rate refreshes while this page is open.</p>
    </Page>
  )
}

function seriesFor(books: RateBook[] | undefined, live: RateBook | undefined, from: string, to: string): Point[] {
  const points = (books ?? []).flatMap((book) => {
    const value = quote(book, from, to)
    return value == null ? [] : [{ date: book.date, value }]
  })
  const current = quote(live, from, to)
  if (current == null || !live?.date) return points
  const last = points.at(-1)
  if (last?.date === live.date) return points.map((point, index) => index === points.length - 1 ? { date: live.date, value: current } : point)
  return [...points, { date: live.date, value: current }]
}

function AlertNote({ alert, rate, onClear }: { alert: Alert | null; rate: number | null; onClear: () => void }) {
  if (!alert) return <p className="mt-2 text-body-sm text-text-muted">Set a target to see how far the rate is from it.</p>
  if (rate == null) return <p className="mt-2 text-body-sm text-text-muted">Alert set at {formatRate(alert.target)} for {alert.pair}. <button type="button" className="text-primary hover:underline" onClick={onClear}>Clear</button></p>
  if (rate >= alert.target) {
    return <p className="mt-2 text-body-sm text-success">{alert.pair} is at or above your {formatRate(alert.target)} target. <button type="button" className="text-primary hover:underline" onClick={onClear}>Clear</button></p>
  }
  const gap = (alert.target / rate - 1) * 100
  return (
    <p className="mt-2 text-body-sm text-text-muted">
      {alert.pair} needs to rise {gap.toFixed(2)}% to reach {formatRate(alert.target)}. <button type="button" className="text-primary hover:underline" onClick={onClear}>Clear</button>
    </p>
  )
}

function ChartCard({ from, to, range, onRange, series, loading, alert }: {
  from: string
  to: string
  range: number
  onRange: (days: (typeof RANGES)[number]['days']) => void
  series: Point[]
  loading: boolean
  alert: Alert | null
}) {
  const [hover, setHover] = useState<number | null>(null)
  const values = series.map((point) => point.value)
  const low = values.length ? Math.min(...values) : 0
  const high = values.length ? Math.max(...values) : 0
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
  const first = values[0] ?? 0
  const last = values.at(-1) ?? 0
  const change = first ? (last / first - 1) * 100 : 0
  const up = change >= 0
  const label = range === 365 ? 'year' : `${range} days`

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
        <div>
          <h2 className="text-headline-md">{from} to {to}</h2>
          <p className="text-body-sm text-text-muted">Last {label} · published rates</p>
        </div>
        <div className="inline-flex rounded-md bg-surface-hover p-0.5" role="tablist" aria-label="Chart range">
          {RANGES.map((item) => (
            <button
              key={item.days}
              type="button"
              role="tab"
              aria-selected={range === item.days}
              className={`rounded-md px-2.5 py-1 text-body-sm ${range === item.days ? 'bg-surface font-semibold text-text shadow-[0_0_0_1px_var(--dw-line)]' : 'text-text-muted'}`}
              onClick={() => onRange(item.days)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="px-4 pb-4">
        {loading && series.length < 2 ? <p className="py-8 text-sm text-text-muted">Loading the rate history…</p> : series.length < 2 ? (
          <p className="py-8 text-sm text-text-muted">No published history for this pair yet.</p>
        ) : (
          <RateChart to={to} series={series} up={up} hover={hover} onHover={setHover} alert={alert?.pair === `${from}/${to}` ? alert.target : null} />
        )}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            ['Change', series.length > 1 ? `${up ? '+' : ''}${change.toFixed(2)}%` : '—', series.length > 1 && !up],
            ['High', values.length ? formatRate(high) : '—', false],
            ['Low', values.length ? formatRate(low) : '—', false],
            ['Average', values.length ? formatRate(average) : '—', false],
          ].map(([name, value, down]) => (
            <div key={String(name)} className="rounded-md bg-surface-hover px-3 py-2">
              <p className="text-body-sm text-text-muted">{name}</p>
              <p className={`text-[15px] font-semibold tabular-nums ${name === 'Change' && value !== '—' ? (down ? 'text-danger' : 'text-success') : ''}`}>{value}</p>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}

function RateChart({ to, series, up, hover, onHover, alert }: {
  to: string
  series: Point[]
  up: boolean
  hover: number | null
  onHover: (index: number | null) => void
  alert: number | null
}) {
  const width = 720
  const height = 260
  const padLeft = 8
  const padRight = 54
  const padTop = 10
  const padBottom = 24
  const values = series.map((point) => point.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = (max - min || max * 0.01) * 0.12
  const low = min - pad
  const high = max + pad
  const xAt = (index: number) => padLeft + ((width - padLeft - padRight) * index) / Math.max(values.length - 1, 1)
  const yAt = (value: number) => padTop + (height - padTop - padBottom) * (1 - (value - low) / (high - low || 1))
  const color = up ? 'var(--dw-accent)' : 'var(--dw-danger)'
  const line = values.map((value, index) => `${index ? 'L' : 'M'}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`).join('')
  const grid = [0, 1, 2, 3].map((step) => {
    const value = low + ((high - low) * step) / 3
    const y = yAt(value)
    return { y, label: formatRate(Number(value.toPrecision(5))) }
  })
  const labels = [0, 0.5, 1].map((fraction) => {
    const index = Math.round((values.length - 1) * fraction)
    const anchor = fraction === 0 ? 'start' : fraction === 1 ? 'end' : 'middle'
    return { x: xAt(index), anchor, text: formatDate(series[index]?.date) } as const
  })
  const alertY = alert != null && alert > low && alert < high ? yAt(alert) : null
  const active = hover == null ? null : series[hover]

  function pointAt(clientX: number, bounds: DOMRect) {
    const px = ((clientX - bounds.left) / bounds.width) * width
    const index = Math.round(((px - padLeft) / (width - padLeft - padRight)) * (values.length - 1))
    return Math.max(0, Math.min(values.length - 1, index))
  }

  return (
    <div className="relative mt-1">
      {active && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[110%] rounded-md bg-text px-2 py-1 text-xs whitespace-nowrap text-canvas"
          style={{ left: `${(xAt(hover ?? 0) / width) * 100}%`, top: `${(yAt(active.value) / height) * 100}%` }}
        >
          {formatDate(active.date, { month: 'short', day: 'numeric', year: 'numeric' })}
          <br />
          <b>{formatRate(active.value)} {to}</b>
        </div>
      )}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full overflow-visible"
        role="img"
        aria-label={`${series[0]?.date ?? ''} to ${series.at(-1)?.date ?? ''} exchange rate`}
        onMouseMove={(event) => onHover(pointAt(event.clientX, event.currentTarget.getBoundingClientRect()))}
        onMouseLeave={() => onHover(null)}
        onTouchStart={(event) => {
          const touch = event.touches[0]
          if (touch) onHover(pointAt(touch.clientX, event.currentTarget.getBoundingClientRect()))
        }}
        onTouchMove={(event) => {
          const touch = event.touches[0]
          if (touch) onHover(pointAt(touch.clientX, event.currentTarget.getBoundingClientRect()))
        }}
        onTouchEnd={() => onHover(null)}
      >
        {grid.map((row) => (
          <g key={row.y}>
            <line x1={padLeft} x2={width - padRight} y1={row.y} y2={row.y} stroke="var(--dw-line)" />
            <text x={width - padRight + 6} y={row.y + 4} fontSize="11" fill="var(--dw-mute)">{row.label}</text>
          </g>
        ))}
        {labels.map((item) => (
          <text key={item.x} x={item.x} y={height - 6} fontSize="11" fill="var(--dw-mute)" textAnchor={item.anchor}>{item.text}</text>
        ))}
        <path d={`${line} L${xAt(values.length - 1)} ${height - padBottom} L${padLeft} ${height - padBottom} Z`} fill={color} opacity="0.12" />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        {alertY != null && alert != null && (
          <>
            <line x1={padLeft} x2={width - padRight} y1={alertY} y2={alertY} stroke="var(--dw-accent)" strokeDasharray="4 4" />
            <text x={padLeft + 4} y={alertY - 5} fontSize="11" fill="var(--dw-accent)">Alert {formatRate(alert)}</text>
          </>
        )}
        {active && hover != null && (
          <>
            <line x1={xAt(hover)} x2={xAt(hover)} y1={padTop} y2={height - padBottom} stroke="var(--dw-mute)" strokeDasharray="3 3" />
            <circle cx={xAt(hover)} cy={yAt(active.value)} r="4.5" fill={color} stroke="var(--dw-panel)" strokeWidth="2" />
          </>
        )}
      </svg>
    </div>
  )
}
