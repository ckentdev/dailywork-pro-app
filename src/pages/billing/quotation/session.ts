export interface QuoteIllustration {
  label: string
  price: number
  profit: number
  margin: number
  markup: number
}

export interface QuoteSnapshot {
  id: string
  savedAt: string
  title: string
  scope: string
  currency: string
  direct: number
  overhead: number
  riskReserve: number
  riskBase: number
  adjustedCost: number
  pricingMethod: 'margin' | 'markup'
  targetMargin: number
  targetMarkup: number
  minimumMargin: number
  grossMargin: number
  effectiveMarkup: number
  targetRaw: number
  minimumPrice: number
  targetPrice: number
  premiumPrice: number
  discount: number
  finalPrice: number
  grossProfit: number
  originalMargin: number
  finalMargin: number
  marginReduction: number
  taxPercent: number
  tax: number
  customerTotal: number
  belowMinimum: boolean
  riskLevel: string
  riskPercent: number
  recommendedRiskLevel: string
  recommendedRiskPercent: number
  riskOverridden: boolean
  riskExplanation: string
  reason: string
  exclusions: string[]
  payments: { label: string; percent: number; amount: number }[]
  maintenanceText: string
  maintenanceAmount: number
  budget: null | {
    budget: number
    full: number
    gap: number
    phaseOne: number
    phaseTwo: number
    managedInitial: number
    managedMonthly: number
  }
  alternatives: string[]
  approach: string
  illustration: QuoteIllustration[]
}

export interface QuoteSettings {
  pricing_method: 'margin' | 'markup'
  method_chosen: boolean
  overhead_percent: string
  overhead_method: string
  risk_level: string
  max_risk_percent: string
  minimum_margin: string
  target_margin: string
  premium_margin: string
  tax_percent: string
  round_to: string
  currency: string
}

export const DEFAULT_QUOTE_SETTINGS: QuoteSettings = {
  pricing_method: 'margin',
  method_chosen: false,
  overhead_percent: '10',
  overhead_method: 'rate',
  risk_level: '',
  max_risk_percent: '20',
  minimum_margin: '',
  target_margin: '',
  premium_margin: '',
  tax_percent: '',
  round_to: '1000',
  currency: 'PHP',
}

function key(userId: number, name: string) {
  return `dailywork.quotation.${name}.${userId}`
}

function read<T>(storageKey: string): T | null {
  try {
    const raw = localStorage.getItem(storageKey)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function loadQuoteSettings(userId: number | undefined): QuoteSettings {
  if (!userId) return DEFAULT_QUOTE_SETTINGS
  return { ...DEFAULT_QUOTE_SETTINGS, ...read<Partial<QuoteSettings>>(key(userId, 'settings')) }
}

export function saveQuoteSettings(userId: number, settings: QuoteSettings) {
  localStorage.setItem(key(userId, 'settings'), JSON.stringify(settings))
}

export function loadLatestQuote(userId: number | undefined): QuoteSnapshot | null {
  if (!userId) return null
  return read<QuoteSnapshot>(key(userId, 'latest'))
}

export function rememberLatest(userId: number | undefined, snapshot: QuoteSnapshot) {
  if (!userId) return
  localStorage.setItem(key(userId, 'latest'), JSON.stringify(snapshot))
}

export function loadSavedQuotes(userId: number | undefined): QuoteSnapshot[] {
  if (!userId) return []
  return read<QuoteSnapshot[]>(key(userId, 'saved')) ?? []
}

export function saveCalculation(userId: number | undefined, snapshot: QuoteSnapshot) {
  if (!userId) return
  rememberLatest(userId, snapshot)
  const next = [snapshot, ...loadSavedQuotes(userId).filter((row) => row.id !== snapshot.id)].slice(0, 30)
  localStorage.setItem(key(userId, 'saved'), JSON.stringify(next))
}

export function deleteSavedQuote(userId: number, id: string) {
  const next = loadSavedQuotes(userId).filter((row) => row.id !== id)
  localStorage.setItem(key(userId, 'saved'), JSON.stringify(next))
}
