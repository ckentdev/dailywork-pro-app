export type SortDirection = 'asc' | 'desc'

type SortKey = { kind: 'empty' } | { kind: 'number'; value: number } | { kind: 'text'; value: string }

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const DAY = 86_400_000
const UNIT_MS: Record<string, number> = { second: 1000, minute: 60_000, hour: 3_600_000, day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY }
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function startOfToday(): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return today.getTime()
}

/** Labels produced by dueLabel/timeAgo: "Today", "3d overdue", "in 2 days", "5 minutes ago", "Wed". */
function relativeTime(text: string): number | null {
  const lower = text.toLowerCase()
  const today = startOfToday()
  if (lower === 'today' || lower === 'just now' || lower === 'now') return lower === 'today' ? today : Date.now()
  if (lower === 'tomorrow') return today + DAY
  if (lower === 'yesterday') return today - DAY
  const overdue = /^(\d+)d overdue$/.exec(lower)
  if (overdue) return today - Number(overdue[1]) * DAY
  const ahead = /^in (\d+) (second|minute|hour|day|week|month|year)s?$/.exec(lower)
  if (ahead) return Date.now() + Number(ahead[1]) * UNIT_MS[ahead[2]]
  const ago = /^(\d+) (second|minute|hour|day|week|month|year)s? ago$/.exec(lower)
  if (ago) return Date.now() - Number(ago[1]) * UNIT_MS[ago[2]]
  const last = /^last (minute|hour|day|week|month|year)$/.exec(lower)
  if (last) return Date.now() - UNIT_MS[last[1]]
  const next = /^next (minute|hour|day|week|month|year)$/.exec(lower)
  if (next) return Date.now() + UNIT_MS[next[1]]
  const weekday = WEEKDAYS.findIndex((day) => lower.replace(/\.$/, '') === day.slice(0, 3) || lower === day)
  if (weekday >= 0) return today + (((weekday - new Date().getDay() + 7) % 7) || 7) * DAY
  return null
}

function absoluteTime(text: string): number | null {
  const monthName = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i
  if (!monthName.test(text) && !/^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/.test(text) && !/^\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(text)) return null
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00` : text
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  if (!/\d{4}/.test(text)) parsed.setFullYear(new Date().getFullYear())
  return parsed.getTime()
}

/** "1h 30m", "45m", "2h" → minutes. */
function duration(text: string): number | null {
  const match = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m)?$/i.exec(text)
  if (!match || (!match[1] && !match[2])) return null
  return Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0)
}

/** "₱1,234.50", "PHP 1,234.50", "-12", "45%", "3.5 GB" → number. */
function amount(text: string): number | null {
  const match = /^([-+]?)\s?(?:[^\w\s.,+-]{1,3}\s?|[A-Z]{3}\s)?([-+]?)(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s?(%|[a-zA-Z]{1,3})?$/.exec(text)
  if (!match || (!match[3] && !match[4])) return null
  const multiplier = { kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12 }[match[5]?.toLowerCase() ?? ''] ?? 1
  const sign = match[1] === '-' || match[2] === '-' ? '-' : ''
  const value = Number(`${sign}${(match[3] ?? '0').replace(/,/g, '')}${match[4] ?? ''}`) * multiplier
  return Number.isFinite(value) ? value : null
}

export function sortKey(raw: string): SortKey {
  const text = raw.replace(/\s+/g, ' ').trim()
  if (!text || /^[—–-]+$/.test(text)) return { kind: 'empty' }
  for (const parse of [duration, absoluteTime, relativeTime, amount]) {
    const value = parse(text)
    if (value !== null) return { kind: 'number', value }
  }
  return { kind: 'text', value: text }
}

/** Empty values always go last; numbers and dates compare by value, everything else naturally ("Task 2" before "Task 10"). */
export function compareKeys(a: SortKey, b: SortKey, direction: SortDirection): number {
  if (a.kind === 'empty' || b.kind === 'empty') return a.kind === b.kind ? 0 : a.kind === 'empty' ? 1 : -1
  const order =
    a.kind === 'number' && b.kind === 'number'
      ? a.value - b.value
      : a.kind === 'number'
        ? -1
        : b.kind === 'number'
          ? 1
          : collator.compare(a.value, b.value)
  return direction === 'asc' ? order : -order
}

function cellText(cell: HTMLTableCellElement): string {
  const explicit = cell.dataset.sortValue ?? cell.querySelector<HTMLElement>('[data-sort-value]')?.dataset.sortValue
  if (explicit !== undefined) return explicit
  const field = cell.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea')
  if (field) return field instanceof HTMLSelectElement ? (field.selectedOptions[0]?.text ?? '') : field.value
  return cell.innerText || cell.textContent || ''
}

function cellAt(row: HTMLTableRowElement, column: number): HTMLTableCellElement | null {
  let position = 0
  for (const cell of Array.from(row.cells)) {
    if (column < position + cell.colSpan) return cell
    position += cell.colSpan
  }
  return null
}

/** Visual column of a header cell, counting colspans before it. */
export function columnOf(header: HTMLTableCellElement): number {
  let position = 0
  let cell = header.previousElementSibling as HTMLTableCellElement | null
  while (cell) {
    position += cell.colSpan
    cell = cell.previousElementSibling as HTMLTableCellElement | null
  }
  return position
}

/** Detail and child rows (marked data-sort-child, or a single wide cell) stay under the row above them. */
function isAttached(row: HTMLTableRowElement): boolean {
  return row.hasAttribute('data-sort-child') || (row.cells.length === 1 && row.cells[0].colSpan > 1)
}

/** Reorders the rows of a table body in place. Returns true when the order changed. */
export function sortTableBody(body: HTMLTableSectionElement, column: number, direction: SortDirection): boolean {
  const rows = Array.from(body.rows)
  const groups: { rows: HTMLTableRowElement[]; index: number; key: SortKey }[] = []
  for (const row of rows) {
    const group = groups[groups.length - 1]
    if (group && isAttached(row)) group.rows.push(row)
    else {
      const cell = cellAt(row, column)
      groups.push({ rows: [row], index: groups.length, key: cell ? sortKey(cellText(cell)) : { kind: 'empty' } })
    }
  }
  if (groups.length < 2) return false

  const ordered = [...groups].sort((a, b) => compareKeys(a.key, b.key, direction) || a.index - b.index).flatMap((group) => group.rows)
  if (ordered.every((row, index) => row === rows[index])) return false
  body.append(...ordered)
  return true
}
