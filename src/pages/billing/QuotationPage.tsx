import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { cn, formatMoney } from '@/lib/utils'
import { CURRENCIES } from '@/pages/billing/invoice-document'
import { QuotationFrame } from '@/pages/billing/quotation/QuotationFrame'
import { loadQuoteSettings, rememberLatest, saveCalculation, type QuoteSnapshot } from '@/pages/billing/quotation/session'
import { WikiHint } from '@/pages/billing/quotation/WikiHint'

const TYPES = [
  ['project', 'Project'],
  ['product', 'Product'],
  ['service', 'Service'],
  ['business', 'Business'],
  ['consulting', 'Consulting'],
  ['subscription', 'Subscription'],
  ['maintenance', 'Maintenance'],
  ['support', 'Support'],
  ['mixed', 'Mixed'],
] as const

interface QuoteOption {
  key: string
  name: string
  initial: number
  monthly: number
  months: number
  annual?: number
  year1?: number
  year2?: number
  margin_percent?: number
  scope_share?: number
  support: string
  scope: string
  summary: string
  phases: number[]
}

interface CalcStep {
  label: string
  detail: string
  amount: number
}

interface PriceRow {
  method: 'markup' | 'margin'
  rate: number
  label: string
  price: number
  profit: number
  margin: number
  markup: number
}

interface Advice {
  currency: string
  round_to: number
  hours: number
  hours_estimated: boolean
  recurring: boolean
  range: { low: number; high: number }
  estimated_cost: number
  minimum: number
  cost_based: number
  target: number
  premium: number
  suggested: number
  reason: string
  steps: CalcStep[]
  calculation: {
    adjusted_cost: number
    direct: number
    overhead: number
    pricing_method: 'markup' | 'margin'
    target_markup: number
    target_margin: number
    minimum_margin: number
    premium_margin: number
    gross_profit: number
    gross_margin: number
    effective_markup: number
    tax_percent: number
    tax: number
    customer_total: number
    target_raw: number
    value_percent: number
    overhead_percent: number
    risk_percent: number
  }
  illustration: PriceRow[]
  factors: string[]
  structure: { name: string; why: string }
  options: QuoteOption[]
  maintenance: { low: number; high: number; suggested: number; cadence: string; basis: string }
  payments: { label: string; percent: number; amount: number }[]
  discount: {
    recommended: boolean
    amount: number
    percent: number
    max_percent: number
    needs_approval: boolean
    standard: number
    final: number
    original_margin: number
    final_margin: number
    margin_reduction: number
    below_minimum: boolean
    alternatives: string[]
    reason: string
  }
  commitments: { name: string; standard: number; price: number; condition: string }[]
  negotiation: { exchanges: string[] }
  budget: null | {
    budget: number
    full: number
    gap: number
    phase_one: number
    phase_two: number
    managed_initial: number
    managed_monthly: number
    stance?: string
    label?: string
    defer?: string[]
  }
  risk: {
    level: string
    percent: number
    recommended_level: string
    recommended_percent: number
    overridden: boolean
    override: string | null
    factors: string[]
    contingency_percent: number
    base: number
    reserve: number
    used: number
    remaining: number
    overrun: number
    review_required: boolean
    capped: boolean
    refundable: boolean
    explanation: string
    pricing_model: string
    application: string
    score: { overall: number | null; categories: { key: string; label: string; score: number }[] }
    items: { name: string; cost: number; reserve: number }[]
    phases: { name: string; cost: number; reserve: number }[]
  }
  contingency: { percent: number; effort: number; commercial: number }
  profit: {
    estimated_cost: number
    labor: number
    labor_estimated: boolean
    other_costs: number
    revenue: number
    profit: number
    margin_percent: number
    hourly: number
    first_year: number
  }
  simulator: { name: string; initial: number; monthly: number; impact: string }[]
  exclusions: string[]
  approach: string
  components?: {
    labor: number
    materials: number
    software: number
    infrastructure: number
    outsourcing: number
    transport: number
    admin: number
    direct: number
    overhead: number
    risk_reserve: number
    adjusted_cost: number
    profit: number
    selling_price: number
    final_selling_price: number
    tax: number
    customer_total: number
    change_requests: number
    presales: number
    support: number
  }
  boundaries?: string[]
  change_requests?: { description: string; amount: number }[]
}

interface OptionEdit {
  initial: string
  monthly: string
  months: string
  phases: string[]
}

function roundTo(amount: number, step: number) {
  if (amount <= 0 || step <= 0) return 0
  return Math.round(amount / step) * step
}

function amount(value: string) {
  const parsed = Number(value.replace(/,/g, ''))
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

function optionalNumber(value: string) {
  if (value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function ratioFromInput(value: string) {
  const parsed = optionalNumber(value)
  if (parsed === undefined) return undefined
  return parsed > 1 ? parsed / 100 : parsed
}

function percentText(ratio: number) {
  const value = Math.round(ratio * 10000) / 100
  return `${value}%`
}

function snapshotOf(input: {
  id: string
  title: string
  scope: string
  advice: Advice
  targetPrice: number
  minimumPrice: number
  premiumPrice: number
  discount: number
  finalPrice: number
  grossProfit: number
  originalMargin: number
  finalMargin: number
  marginReduction: number
  tax: number
  customerTotal: number
  belowMinimum: boolean
  maintenanceAmount: number
}): QuoteSnapshot {
  const { advice } = input
  return {
    id: input.id,
    savedAt: new Date().toISOString(),
    title: input.title,
    scope: input.scope,
    currency: advice.currency,
    direct: advice.calculation.direct,
    overhead: advice.calculation.overhead,
    riskReserve: advice.risk.reserve,
    riskBase: advice.risk.base,
    adjustedCost: advice.calculation.adjusted_cost,
    pricingMethod: advice.calculation.pricing_method,
    targetMargin: advice.calculation.target_margin,
    targetMarkup: advice.calculation.target_markup,
    minimumMargin: advice.calculation.minimum_margin,
    grossMargin: advice.calculation.gross_margin,
    effectiveMarkup: advice.calculation.effective_markup,
    targetRaw: advice.calculation.target_raw,
    minimumPrice: input.minimumPrice,
    targetPrice: input.targetPrice,
    premiumPrice: input.premiumPrice,
    discount: input.discount,
    finalPrice: input.finalPrice,
    grossProfit: input.grossProfit,
    originalMargin: input.originalMargin,
    finalMargin: input.finalMargin,
    marginReduction: input.marginReduction,
    taxPercent: advice.calculation.tax_percent,
    tax: input.tax,
    customerTotal: input.customerTotal,
    belowMinimum: input.belowMinimum,
    riskLevel: advice.risk.level,
    riskPercent: advice.risk.percent,
    recommendedRiskLevel: advice.risk.recommended_level,
    recommendedRiskPercent: advice.risk.recommended_percent,
    riskOverridden: advice.risk.overridden,
    riskExplanation: advice.risk.explanation,
    reason: advice.reason,
    exclusions: advice.exclusions,
    payments: advice.payments,
    maintenanceText: advice.maintenance.basis,
    maintenanceAmount: input.maintenanceAmount,
    budget: advice.budget ? {
      budget: advice.budget.budget,
      full: advice.budget.full,
      gap: advice.budget.gap,
      phaseOne: advice.budget.phase_one,
      phaseTwo: advice.budget.phase_two,
      managedInitial: advice.budget.managed_initial,
      managedMonthly: advice.budget.managed_monthly,
    } : null,
    alternatives: advice.discount.alternatives,
    approach: advice.approach,
    illustration: advice.illustration.map((row) => ({
      label: row.label,
      price: row.price,
      profit: row.profit,
      margin: row.margin,
      markup: row.markup,
    })),
  }
}

function markupHint(value: string) {
  const ratio = ratioFromInput(value)
  if (ratio === undefined) return 'Leave blank to convert the offering’s default gross margin into markup.'
  const margin = ratio / (1 + ratio)
  return `Resulting gross margin ${percentText(margin)}. A ${percentText(ratio)} markup is not a ${percentText(ratio)} margin.`
}

function marginHint(value: string) {
  const ratio = ratioFromInput(value)
  if (ratio === undefined || ratio >= 1) return 'Leave blank to use the offering’s default gross margin.'
  const markup = ratio / (1 - ratio)
  return `Required markup ${percentText(markup)}. A ${percentText(ratio)} margin is not a ${percentText(ratio)} markup.`
}

function esc(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function scheduleAmounts(total: number, percents: number[], step: number) {
  const amounts = percents.map((percent) => roundTo((total * percent) / 100, step))
  const percentSum = percents.reduce((sum, percent) => sum + percent, 0)
  const amountSum = amounts.reduce((sum, value) => sum + value, 0)
  if (percents.length > 0 && percentSum === 100 && amountSum !== total) {
    amounts[amounts.length - 1] = Math.max(0, (amounts[amounts.length - 1] ?? 0) + (total - amountSum))
  }
  return amounts
}

function localStrategies(budget: number, target: number, minimum: number, monthly: number, step: number, currency: string) {
  if (budget <= 0 || budget >= target) return []
  const offered = roundTo(Math.min(budget, target), step)
  const phase = roundTo(Math.min(budget, target * 0.55), step)
  const support = monthly > 0 ? roundTo(monthly * 1.5, step) : roundTo(target * 0.04, step)
  return [
    { name: 'Reduce the scope', initial: offered, monthly: 0, impact: `First-year value becomes ${formatMoney(offered, currency)}. Later work is quoted again.` },
    { name: 'Lower start, monthly support', initial: offered, monthly: support, impact: 'The client pays less now. Support revenue continues after launch.' },
    { name: 'Phase the work', initial: phase, monthly, impact: 'Phase 1 fits the budget. The remainder stays available as a later phase.' },
    { name: 'Hold the price', initial: target, monthly, impact: `Keep ${formatMoney(target, currency)}. Offer a reduction only with a 12-month support agreement, and do not go under ${formatMoney(minimum, currency)}.` },
  ]
}

export function QuotationPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const quotationId = params.get('quotation')
  const { can, session } = useAuth()
  const userId = session?.user.id
  const [defaults] = useState(() => loadQuoteSettings(userId))
  const [runId, setRunId] = useState('')
  const [title, setTitle] = useState('')
  const [type, setType] = useState('project')
  const [clientType, setClientType] = useState('')
  const [industry, setIndustry] = useState('')
  const [market, setMarket] = useState('')
  const [clientStatus, setClientStatus] = useState('new')
  const [relationship, setRelationship] = useState('one_time')
  const [scope, setScope] = useState('')
  const [modules, setModules] = useState('1')
  const [complexity, setComplexity] = useState('moderate')
  const [deliverables, setDeliverables] = useState('')
  const [weeks, setWeeks] = useState('')
  const [support, setSupport] = useState('standard')
  const [maintenanceMode, setMaintenanceMode] = useState('optional')
  const [customization, setCustomization] = useState('moderate')
  const [integrations, setIntegrations] = useState('0')
  const [training, setTraining] = useState(false)
  const [deployment, setDeployment] = useState(false)
  const [labor, setLabor] = useState('')
  const [materials, setMaterials] = useState('')
  const [materialQty, setMaterialQty] = useState('')
  const [materialUnit, setMaterialUnit] = useState('')
  const [software, setSoftware] = useState('')
  const [softwareAllocation, setSoftwareAllocation] = useState('')
  const [hosting, setHosting] = useState('')
  const [transport, setTransport] = useState('')
  const [outsourcing, setOutsourcing] = useState('')
  const [admin, setAdmin] = useState('')
  const [other, setOther] = useState('')
  const [costLines, setCostLines] = useState<Array<{ category: string; description: string; quantity: string; unitCost: string; allocation: string; recurring: boolean; shared: boolean; overhead: boolean }>>([])
  const [changeRequests, setChangeRequests] = useState<Array<{ description: string; amount: string }>>([])
  const [warrantyHours, setWarrantyHours] = useState('')
  const [warrantyTreatment, setWarrantyTreatment] = useState('labor')
  const [presales, setPresales] = useState('')
  const [hours, setHours] = useState('')
  const [roles, setRoles] = useState([{ name: 'Developer', hours: '', rate: '' }])
  const [scopeItems, setScopeItems] = useState([{ name: '', cost: '', risk: '' }])
  const [overhead, setOverhead] = useState(defaults.overhead_percent)
  const [overheadMethod, setOverheadMethod] = useState(defaults.overhead_method)
  const [overheadAmount, setOverheadAmount] = useState('')
  const [roundStep, setRoundStep] = useState(defaults.round_to)
  const [urgency, setUrgency] = useState('normal')
  const [riskLevel, setRiskLevel] = useState(defaults.risk_level)
  const [riskPercentInput, setRiskPercentInput] = useState('')
  const [maxRisk, setMaxRisk] = useState(defaults.max_risk_percent)
  const [pricingModel, setPricingModel] = useState('fixed')
  const [riskApplication, setRiskApplication] = useState('global')
  const [passThrough, setPassThrough] = useState('')
  const [contingencyIncluded, setContingencyIncluded] = useState(false)
  const [riskUsed, setRiskUsed] = useState('')
  const [scopeRisk, setScopeRisk] = useState('')
  const [technicalRisk, setTechnicalRisk] = useState('')
  const [scheduleRisk, setScheduleRisk] = useState('')
  const [clientRisk, setClientRisk] = useState('')
  const [operationalRisk, setOperationalRisk] = useState('')
  const [riskPhases, setRiskPhases] = useState<Array<{ name: string; cost: string; risk: string }>>([])
  const [method, setMethod] = useState<'margin' | 'markup'>(defaults.pricing_method)
  const [methodTouched, setMethodTouched] = useState(defaults.method_chosen)
  const [minMargin, setMinMargin] = useState(defaults.minimum_margin)
  const [targetMargin, setTargetMargin] = useState(defaults.target_margin)
  const [premiumMargin, setPremiumMargin] = useState(defaults.premium_margin)
  const [targetMarkup, setTargetMarkup] = useState('')
  const [premiumMarkup, setPremiumMarkup] = useState('')
  const [taxPercent, setTaxPercent] = useState(defaults.tax_percent)
  const [valuePercent, setValuePercent] = useState('')
  const [infrastructure, setInfrastructure] = useState('')
  const [infrastructureAllocation, setInfrastructureAllocation] = useState('')
  const [monitoring, setMonitoring] = useState('')
  const [supportRate, setSupportRate] = useState('')
  const [people, setPeople] = useState('1')
  const [supportHours, setSupportHours] = useState('')
  const [hourlyRate, setHourlyRate] = useState('')
  const [currency, setCurrency] = useState(defaults.currency)
  const [budget, setBudget] = useState('')
  const [unclear, setUnclear] = useState(false)
  const [deadline, setDeadline] = useState(false)
  const [sensitive, setSensitive] = useState(false)
  const [changes, setChanges] = useState(false)
  const [departments, setDepartments] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [advice, setAdvice] = useState<Advice | null>(null)
  const [target, setTarget] = useState('')
  const [minimum, setMinimum] = useState('')
  const [premium, setPremium] = useState('')
  const [discount, setDiscount] = useState('')
  const [maintenance, setMaintenance] = useState('')
  const [options, setOptions] = useState<OptionEdit[]>([])
  const [payments, setPayments] = useState<string[]>([])
  const [scaledFrom, setScaledFrom] = useState(0)
  const [clientOffer, setClientOffer] = useState('')
  const [confirmFloor, setConfirmFloor] = useState(false)
  const [approveDiscount, setApproveDiscount] = useState(false)
  const [wizardStep, setWizardStep] = useState(0)
  const wizardRef = useRef<HTMLDivElement>(null)

  const money = advice?.currency ?? currency
  const step = advice?.round_to ?? 1
  const targetValue = amount(target)
  const minimumValue = amount(minimum)
  const premiumValue = amount(premium)
  const discountValue = Math.min(amount(discount), targetValue)
  const maintenanceValue = amount(maintenance)
  const finalPrice = Math.max(0, targetValue - discountValue)
  const paymentPercents = payments.map((value) => amount(value))
  const paymentAmounts = advice ? scheduleAmounts(targetValue, paymentPercents, step) : []
  const percentSum = paymentPercents.reduce((sum, value) => sum + value, 0)
  const scheduleValid = !advice || Math.abs(percentSum - 100) < 0.01
  const belowFloor = Boolean(advice && targetValue > 0 && targetValue < minimumValue)
  const discountRatio = targetValue > 0 ? discountValue / targetValue : 0
  const discountNeedsApproval = discountRatio > 0.1
  const adjustedCost = advice?.calculation.adjusted_cost ?? 0
  const userMargin = finalPrice > 0 ? 1 - adjustedCost / finalPrice : 0
  const userMarkup = adjustedCost > 0 ? (finalPrice - adjustedCost) / adjustedCost : 0
  const originalMargin = targetValue > 0 ? (targetValue - adjustedCost) / targetValue : 0
  const marginReduction = (originalMargin - userMargin) * 100
  const priceMargin = targetValue > 0 ? (targetValue - adjustedCost) / targetValue : 0
  const shortfallPoints = advice ? (advice.calculation.minimum_margin - priceMargin) * 100 : 0
  const taxRate = advice?.calculation.tax_percent ?? 0
  const taxAmount = finalPrice * taxRate
  const customerTotal = finalPrice + taxAmount
  const marginWarning = Boolean(advice && discountValue > 0 && userMargin + 0.0001 < advice.calculation.minimum_margin)
  const canCreate = scheduleValid && (!belowFloor || confirmFloor) && (!discountNeedsApproval || approveDiscount)

  function applyAdvice(next: Advice) {
    setAdvice(next)
    setTarget(String(next.target))
    setMinimum(String(next.minimum))
    setPremium(String(next.premium))
    setDiscount(String(next.discount.amount))
    setMaintenance(String(next.maintenance.suggested))
    setOptions(next.options.map((option) => ({
      initial: String(option.initial),
      monthly: String(option.monthly),
      months: String(option.months),
      phases: option.phases.map(String),
    })))
    setPayments(next.payments.map((row) => String(row.percent)))
    setScaledFrom(next.target)
    setClientOffer(next.budget ? String(next.budget.budget) : budget)
    setConfirmFloor(false)
    setApproveDiscount(false)
    const id = crypto.randomUUID()
    setRunId(id)
    const final = Math.max(0, next.target - next.discount.amount)
    const original = next.target > 0 ? (next.target - next.calculation.adjusted_cost) / next.target : 0
    const discounted = final > 0 ? 1 - next.calculation.adjusted_cost / final : 0
    rememberLatest(userId, snapshotOf({
      id,
      title: title.trim(),
      scope: scope.trim(),
      advice: next,
      targetPrice: next.target,
      minimumPrice: next.minimum,
      premiumPrice: next.premium,
      discount: next.discount.amount,
      finalPrice: final,
      grossProfit: final - next.calculation.adjusted_cost,
      originalMargin: original,
      finalMargin: discounted,
      marginReduction: (original - discounted) * 100,
      tax: next.calculation.tax,
      customerTotal: next.calculation.customer_total,
      belowMinimum: next.discount.below_minimum || next.target < next.minimum,
      maintenanceAmount: next.maintenance.suggested,
    }))
  }

  function scaleToTarget(event: { currentTarget: { value: string } }) {
    if (!advice || advice.target <= 0) return
    const next = amount(event.currentTarget.value)
    setTarget(event.currentTarget.value)
    if (next === scaledFrom) return
    const ratio = next / advice.target
    setOptions(advice.options.map((option) => ({
      initial: String(roundTo(option.initial * ratio, advice.round_to)),
      monthly: String(roundTo(option.monthly * ratio, advice.round_to)),
      months: String(option.months),
      phases: option.phases.map((phase) => String(roundTo(phase * ratio, advice.round_to))),
    })))
    setMaintenance(String(roundTo(advice.maintenance.suggested * ratio, advice.round_to)))
    setScaledFrom(next)
  }

  async function recommend() {
    setBusy(true)
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        type,
        scope: scope.trim(),
        currency,
        client_status: clientStatus,
        relationship,
        modules: Number(modules) || 1,
        complexity,
        support,
        maintenance: maintenanceMode,
        customization,
        integrations: Number(integrations) || 0,
        people: Number(people) || 1,
        training,
        deployment,
        urgency,
        overhead_percent: Number(overhead) || 0,
        overhead_method: overheadMethod,
        round_to: Number(roundStep) || 1000,
        pricing_method: method,
        unclear_requirements: unclear,
        tight_deadline: deadline,
        sensitive_data: sensitive,
        frequent_changes: changes,
        multiple_departments: departments,
      }
      const extras: Array<[string, string | undefined]> = [
        ['client_type', clientType.trim() || undefined],
        ['industry', industry.trim() || undefined],
        ['market', market.trim() || undefined],
        ['deliverables', deliverables.trim() || undefined],
        ['duration_weeks', optionalNumber(weeks)?.toString()],
        ['labor', optionalNumber(labor)?.toString()],
        ['materials', optionalNumber(materials)?.toString()],
        ['materials_quantity', optionalNumber(materialQty)?.toString()],
        ['materials_unit_cost', optionalNumber(materialUnit)?.toString()],
        ['software', optionalNumber(software)?.toString()],
        ['software_allocation', optionalNumber(softwareAllocation)?.toString()],
        ['hosting', optionalNumber(hosting)?.toString()],
        ['infrastructure_allocation', optionalNumber(infrastructureAllocation)?.toString()],
        ['transport', optionalNumber(transport)?.toString()],
        ['outsourcing', optionalNumber(outsourcing)?.toString()],
        ['admin', optionalNumber(admin)?.toString()],
        ['other', optionalNumber(other)?.toString()],
        ['overhead_amount', optionalNumber(overheadAmount)?.toString()],
        ['warranty_hours', optionalNumber(warrantyHours)?.toString()],
        ['presales', optionalNumber(presales)?.toString()],
        ['pass_through', optionalNumber(passThrough)?.toString()],
        ['risk_percent', optionalNumber(riskPercentInput)?.toString()],
        ['risk_used', optionalNumber(riskUsed)?.toString()],
        ['scope_risk', optionalNumber(scopeRisk)?.toString()],
        ['technical_risk', optionalNumber(technicalRisk)?.toString()],
        ['schedule_risk', optionalNumber(scheduleRisk)?.toString()],
        ['client_risk', optionalNumber(clientRisk)?.toString()],
        ['operational_risk', optionalNumber(operationalRisk)?.toString()],
        ['hours', optionalNumber(hours)?.toString()],
        ['support_hours', optionalNumber(supportHours)?.toString()],
        ['hourly_rate', optionalNumber(hourlyRate)?.toString()],
        ['budget', optionalNumber(budget)?.toString()],
        ['infrastructure', optionalNumber(infrastructure)?.toString()],
        ['monitoring', optionalNumber(monitoring)?.toString()],
        ['support_rate', optionalNumber(supportRate)?.toString()],
        ['minimum_margin', optionalNumber(minMargin)?.toString()],
        ['target_margin', optionalNumber(targetMargin)?.toString()],
        ['premium_margin', optionalNumber(premiumMargin)?.toString()],
        ['target_markup', optionalNumber(targetMarkup)?.toString()],
        ['premium_markup', optionalNumber(premiumMarkup)?.toString()],
        ['tax_percent', optionalNumber(taxPercent)?.toString()],
        ['value_percent', optionalNumber(valuePercent)?.toString()],
      ]
      for (const [key, value] of extras) {
        if (value !== undefined && value !== '') payload[key] = Number.isNaN(Number(value)) ? value : Number(value)
      }
      if (typeof payload.client_type === 'number') payload.client_type = clientType.trim()
      if (typeof payload.industry === 'number') payload.industry = industry.trim()
      if (typeof payload.market === 'number') payload.market = market.trim()
      if (typeof payload.deliverables === 'number') payload.deliverables = deliverables.trim()
      if (riskLevel) payload.risk_level = riskLevel
      payload.pricing_model = pricingModel
      payload.risk_application = riskApplication
      payload.max_risk_percent = Number(maxRisk) || 20
      payload.contingency_included = contingencyIncluded
      if (warrantyHours.trim() !== '') payload.warranty_treatment = warrantyTreatment
      const roleRows = roles
        .filter((role) => Number(role.hours) > 0)
        .map((role) => ({ name: role.name.trim() || 'Role', hours: Number(role.hours), hourly_cost: Number(role.rate) || 0 }))
      if (roleRows.length > 0) {
        payload.roles = roleRows
        delete payload.hours
        delete payload.hourly_rate
        delete payload.labor
      }
      const itemRows = scopeItems
        .filter((item) => item.name.trim() && Number(item.cost) > 0)
        .map((item) => ({
          name: item.name.trim(),
          cost: Number(item.cost),
          ...(item.risk.trim() !== '' ? { risk_percent: Number(item.risk) } : {}),
        }))
      if (itemRows.length > 0) payload.scope_items = itemRows
      const classified = costLines
        .filter((line) => Number(line.unitCost) > 0)
        .map((line) => ({
          category: line.category,
          description: line.description.trim(),
          quantity: Number(line.quantity) || 1,
          unit_cost: Number(line.unitCost) || 0,
          allocation_percent: line.allocation.trim() === '' ? undefined : Number(line.allocation),
          recurring: line.recurring,
          shared: line.shared,
          included_in_overhead: line.overhead,
        }))
      if (classified.length > 0) payload.costs = classified
      const changeRows = changeRequests
        .filter((row) => Number(row.amount) > 0)
        .map((row) => ({ description: row.description.trim() || 'Change request', amount: Number(row.amount) }))
      if (changeRows.length > 0) payload.change_requests = changeRows
      const phaseRows = riskPhases
        .filter((phase) => Number(phase.cost) > 0 && phase.risk.trim() !== '')
        .map((phase) => ({ name: phase.name.trim() || 'Phase', cost: Number(phase.cost), risk_percent: Number(phase.risk) }))
      if (phaseRows.length > 0) payload.risk_phases = phaseRows

      const response = await api.post<{ data: Advice }>('/pricing/recommend', payload)
      applyAdvice(response.data)
      setWizardStep(4)
      wizardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function proposalHtml() {
    if (!advice) return ''
    const rows = advice.options.map((option, index) => {
      const edit = options[index]
      const initial = amount(edit?.initial ?? '0')
      const monthly = amount(edit?.monthly ?? '0')
      const phases = (edit?.phases ?? []).map(amount).filter((value) => value > 0)
      const phaseLine = phases.length > 1 ? `<p>${phases.map((value, phase) => `Phase ${phase + 1}: ${esc(formatMoney(value, money))}`).join('<br>')}</p>` : ''
      const monthlyLine = monthly > 0 ? `<p>${esc(formatMoney(monthly, money))} per month${edit?.months && amount(edit.months) > 0 ? ` for ${esc(edit.months)} months` : ''}</p>` : ''
      return `<h3>Option ${esc(option.key)} — ${esc(option.name)}</h3><p><strong>${esc(formatMoney(initial, money))}</strong></p>${monthlyLine}${phaseLine}<p>${esc(option.summary)}</p>`
    }).join('')
    const pay = (advice.payments.map((row, index) => `<tr><td>${esc(row.label)}</td><td>${esc(String(paymentPercents[index] ?? row.percent))}%</td><td>${esc(formatMoney(paymentAmounts[index] ?? 0, money))}</td></tr>`)).join('')
    const discountReason = advice.discount.recommended
      ? advice.discount.reason
      : 'The lower price applies only in exchange for payment on signing or a 12-month support agreement.'
    const discountBlock = discountValue > 0
      ? `<h2>Commercial terms</h2><p>Standard price ${esc(formatMoney(targetValue, money))}. The price is ${esc(formatMoney(finalPrice, money))} when this condition is met: ${esc(discountReason)}</p>`
      : ''
    const care = advice.recurring
      ? `<p>The fee is ${esc(formatMoney(maintenanceValue, money))} and is already the recurring price.</p>`
      : `<p>Maintenance is ${esc(advice.maintenance.cadence)} at ${esc(formatMoney(maintenanceValue, money))} per month. The estimated range is ${esc(formatMoney(advice.maintenance.low, money))} to ${esc(formatMoney(advice.maintenance.high, money))}.</p>`
    return [
      `<h1>${esc(title.trim())}</h1>`,
      `<p>${esc(scope.trim())}</p>`,
      `<h2>Recommended approach</h2>`,
      `<p><strong>${esc(advice.structure.name)}.</strong> ${esc(advice.approach)}</p>`,
      `<h2>Pricing options</h2>`,
      rows,
      `<h2>Payment schedule</h2>`,
      `<table><thead><tr><th>Milestone</th><th>Share</th><th>Amount</th></tr></thead><tbody>${pay}</tbody></table>`,
      `<h2>Maintenance</h2>`,
      care,
      discountBlock,
      `<h2>Not included</h2>`,
      `<ul>${advice.exclusions.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`,
    ].join('')
  }

  async function createProposal() {
    if (!advice || !canCreate) return
    setSaving(true)
    try {
      const chosen = options[0]
      const response = await api.post<{ data: { id: number } }>('/proposals', {
        title: title.trim(),
        currency: money,
        body: proposalHtml(),
        notes: [
          belowFloor
            ? `Price ${formatMoney(targetValue, money)} is below the minimum gross margin of ${percentText(advice.calculation.minimum_margin)}. The user confirmed the override.`
            : '',
          advice.risk.overridden ? advice.risk.override : '',
        ].filter(Boolean).join(' ') || undefined,
        items: [{
          description: advice.options[0] ? `${advice.options[0].name}` : title.trim(),
          quantity: 1,
          unit_price: amount(chosen?.initial ?? target),
        }],
      })
      navigate(`/billing/proposals/${response.data.id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  function currentSnapshot() {
    if (!advice || !runId) return null
    return snapshotOf({
      id: runId,
      title: title.trim(),
      scope: scope.trim(),
      advice,
      targetPrice: targetValue,
      minimumPrice: minimumValue,
      premiumPrice: premiumValue,
      discount: discountValue,
      finalPrice,
      grossProfit: finalPrice - adjustedCost,
      originalMargin,
      finalMargin: userMargin,
      marginReduction,
      tax: taxAmount,
      customerTotal,
      belowMinimum: belowFloor || marginWarning,
      maintenanceAmount: maintenanceValue,
    })
  }

  function storeCalculation() {
    const snapshot = currentSnapshot()
    if (!snapshot) return
    saveCalculation(userId, snapshot)
    toast.success('Calculation saved.')
  }

  function explain() {
    const snapshot = currentSnapshot()
    if (!snapshot) return
    rememberLatest(userId, snapshot)
    navigate('/billing/quote/assistant')
  }

  async function attachQuotation() {
    const snapshot = currentSnapshot()
    if (!snapshot || !quotationId) return
    try {
      await api.post(`/quotations/${quotationId}/pricing`, {
        direct: snapshot.direct,
        overhead: snapshot.overhead,
        risk_reserve: snapshot.riskReserve,
        adjusted_cost: snapshot.adjustedCost,
        minimum_price: snapshot.minimumPrice,
        target_price: snapshot.targetPrice,
        premium_price: snapshot.premiumPrice,
        discount: snapshot.discount,
        final_price: snapshot.finalPrice,
        gross_profit: snapshot.grossProfit,
        gross_margin: snapshot.finalMargin,
        effective_markup: snapshot.effectiveMarkup,
        tax: snapshot.tax,
        customer_total: snapshot.customerTotal,
        currency: snapshot.currency,
        minimum_margin: snapshot.minimumMargin,
        below_minimum: snapshot.belowMinimum,
        recurring: snapshot.maintenanceAmount,
        payments: snapshot.payments,
      })
      toast.success('This calculation is now the quotation’s official price.')
      navigate(`/billing/quote/lifecycle/${quotationId}`)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const offer = amount(clientOffer)
  const strategies = advice ? localStrategies(offer, targetValue, minimumValue, maintenanceValue, step, money) : []
  const requestedBudget = advice?.budget?.budget ?? 0
  const gap = requestedBudget > 0 && requestedBudget < targetValue ? targetValue - requestedBudget : 0
  const riskTone = advice?.risk.level === 'High' || advice?.risk.level === 'Very High' || advice?.risk.level === 'Extreme' ? 'danger' : advice?.risk.level === 'Moderate' ? 'warning' : 'success'
  const steps = ['Offering', 'Scope', 'Cost', 'Price', 'Result']

  function advance() {
    if (wizardStep === 0 && !title.trim()) {
      toast.error('Add a quotation title.')
      return
    }
    if (wizardStep === 1 && !scope.trim()) {
      toast.error('Describe what is being delivered.')
      return
    }
    setWizardStep((current) => Math.min(current + 1, 3))
    wizardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <QuotationFrame
      title="Calculator"
      meta="Five steps. The same inputs always produce the same price."
    >
      <div ref={wizardRef}>
        <ol className="mb-4 grid grid-cols-5 gap-2" aria-label="Quotation steps">
          {steps.map((label, index) => {
            const current = index === wizardStep
            const done = index < wizardStep
            const openable = index <= wizardStep || (index === 4 && advice !== null)
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!openable}
                  aria-current={current ? 'step' : undefined}
                  onClick={() => openable && setWizardStep(index)}
                  className={cn(
                    'flex h-14 w-full flex-col items-center justify-center gap-0.5 rounded-md border px-1 text-sm sm:h-10 sm:flex-row sm:gap-2 sm:px-2',
                    current ? 'border-primary bg-primary-subtle font-semibold text-primary' : done ? 'border-border bg-surface text-text' : 'border-border bg-surface text-text-muted',
                    !openable && 'cursor-default',
                  )}
                >
                  <span className={cn('flex size-5 items-center justify-center rounded-full text-sm', current ? 'bg-primary text-on-primary' : 'bg-surface-hover text-text')}>{index + 1}</span>
                  {label}
                </button>
              </li>
            )
          })}
        </ol>

      {wizardStep < 4 && (
      <form
        className="grid items-start gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (wizardStep < 3) advance()
          else void recommend()
        }}
      >
        {wizardStep === 0 && <Card>
          <CardHeader className="min-h-0 px-3 py-2" title="What you are quoting" />
          <CardBody className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={<WikiHint slug="what-is-a-quotation" label="Quotation title" />} className="sm:col-span-2">
              <Input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} />
            </Field>
            <Field label="Type">
              <Select value={type} onChange={(event) => {
                const next = event.target.value
                setType(next)
                if (!methodTouched) setMethod(next === 'product' ? 'markup' : 'margin')
              }}>
                {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </Field>
            <Field label="Currency">
              <Select value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
              </Select>
            </Field>
            <Field label="Client or company" optional>
              <Input value={clientType} onChange={(event) => setClientType(event.target.value)} />
            </Field>
            <Field label="Industry" optional>
              <Input value={industry} onChange={(event) => setIndustry(event.target.value)} />
            </Field>
            <Field label="Market" optional>
              <Input value={market} onChange={(event) => setMarket(event.target.value)} />
            </Field>
            <Field label="Client">
              <Select value={clientStatus} onChange={(event) => setClientStatus(event.target.value)}>
                <option value="new">New</option>
                <option value="existing">Existing</option>
              </Select>
            </Field>
            <Field label="Relationship" className="sm:col-span-2 lg:col-span-1">
              <Select value={relationship} onChange={(event) => setRelationship(event.target.value)}>
                <option value="one_time">One-time</option>
                <option value="short_term">Short-term</option>
                <option value="long_term">Long-term</option>
                <option value="recurring">Recurring</option>
              </Select>
            </Field>
          </CardBody>
        </Card>}

        {wizardStep === 1 && <Card>
          <CardHeader className="min-h-0 px-3 py-2" title="Scope" />
          <CardBody className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={<WikiHint slug="scope" label="What is being delivered" />} className="sm:col-span-2 lg:col-span-4">
              <Textarea value={scope} onChange={(event) => setScope(event.target.value)} required maxLength={5000} rows={4} />
            </Field>
            <Field label={<WikiHint slug="scope" label="Deliverables" />} optional className="sm:col-span-2 lg:col-span-4">
              <Textarea value={deliverables} onChange={(event) => setDeliverables(event.target.value)} maxLength={2000} rows={2} />
            </Field>
            <div className="grid gap-2 sm:col-span-2 lg:col-span-4">
              <p className="text-label-md"><WikiHint slug="scope" label="Scope items" /> <span className="font-normal text-text-muted">optional, used to recommend what to remove</span></p>
              {scopeItems.map((item, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_6rem_auto]">
                  <Input aria-label={`Scope item ${index + 1}`} value={item.name} placeholder="Item" onChange={(event) => setScopeItems((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} />
                  <Input aria-label={`Scope cost ${index + 1}`} inputMode="decimal" value={item.cost} placeholder="Cost" onChange={(event) => setScopeItems((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, cost: event.target.value } : row))} />
                  <Input aria-label={`Scope risk ${index + 1}`} inputMode="decimal" value={item.risk} placeholder="Risk %" onChange={(event) => setScopeItems((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, risk: event.target.value } : row))} />
                  <Button type="button" size="sm" disabled={scopeItems.length === 1} onClick={() => setScopeItems((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                </div>
              ))}
              <div><Button type="button" size="sm" onClick={() => setScopeItems((rows) => [...rows, { name: '', cost: '', risk: '' }])}>Add scope item</Button></div>
            </div>
            <Field label="Items or modules">
              <Input inputMode="numeric" value={modules} onChange={(event) => setModules(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="complexity" label="Complexity" />}>
              <Select value={complexity} onChange={(event) => setComplexity(event.target.value)}>
                <option value="basic">Basic × 1.00</option>
                <option value="moderate">Moderate × 1.10</option>
                <option value="complex">Complex × 1.20</option>
                <option value="very_complex">Very complex × 1.35</option>
              </Select>
            </Field>
            <Field label={<WikiHint slug="customization" label="Customization" />}>
              <Select value={customization} onChange={(event) => setCustomization(event.target.value)}>
                <option value="standard">Standard × 1.00</option>
                <option value="light">Light × 1.05</option>
                <option value="moderate">Moderate × 1.15</option>
                <option value="heavy">Heavy × 1.30</option>
                <option value="fully_custom">Fully custom × 1.40</option>
              </Select>
            </Field>
            <Field label={<WikiHint slug="urgency" label="Timeline" />}>
              <Select value={urgency} onChange={(event) => setUrgency(event.target.value)}>
                <option value="normal">Normal × 1.00</option>
                <option value="slight">Slightly accelerated × 1.05</option>
                <option value="accelerated">Accelerated × 1.10</option>
                <option value="rush">Rush × 1.25</option>
              </Select>
            </Field>
            <Field label="Integrations">
              <Input inputMode="numeric" value={integrations} onChange={(event) => setIntegrations(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="urgency" label="Duration in weeks" />} optional>
              <Input inputMode="decimal" value={weeks} onChange={(event) => setWeeks(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="managed-support" label="Support" />}>
              <Select value={support} onChange={(event) => setSupport(event.target.value)}>
                <option value="none">None</option>
                <option value="standard">Standard</option>
                <option value="priority">Priority</option>
              </Select>
            </Field>
            <Field label={<WikiHint slug="maintenance" label="Maintenance" />}>
              <Select value={maintenanceMode} onChange={(event) => setMaintenanceMode(event.target.value)}>
                <option value="none">Not required</option>
                <option value="optional">Optional</option>
                <option value="included">Included at first</option>
                <option value="mandatory">Required</option>
              </Select>
            </Field>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-1">
              <label className="flex items-center gap-2 text-label-md">
                <Checkbox checked={training} onCheckedChange={setTraining} aria-label="Training required" />
                Training
              </label>
              <label className="flex items-center gap-2 text-label-md">
                <Checkbox checked={deployment} onCheckedChange={setDeployment} aria-label="Deployment required" />
                Deployment
              </label>
            </div>
            <p className="text-body-md text-text-muted sm:col-span-2 lg:col-span-4">Record internal deployment as labor, servers as infrastructure, and an outside provider as outsourcing. Client training time is labor. A purchased course is a direct expense.</p>
          </CardBody>
        </Card>}

        {wizardStep === 2 && <div className="grid items-start gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Time" meta="Optional" />
            <CardBody className="grid gap-3 p-3 sm:grid-cols-2">
              <div className="grid gap-2 sm:col-span-2">
                <p className="text-label-md"><WikiHint slug="labor-cost" label="Roles" /> <span className="font-normal text-text-muted">hours × internal hourly cost</span></p>
                {roles.map((role, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_7rem_auto]">
                    <Input aria-label={`Role ${index + 1}`} value={role.name} onChange={(event) => setRoles((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} />
                    <Input aria-label={`Hours for role ${index + 1}`} inputMode="decimal" placeholder="Hours" value={role.hours} onChange={(event) => setRoles((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, hours: event.target.value } : row))} />
                    <Input aria-label={`Hourly cost for role ${index + 1}`} inputMode="decimal" placeholder="Cost" value={role.rate} onChange={(event) => setRoles((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, rate: event.target.value } : row))} />
                    <Button type="button" size="sm" disabled={roles.length === 1} onClick={() => setRoles((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                  </div>
                ))}
                <div><Button type="button" size="sm" onClick={() => setRoles((rows) => [...rows, { name: '', hours: '', rate: '' }])}>Add role</Button></div>
              </div>
              <Field label={<WikiHint slug="labor-cost" label="Estimated hours" />} optional hint="Used when no role hours are entered.">
                <Input inputMode="decimal" value={hours} onChange={(event) => setHours(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="labor-cost" label="Internal hourly cost" />} optional hint="Leave blank to use the default internal cost for the currency.">
                <Input inputMode="decimal" value={hourlyRate} onChange={(event) => setHourlyRate(event.target.value)} />
              </Field>
              <Field label="People">
                <Input inputMode="numeric" value={people} onChange={(event) => setPeople(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="managed-support" label="Support hours" />} optional hint="Recurring support is priced separately from delivery. Included warranty hours belong with labor or the risk reserve, not in both.">
                <Input inputMode="decimal" value={supportHours} onChange={(event) => setSupportHours(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="risk-reserve" label="Warranty hours" />} optional hint="Expected fixes after delivery. Choose labor or risk so the hours are counted once.">
                <Input inputMode="decimal" value={warrantyHours} onChange={(event) => setWarrantyHours(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="risk-reserve" label="Warranty counted as" />}>
                <Select value={warrantyTreatment} onChange={(event) => setWarrantyTreatment(event.target.value)}>
                  <option value="labor">Labor</option>
                  <option value="risk">Risk reserve</option>
                </Select>
              </Field>
            </CardBody>
          </Card>
          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Internal costs" meta="One category each" />
            <CardBody className="grid gap-3 p-3 sm:grid-cols-2">
              <Field label={<WikiHint slug="labor-cost" label="Labor" />} optional hint="Internal hours for this project. Rent, utilities, and general admin belong in overhead.">
                <Input inputMode="decimal" value={labor} onChange={(event) => setLabor(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="materials" label="Materials quantity" />} optional hint="Use quantity × unit cost for physical items. A total is used only when these are blank.">
                <Input inputMode="decimal" value={materialQty} onChange={(event) => setMaterialQty(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="materials" label="Materials unit cost" />} optional>
                <Input inputMode="decimal" value={materialUnit} onChange={(event) => setMaterialUnit(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="materials" label="Materials total" />} optional hint="Project consumables only. General office supplies belong in overhead.">
                <Input inputMode="decimal" value={materials} onChange={(event) => setMaterials(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="software-and-tools" label="Software and tools" />} optional hint="A license bought for this project. For a shared tool, enter the full cost and an allocation percent.">
                <Input inputMode="decimal" value={software} onChange={(event) => setSoftware(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="software-and-tools" label="Software allocation %" />} optional hint="10 charges 10% of a shared tool. Blank charges the full amount.">
                <Input inputMode="decimal" value={softwareAllocation} onChange={(event) => setSoftwareAllocation(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="infrastructure" label="Hosting" />} optional hint="Client or project infrastructure. Do not also enter the same server under Infrastructure.">
                <Input inputMode="decimal" value={hosting} onChange={(event) => setHosting(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="infrastructure" label="Infrastructure" />} optional hint="Servers, domains, storage, and API usage caused by this project.">
                <Input inputMode="decimal" value={infrastructure} onChange={(event) => setInfrastructure(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="infrastructure" label="Infrastructure allocation %" />} optional hint="Blank charges the full amount. Use a percent for shared infrastructure.">
                <Input inputMode="decimal" value={infrastructureAllocation} onChange={(event) => setInfrastructureAllocation(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="infrastructure" label="Monitoring" />} optional hint="Monthly support infrastructure. It is not added to the one-time project cost.">
                <Input inputMode="decimal" value={monitoring} onChange={(event) => setMonitoring(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="managed-support" label="Support hourly cost" />} optional>
                <Input inputMode="decimal" value={supportRate} onChange={(event) => setSupportRate(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="transportation" label="Transport" />} optional hint="Travel caused by this project. Ordinary commuting stays out.">
                <Input inputMode="decimal" value={transport} onChange={(event) => setTransport(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="outsourcing" label="Outsourcing" />} optional hint="External labor bought for this project. Do not also enter those hours as internal labor.">
                <Input inputMode="decimal" value={outsourcing} onChange={(event) => setOutsourcing(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="overhead" label="Project administration" />} optional hint="Permits, contract fees, and other admin caused by this project. General office admin belongs in overhead.">
                <Input inputMode="decimal" value={admin} onChange={(event) => setAdmin(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="direct-cost" label="Other direct cost" />} optional>
                <Input inputMode="decimal" value={other} onChange={(event) => setOther(event.target.value)} />
              </Field>
              <Field label={<WikiHint slug="cost" label="Pre-sales effort" />} optional hint="Tracked for profitability. It is not included in the project price.">
                <Input inputMode="decimal" value={presales} onChange={(event) => setPresales(event.target.value)} />
              </Field>
              <div className="grid gap-2 sm:col-span-2">
                <p className="text-label-md"><WikiHint slug="cost" label="Classified lines" /> <span className="font-normal text-text-muted">optional. Each line has one category.</span></p>
                {costLines.map((line, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-2">
                    <Select aria-label={`Cost category ${index + 1}`} value={line.category} onChange={(event) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, category: event.target.value } : row))}>
                      <option value="labor">Labor</option>
                      <option value="materials">Materials</option>
                      <option value="software">Software</option>
                      <option value="infrastructure">Infrastructure</option>
                      <option value="outsourcing">Outsourcing</option>
                      <option value="transport">Transportation</option>
                      <option value="admin">Project administration</option>
                      <option value="training">Training</option>
                      <option value="support">Support</option>
                      <option value="overhead">Overhead</option>
                      <option value="risk">Risk reserve</option>
                      <option value="presales">Pre-sales</option>
                      <option value="change_request">Change request</option>
                    </Select>
                    <Input aria-label={`Cost description ${index + 1}`} value={line.description} placeholder="Description" onChange={(event) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, description: event.target.value } : row))} />
                    <Input aria-label={`Cost quantity ${index + 1}`} inputMode="decimal" placeholder="Qty" value={line.quantity} onChange={(event) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: event.target.value } : row))} />
                    <Input aria-label={`Cost unit ${index + 1}`} inputMode="decimal" placeholder="Unit cost" value={line.unitCost} onChange={(event) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, unitCost: event.target.value } : row))} />
                    <Input aria-label={`Cost allocation ${index + 1}`} inputMode="decimal" placeholder="Allocation %" value={line.allocation} onChange={(event) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, allocation: event.target.value } : row))} />
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-body-md"><Checkbox checked={line.recurring} onCheckedChange={(checked) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, recurring: checked } : row))} />Recurring</label>
                      <label className="flex items-center gap-2 text-body-md"><Checkbox checked={line.shared} onCheckedChange={(checked) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, shared: checked } : row))} />Shared</label>
                      <label className="flex items-center gap-2 text-body-md"><Checkbox checked={line.overhead} onCheckedChange={(checked) => setCostLines((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, overhead: checked } : row))} />Move to overhead</label>
                      <Button type="button" size="sm" onClick={() => setCostLines((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                    </div>
                  </div>
                ))}
                <div><Button type="button" size="sm" onClick={() => setCostLines((rows) => [...rows, { category: 'software', description: '', quantity: '1', unitCost: '', allocation: '', recurring: false, shared: false, overhead: false }])}>Add cost line</Button></div>
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <p className="text-label-md"><WikiHint slug="change-requests" label="Change requests" /> <span className="font-normal text-text-muted">kept out of the original price</span></p>
                {changeRequests.map((row, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
                    <Input aria-label={`Change request ${index + 1}`} value={row.description} placeholder="Additional scope" onChange={(event) => setChangeRequests((rows) => rows.map((item, rowIndex) => rowIndex === index ? { ...item, description: event.target.value } : item))} />
                    <Input aria-label={`Change amount ${index + 1}`} inputMode="decimal" value={row.amount} placeholder="Amount" onChange={(event) => setChangeRequests((rows) => rows.map((item, rowIndex) => rowIndex === index ? { ...item, amount: event.target.value } : item))} />
                    <Button type="button" size="sm" onClick={() => setChangeRequests((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                  </div>
                ))}
                <div><Button type="button" size="sm" onClick={() => setChangeRequests((rows) => [...rows, { description: '', amount: '' }])}>Add change request</Button></div>
              </div>
            </CardBody>
          </Card>
        </div>}

        {wizardStep === 3 && <Card>
          <CardHeader className="min-h-0 px-3 py-2" title="Commercial risk" meta="Private" />
          <CardBody className="grid gap-3 p-3 sm:grid-cols-2">
            <Field label={<WikiHint slug="budget-vs-price" label="Client budget" />} optional hint="The price is not cut to match a lower budget. The result says whether to discount, restructure, or phase.">
              <Input inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="pricing-methods" label="Pricing model" />} hint="Time and materials can use a lower reserve because extra effort can be billed.">
              <Select value={pricingModel} onChange={(event) => setPricingModel(event.target.value)}>
                <option value="fixed">Fixed price</option>
                <option value="time_and_materials">Time and materials</option>
              </Select>
            </Field>
            <Field label={<WikiHint slug="risk" label="Risk level" />} hint="Leave on automatic to score it. Complexity and urgency are already in the cost and are not added here again.">
              <Select value={riskLevel} onChange={(event) => setRiskLevel(event.target.value)}>
                <option value="">Automatic</option>
                <option value="very_low">Very low, 3%</option>
                <option value="low">Low, 5%</option>
                <option value="moderate">Moderate, 10%</option>
                <option value="high">High, 15%</option>
                <option value="very_high">Very high, 20%</option>
                <option value="extreme">Extreme, 25%</option>
              </Select>
            </Field>
            <Field label={<WikiHint slug="risk-reserve" label="Risk %" />} optional hint="Overrides the level. The reserve is an internal allowance, not a customer charge.">
              <Input inputMode="decimal" value={riskPercentInput} onChange={(event) => setRiskPercentInput(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="risk" label="Maximum automatic risk %" />} hint="Automatic risk stops here and asks for a review. An entered risk percent can go higher.">
              <Input inputMode="decimal" value={maxRisk} onChange={(event) => setMaxRisk(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="risk" label="Risk applies to" />}>
              <Select value={riskApplication} onChange={(event) => setRiskApplication(event.target.value)}>
                <option value="global">The whole project</option>
                <option value="per_scope">Each scope item</option>
                <option value="per_phase">Each phase</option>
              </Select>
            </Field>
            <Field label={<WikiHint slug="risk-reserve" label="Pass-through costs" />} optional hint="Fixed fees and client-provided materials. They stay in the cost and are left out of the risk base.">
              <Input inputMode="decimal" value={passThrough} onChange={(event) => setPassThrough(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="risk-reserve" label="Risk already used" />} optional hint="For a project in progress. This does not change the quoted price.">
              <Input inputMode="decimal" value={riskUsed} onChange={(event) => setRiskUsed(event.target.value)} />
            </Field>
            <label className="flex items-start gap-2 text-label-md sm:col-span-2">
              <Checkbox checked={contingencyIncluded} onCheckedChange={setContingencyIncluded} />
              The cost estimate already includes contingency
            </label>
            <Field label={<WikiHint slug="risk" label="Scope risk" />} optional hint="0 to 5. Leave blank to use the project flags.">
              <Input inputMode="decimal" value={scopeRisk} onChange={(event) => setScopeRisk(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="risk" label="Technical risk" />} optional>
              <Input inputMode="decimal" value={technicalRisk} onChange={(event) => setTechnicalRisk(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="risk" label="Schedule risk" />} optional>
              <Input inputMode="decimal" value={scheduleRisk} onChange={(event) => setScheduleRisk(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="risk" label="Client risk" />} optional>
              <Input inputMode="decimal" value={clientRisk} onChange={(event) => setClientRisk(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="risk" label="Operational risk" />} optional>
              <Input inputMode="decimal" value={operationalRisk} onChange={(event) => setOperationalRisk(event.target.value)} />
            </Field>
            {riskApplication === 'per_phase' && (
              <div className="grid gap-2 sm:col-span-2">
                <p className="text-label-md"><WikiHint slug="phased-pricing" label="Phases" /></p>
                {riskPhases.map((phase, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_6rem_auto]">
                    <Input aria-label={`Phase ${index + 1}`} value={phase.name} placeholder="Phase" onChange={(event) => setRiskPhases((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} />
                    <Input aria-label={`Phase cost ${index + 1}`} inputMode="decimal" value={phase.cost} placeholder="Cost" onChange={(event) => setRiskPhases((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, cost: event.target.value } : row))} />
                    <Input aria-label={`Phase risk ${index + 1}`} inputMode="decimal" value={phase.risk} placeholder="Risk %" onChange={(event) => setRiskPhases((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, risk: event.target.value } : row))} />
                    <Button type="button" size="sm" onClick={() => setRiskPhases((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                  </div>
                ))}
                <div><Button type="button" size="sm" onClick={() => setRiskPhases((rows) => [...rows, { name: '', cost: '', risk: '' }])}>Add phase</Button></div>
              </div>
            )}
            <Field label={<WikiHint slug="overhead" label="Overhead method" />}>
              <Select value={overheadMethod} onChange={(event) => setOverheadMethod(event.target.value)}>
                <option value="rate">Percent of direct cost</option>
                <option value="fixed">Fixed allocation</option>
                <option value="both">Percent and fixed allocation</option>
              </Select>
            </Field>
            <Field label={<WikiHint slug="overhead" label="Overhead %" />} hint="General rent, utilities, admin, and shared tools. A project cost is not copied here as well.">
              <Input inputMode="decimal" value={overhead} onChange={(event) => setOverhead(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="overhead" label="Fixed overhead" />} optional hint="Used when the method is fixed or both.">
              <Input inputMode="decimal" value={overheadAmount} onChange={(event) => setOverheadAmount(event.target.value)} />
            </Field>
            <Field label="Round to">
              <Select value={roundStep} onChange={(event) => setRoundStep(event.target.value)}>
                <option value="100">100</option>
                <option value="500">500</option>
                <option value="1000">1,000</option>
                <option value="5000">5,000</option>
              </Select>
            </Field>
            <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
              <label className={`flex items-start gap-2 rounded-md border p-2 ${method === 'markup' ? 'border-accent bg-accent-soft' : 'border-border'}`}>
                <input
                  className="mt-1"
                  type="radio"
                  name="pricing-method"
                  checked={method === 'markup'}
                  onChange={() => {
                    setMethodTouched(true)
                    setMethod('markup')
                  }}
                />
                <span>
                  <span className="block text-label-md"><WikiHint slug="markup" label="Markup" /></span>
                  <span className="block text-body-md text-text-muted">Add a percent to the cost.</span>
                </span>
              </label>
              <label className={`flex items-start gap-2 rounded-md border p-2 ${method === 'margin' ? 'border-accent bg-accent-soft' : 'border-border'}`}>
                <input
                  className="mt-1"
                  type="radio"
                  name="pricing-method"
                  checked={method === 'margin'}
                  onChange={() => {
                    setMethodTouched(true)
                    setMethod('margin')
                  }}
                />
                <span>
                  <span className="block text-label-md"><WikiHint slug="gross-margin" label="Gross margin" /></span>
                  <span className="block text-body-md text-text-muted">Keep a percent of the selling price as gross profit.</span>
                </span>
              </label>
            </div>
            <Field label={<WikiHint slug="minimum-margin" label="Minimum margin %" />} optional hint="Always a gross margin. Blank uses the offering default.">
              <Input inputMode="decimal" value={minMargin} onChange={(event) => setMinMargin(event.target.value)} />
            </Field>
            {method === 'markup' ? (
              <>
                <Field label={<WikiHint slug="markup" label="Target markup %" />} optional hint={markupHint(targetMarkup)}>
                  <Input inputMode="decimal" value={targetMarkup} onChange={(event) => setTargetMarkup(event.target.value)} />
                </Field>
                <Field label={<WikiHint slug="markup" label="Premium markup %" />} optional>
                  <Input inputMode="decimal" value={premiumMarkup} onChange={(event) => setPremiumMarkup(event.target.value)} />
                </Field>
              </>
            ) : (
              <>
                <Field label={<WikiHint slug="gross-margin" label="Target margin %" />} optional hint={marginHint(targetMargin)}>
                  <Input inputMode="decimal" value={targetMargin} onChange={(event) => setTargetMargin(event.target.value)} />
                </Field>
                <Field label={<WikiHint slug="gross-margin" label="Premium margin %" />} optional>
                  <Input inputMode="decimal" value={premiumMargin} onChange={(event) => setPremiumMargin(event.target.value)} />
                </Field>
              </>
            )}
            <Field label={<WikiHint slug="taxes" label="Tax %" />} optional hint="Added on top of the pre-tax selling price. Margin uses the price before tax.">
              <Input inputMode="decimal" value={taxPercent} onChange={(event) => setTaxPercent(event.target.value)} />
            </Field>
            <Field label={<WikiHint slug="price-ranges" label="Value adjustment %" />} optional hint="Optional, capped at 20%. Shown apart from the cost-based price.">
              <Input inputMode="decimal" value={valuePercent} onChange={(event) => setValuePercent(event.target.value)} />
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-label-md"><Checkbox checked={unclear} onCheckedChange={setUnclear} />Unclear requirements</label>
              <label className="flex items-center gap-2 text-label-md"><Checkbox checked={deadline} onCheckedChange={setDeadline} />Tight deadline</label>
              <label className="flex items-center gap-2 text-label-md"><Checkbox checked={sensitive} onCheckedChange={setSensitive} />Sensitive data</label>
              <label className="flex items-center gap-2 text-label-md"><Checkbox checked={changes} onCheckedChange={setChanges} />Frequent changes</label>
              <label className="flex items-center gap-2 text-label-md sm:col-span-2"><Checkbox checked={departments} onCheckedChange={setDepartments} />Several departments</label>
            </div>
          </CardBody>
        </Card>}

        <div className="flex items-center justify-between gap-3">
          <Button type="button" disabled={wizardStep === 0} onClick={() => setWizardStep((current) => current - 1)}>Back</Button>
          <p className="text-body-md text-text-muted">Step {wizardStep + 1} of 5</p>
          {wizardStep < 3 ? (
            <Button type="submit" variant="primary">Continue</Button>
          ) : (
            <Button type="submit" variant="primary" loading={busy} disabled={busy}>Calculate</Button>
          )}
        </div>
      </form>
      )}

      {wizardStep === 4 && advice && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <Button type="button" onClick={() => setWizardStep(3)}>Back to price</Button>
          <p className="truncate text-body-md text-text-muted">{title.trim() || 'Quotation'} · {money}</p>
        </div>
      )}
      {wizardStep === 4 && advice && (
        <div className="grid gap-3">
          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="How the price was calculated" meta="Calculator result" actions={
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={storeCalculation}>Save calculation</Button>
                <Button type="button" size="sm" variant="primary" onClick={explain}>Explain in AI Assistant</Button>
                {quotationId && <Button type="button" size="sm" onClick={() => void attachQuotation()}>Attach to quotation</Button>}
              </div>
            } />
            <CardBody className="p-3">
              <p className="text-body-md">{advice.reason}</p>
              {advice.boundaries && advice.boundaries.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-body-md text-text-muted">
                  {advice.boundaries.map((note) => <li key={note}>{note}</li>)}
                </ul>
              )}
              {advice.calculation.pricing_method === 'markup' ? (
                <p className="mt-2 text-body-md">Target markup {percentText(advice.calculation.target_markup)}. Resulting gross margin {percentText(advice.calculation.gross_margin)}.</p>
              ) : (
                <p className="mt-2 text-body-md">Target gross margin {percentText(advice.calculation.target_margin)}. Required markup {percentText(advice.calculation.target_markup)}.</p>
              )}
              <dl className="mt-3 divide-y divide-border">
                {advice.steps.map((row) => (
                  <div key={row.label} className="grid gap-1 py-2 sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-baseline">
                    <dt className="text-label-md">{row.label}</dt>
                    <dd className="text-body-md text-text-muted">{row.detail}</dd>
                    <dd className="text-base font-semibold tabular-nums sm:text-right">{formatMoney(row.amount, money)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><p className="text-body-md text-text-muted">Estimated cost</p><p className="text-base font-semibold tabular-nums">{formatMoney(advice.calculation.adjusted_cost, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Minimum sustainable</p><p className="text-base font-semibold tabular-nums">{formatMoney(advice.minimum, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Cost-based price</p><p className="text-base font-semibold tabular-nums">{formatMoney(advice.cost_based, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Suggested quotation</p><p className="text-base font-semibold tabular-nums">{formatMoney(advice.suggested, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Net selling price</p><p className="text-base font-semibold tabular-nums">{formatMoney(finalPrice, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Tax</p><p className="text-base font-semibold tabular-nums">{formatMoney(taxAmount, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Customer total</p><p className="text-base font-semibold tabular-nums">{formatMoney(customerTotal, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Gross profit</p><p className="text-base font-semibold tabular-nums">{formatMoney(finalPrice - adjustedCost, money)}</p></div>
              </div>
              {advice.calculation.value_percent > 0 && (
                <p className="mt-2 text-body-md text-text-muted">The cost-based price is {formatMoney(advice.cost_based, money)}. The suggested quotation adds a {Math.round(advice.calculation.value_percent * 100)}% value adjustment.</p>
              )}
              {advice.components && (
                <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ['Labor', advice.components.labor],
                    ['Materials', advice.components.materials],
                    ['Software', advice.components.software],
                    ['Infrastructure', advice.components.infrastructure],
                    ['Outsourcing', advice.components.outsourcing],
                    ['Transportation', advice.components.transport],
                    ['Administration', advice.components.admin],
                    ['Direct cost', advice.components.direct],
                    ['Overhead', advice.components.overhead],
                    ['Risk reserve', advice.components.risk_reserve],
                    ['Adjusted cost', advice.components.adjusted_cost],
                    ['Profit', advice.components.profit],
                    ['Selling price', advice.components.selling_price],
                    ['Final price', advice.components.final_selling_price],
                    ['Tax', advice.components.tax],
                    ['Customer total', advice.components.customer_total],
                  ].map(([label, value]) => (
                    <div key={String(label)}>
                      <dt className="text-body-md text-text-muted">{label}</dt>
                      <dd className="text-base font-semibold tabular-nums">{formatMoney(Number(value), money)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {advice.change_requests && advice.change_requests.length > 0 && (
                <p className="mt-2 text-body-md">Additional scope stays off the original price: {advice.change_requests.map((row) => `${row.description} ${formatMoney(row.amount, money)}`).join(', ')}.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Markup and margin" meta="Same percent, different price" />
            <CardBody className="p-0">
              <Table>
                <thead>
                  <tr>
                    <Th>Pricing target</Th>
                    <Th className="text-right">Selling price</Th>
                    <Th className="text-right">Gross profit</Th>
                    <Th className="text-right">Gross margin</Th>
                    <Th className="text-right">Markup</Th>
                  </tr>
                </thead>
                <tbody>
                  {advice.illustration.map((row) => {
                    const selectedRate = advice.calculation.pricing_method === 'markup'
                      ? advice.calculation.target_markup
                      : advice.calculation.target_margin
                    const selected = row.method === advice.calculation.pricing_method && Math.abs(row.rate - selectedRate) < 0.001
                    return (
                      <tr key={row.label} className={selected ? 'bg-accent-soft' : undefined}>
                        <Td className={selected ? 'font-semibold text-accent' : undefined}>{row.label}</Td>
                        <Td className="text-right tabular-nums">{formatMoney(row.price, money)}</Td>
                        <Td className="text-right tabular-nums">{formatMoney(row.profit, money)}</Td>
                        <Td className="text-right tabular-nums">{row.margin}%</Td>
                        <Td className="text-right tabular-nums">{row.markup}%</Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </CardBody>
          </Card>

          <div className="grid gap-3 sm:grid-cols-3">
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Recommended target" />
              <CardBody className="p-3">
                <Field label={<WikiHint slug="price-ranges" label="Your price" />} hint={`System recommendation ${formatMoney(advice.suggested, money)}. Calculated before rounding ${formatMoney(advice.calculation.target_raw, money)}.`}>
                  <Input inputMode="decimal" value={target} onChange={(event) => setTarget(event.target.value)} onBlur={scaleToTarget} />
                </Field>
                {belowFloor && (
                  <div className="mt-3 grid gap-2">
                    <p className="text-body-md font-semibold text-danger">Below minimum margin</p>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-body-md">
                      <dt className="text-text-muted">Cost</dt>
                      <dd className="text-right tabular-nums">{formatMoney(adjustedCost, money)}</dd>
                      <dt className="text-text-muted">Selling price</dt>
                      <dd className="text-right tabular-nums">{formatMoney(targetValue, money)}</dd>
                      <dt className="text-text-muted">Gross profit</dt>
                      <dd className="text-right tabular-nums">{formatMoney(targetValue - adjustedCost, money)}</dd>
                      <dt className="text-text-muted">Gross margin</dt>
                      <dd className="text-right tabular-nums">{percentText(priceMargin)}</dd>
                      <dt className="text-text-muted">Minimum required</dt>
                      <dd className="text-right tabular-nums">{percentText(advice.calculation.minimum_margin)}</dd>
                      <dt className="text-text-muted">Shortfall</dt>
                      <dd className="text-right tabular-nums">{Math.round(shortfallPoints * 100) / 100} percentage points</dd>
                    </dl>
                    <label className="flex items-start gap-2 text-body-md text-danger">
                      <Checkbox checked={confirmFloor} onCheckedChange={setConfirmFloor} aria-label="Confirm a price below the minimum" />
                      Confirm this override before creating the quotation. The confirmation is stored on the proposal.
                    </label>
                  </div>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Suggested minimum" />
              <CardBody className="p-3">
                <Field label={<WikiHint slug="negotiation" label="Negotiation floor" />} hint="Private. Keep this off the client quotation.">
                  <Input inputMode="decimal" value={minimum} onChange={(event) => setMinimum(event.target.value)} />
                </Field>
              </CardBody>
            </Card>
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Suggested premium" />
              <CardBody className="p-3">
                <Field label={<WikiHint slug="price-ranges" label="Priority or expanded scope" />}>
                  <Input inputMode="decimal" value={premium} onChange={(event) => setPremium(event.target.value)} />
                </Field>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Recommended pricing options" meta={advice.structure.name} />
            <CardBody className="grid gap-3 p-3">
              <p className="text-body-md">{advice.structure.why}</p>
              <div className="grid gap-3 lg:grid-cols-2">
                {advice.options.map((option, index) => {
                  const edit = options[index]
                  if (!edit) return null
                  return (
                    <div key={option.key} className="rounded-md border border-border p-3">
                      <p className="text-headline-md">Option {option.key} — {option.name}</p>
                      <p className="mt-1 text-body-md text-text-muted">{option.summary}</p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <Field label={<WikiHint slug="commercial-plans" label="Initial" />}>
                          <Input inputMode="decimal" value={edit.initial} onChange={(event) => setOptions((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, initial: event.target.value } : row))} />
                        </Field>
                        <Field label={<WikiHint slug="maintenance" label="Monthly" />}>
                          <Input inputMode="decimal" value={edit.monthly} onChange={(event) => setOptions((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, monthly: event.target.value } : row))} />
                        </Field>
                        <Field label={<WikiHint slug="contract-value" label="Contract months" />}>
                          <Input inputMode="numeric" value={edit.months} onChange={(event) => setOptions((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, months: event.target.value } : row))} />
                        </Field>
                      </div>
                      {edit.phases.length > 0 && (
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                          {edit.phases.map((phase, phaseIndex) => (
                            <Field key={`${option.key}-${phaseIndex}`} label={<WikiHint slug="phased-pricing" label={`Phase ${phaseIndex + 1}`} />}>
                              <Input
                                inputMode="decimal"
                                value={phase}
                                onChange={(event) => setOptions((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, phases: row.phases.map((value, valueIndex) => valueIndex === phaseIndex ? event.target.value : value) } : row))}
                              />
                            </Field>
                          ))}
                        </div>
                      )}
                      <p className="mt-2 text-body-md text-text-muted">{option.support} support · {option.scope}</p>
                    </div>
                  )
                })}
              </div>
              <Table sortable={false}>
                <thead>
                  <tr>
                    <Th />
                    {advice.options.map((option) => <Th key={option.key} className="text-right">Option {option.key}</Th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td>Initial cost</Td>
                    {options.map((option, index) => <Td key={advice.options[index]?.key} className="text-right tabular-nums">{formatMoney(amount(option.initial), money)}</Td>)}
                  </tr>
                  <tr>
                    <Td>Monthly cost</Td>
                    {options.map((option, index) => <Td key={advice.options[index]?.key} className="text-right tabular-nums">{formatMoney(amount(option.monthly), money)}</Td>)}
                  </tr>
                  <tr>
                    <Td>Contract</Td>
                    {options.map((option, index) => <Td key={advice.options[index]?.key} className="text-right">{amount(option.months) > 0 ? `${amount(option.months)} months` : 'None'}</Td>)}
                  </tr>
                  <tr>
                    <Td>Support</Td>
                    {advice.options.map((option) => <Td key={option.key} className="text-right">{option.support}</Td>)}
                  </tr>
                  <tr>
                    <Td>Scope</Td>
                    {advice.options.map((option) => <Td key={option.key} className="text-right">{option.scope}</Td>)}
                  </tr>
                  <tr>
                    <Td>First-year value</Td>
                    {options.map((option, index) => <Td key={advice.options[index]?.key} className="text-right font-semibold tabular-nums">{formatMoney(amount(option.initial) + amount(option.monthly) * 12, money)}</Td>)}
                  </tr>
                  <tr>
                    <Td>Second-year recurring</Td>
                    {options.map((option, index) => <Td key={advice.options[index]?.key} className="text-right tabular-nums">{formatMoney(amount(option.monthly) * 12, money)}</Td>)}
                  </tr>
                  <tr>
                    <Td>Estimated margin</Td>
                    {options.map((option, index) => {
                      const year = amount(option.initial) + amount(option.monthly) * 12
                      const share = advice.options[index]?.scope === 'Phase 1' ? (advice.options[index]?.scope_share ?? 1) : 1
                      const margin = year > 0 ? Math.round((1 - (adjustedCost * share) / year) * 100) : 0
                      return <Td key={advice.options[index]?.key} className="text-right tabular-nums">{margin}%</Td>
                    })}
                  </tr>
                </tbody>
              </Table>
              {premiumValue > 0 && <p className="text-body-md text-text-muted">Premium reference: {formatMoney(premiumValue, money)}.</p>}
            </CardBody>
          </Card>

          <div className="grid items-start gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Maintenance" />
              <CardBody className="p-3">
                <p className="text-body-md">{advice.maintenance.basis}</p>
                <p className="mt-2 text-body-md text-text-muted">Range {formatMoney(advice.maintenance.low, money)} – {formatMoney(advice.maintenance.high, money)}. {advice.maintenance.cadence}.</p>
                <Field label={<WikiHint slug={advice.recurring ? 'subscription' : 'maintenance'} label={advice.recurring ? 'Recurring fee' : 'Monthly fee'} />} className="mt-3">
                  <Input inputMode="decimal" value={maintenance} onChange={(event) => setMaintenance(event.target.value)} />
                </Field>
              </CardBody>
            </Card>
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Payment schedule" />
              <CardBody className="grid gap-3 p-3">
                {advice.payments.map((row, index) => (
                  <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_6rem_7rem] items-end gap-2">
                    <p className="pb-2 text-body-md">{row.label}</p>
                    <Field label={<WikiHint slug="payment-terms" label="Percent" />}>
                      <Input inputMode="decimal" value={payments[index] ?? ''} onChange={(event) => setPayments((rows) => rows.map((value, valueIndex) => valueIndex === index ? event.target.value : value))} />
                    </Field>
                    <p className="pb-2 text-right text-base font-semibold tabular-nums">{formatMoney(paymentAmounts[index] ?? 0, money)}</p>
                  </div>
                ))}
                <p className={scheduleValid ? 'text-body-md text-text-muted' : 'text-body-md text-danger'}>
                  {scheduleValid ? 'The milestones add up to 100%.' : `The milestones add up to ${percentSum}%. They must equal 100% before the quotation can be created.`}
                </p>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Discount strategy" />
            <CardBody className="grid gap-3 p-3">
              <p className="text-body-md">{advice.discount.reason}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={<WikiHint slug="price-ranges" label="Standard price" />}>
                  <Input value={formatMoney(targetValue, money)} readOnly />
                </Field>
                <Field label={<WikiHint slug="discounts" label="Discount" />} hint="Default maximum is 10%. A larger discount needs your approval.">
                  <Input inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} />
                </Field>
                <Field label={<WikiHint slug="discounts" label="Price if the condition is met" />}>
                  <Input value={formatMoney(finalPrice, money)} readOnly />
                </Field>
              </div>
              <p className="text-body-md">
                Original margin {percentText(originalMargin)}. Discounted margin {percentText(userMargin)}. Margin reduction {Math.round(marginReduction * 100) / 100} percentage points.
                {discountValue > 0 ? ` Effective markup ${percentText(userMarkup)}.` : ''}
              </p>
              {discountNeedsApproval && (
                <label className="flex items-start gap-2 text-body-md">
                  <Checkbox checked={approveDiscount} onCheckedChange={setApproveDiscount} aria-label="Approve a discount above 10 percent" />
                  This discount is above 10%. Approve it before the quotation can be created.
                </label>
              )}
              {marginWarning && (
                <div className="grid gap-2">
                  <p className="text-body-md text-danger">This discount reduces the project below your minimum {percentText(advice.calculation.minimum_margin)} gross margin.</p>
                  <ul className="list-disc pl-5 text-body-md text-text-muted">
                    {(advice.discount.alternatives.length > 0 ? advice.discount.alternatives : [
                      'Reduce the scope.',
                      'Increase the recurring support.',
                      'Extend the contract.',
                      'Change the payment terms.',
                      'Move features to a later phase.',
                      'Reduce the included services.',
                      'Keep the original price.',
                    ]).map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              )}
              <div className="grid gap-3 lg:grid-cols-3">
                <div className="rounded-md border border-border p-3">
                  <p className="text-headline-md">Pay on signing</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">{formatMoney(roundTo(targetValue * 0.95, step), money)}</p>
                  <p className="mt-1 text-body-md text-text-muted">The opening payment is received when the contract is signed.</p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-headline-md">Twelve-month support</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">{formatMoney(roundTo(targetValue * 0.95, step), money)}</p>
                  <p className="mt-1 text-body-md text-text-muted">The client signs 12 months of support{maintenanceValue > 0 ? ` at ${formatMoney(maintenanceValue, money)} per month` : ''}.</p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-headline-md">Smaller first release</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">{formatMoney(minimumValue, money)}</p>
                  <p className="mt-1 text-body-md text-text-muted">Later modules move to a second phase instead of being discounted away.</p>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Negotiation strategy" meta="Private" />
            <CardBody className="grid gap-3 p-3">
              <div className="grid gap-3 sm:grid-cols-4">
                <div><p className="text-body-md text-text-muted">Opening</p><p className="text-base font-semibold tabular-nums">{formatMoney(targetValue, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Aim</p><p className="text-base font-semibold tabular-nums">{formatMoney(finalPrice, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Range</p><p className="text-base font-semibold tabular-nums">{formatMoney(minimumValue, money)} – {formatMoney(finalPrice, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Floor</p><p className="text-base font-semibold tabular-nums">{formatMoney(minimumValue, money)}</p></div>
              </div>
              <ul className="space-y-2 text-body-md">
                <li><strong>5% off, {formatMoney(roundTo(targetValue * 0.95, step), money)}.</strong> Accept only if the opening invoice is paid on signing.</li>
                <li><strong>10% off, {formatMoney(roundTo(targetValue * 0.9, step), money)}.</strong> Accept only with a 12-month support agreement, or remove scope equal to the reduction.</li>
                <li><strong>20% off, {formatMoney(roundTo(targetValue * 0.8, step), money)}.</strong> Do not give this as a discount. Split the work into phases or remove a portion of the scope.</li>
                <li><strong>Below {formatMoney(minimumValue, money)}.</strong> Do not go under the floor. Reduce scope, phase the work, lengthen the support term, or change the payment schedule.</li>
              </ul>
              <p className="text-body-md text-text-muted">Ask for one of these in return:</p>
              <ul className="list-disc space-y-1 pl-4 text-body-md">
                {advice.negotiation.exchanges.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </CardBody>
          </Card>

          {advice.budget && (
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Scope and budget" meta={advice.budget.label} />
              <CardBody className="grid gap-3 p-3 sm:grid-cols-3">
                <div><p className="text-body-md text-text-muted">Requested budget</p><p className="text-base font-semibold tabular-nums">{formatMoney(requestedBudget, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Current price</p><p className="text-base font-semibold tabular-nums">{formatMoney(targetValue, money)}</p></div>
                <div><p className="text-body-md text-text-muted">Gap</p><p className="text-base font-semibold tabular-nums">{formatMoney(gap, money)}</p></div>
                <div className="rounded-md border border-border p-3"><p className="text-headline-md">Reduce scope</p><p className="mt-1 text-body-md">Move later modules out of this quotation instead of lowering the rate.</p></div>
                <div className="rounded-md border border-border p-3"><p className="text-headline-md">Phase the work</p><p className="mt-1 text-body-md">Phase 1 {formatMoney(advice.budget?.phase_one ?? requestedBudget, money)}. Phase 2 {formatMoney(advice.budget?.phase_two ?? gap, money)}.</p></div>
                <div className="rounded-md border border-border p-3"><p className="text-headline-md">Managed model</p><p className="mt-1 text-body-md">{formatMoney(advice.budget?.managed_initial ?? requestedBudget, money)} to start, then {formatMoney(advice.budget?.managed_monthly ?? maintenanceValue, money)} per month.</p></div>
                {advice.budget.defer && advice.budget.defer.length > 0 && (
                  <p className="text-body-md sm:col-span-3">Move these items out first: {advice.budget.defer.join(', ')}.</p>
                )}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="Risk and scope" actions={<Badge tone={riskTone}>{advice.risk.level}</Badge>} />
            <CardBody className="p-3">
              <p className="text-body-md">{advice.risk.explanation}</p>
              {advice.risk.overridden && advice.risk.override && (
                <p className="mt-2 text-body-md">Recommendation: {advice.risk.recommended_level} at {percentText(advice.risk.recommended_percent)}. Applied: {advice.risk.level} at {percentText(advice.risk.percent)}. This override is stored on the proposal.</p>
              )}
              <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div><dt className="text-body-md text-text-muted">Direct cost</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.calculation.direct, money)}</dd></div>
                <div><dt className="text-body-md text-text-muted">Overhead</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.calculation.overhead, money)}</dd></div>
                <div><dt className="text-body-md text-text-muted">Risk base</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.risk.base, money)}</dd></div>
                <div><dt className="text-body-md text-text-muted">Risk reserve</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.risk.reserve, money)}</dd></div>
                <div><dt className="text-body-md text-text-muted">Risk used</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.risk.used, money)}</dd></div>
                <div><dt className="text-body-md text-text-muted">Risk remaining</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.risk.remaining, money)}</dd></div>
                <div><dt className="text-body-md text-text-muted">Adjusted cost</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.calculation.adjusted_cost, money)}</dd></div>
                <div><dt className="text-body-md text-text-muted">Target price</dt><dd className="text-base font-semibold tabular-nums">{formatMoney(advice.calculation.target_raw, money)}</dd></div>
              </dl>
              {advice.risk.overrun > 0 && <p className="mt-2 text-body-md text-danger">Project risk costs exceeded the original reserve by {formatMoney(advice.risk.overrun, money)}.</p>}
              {advice.risk.review_required && <p className="mt-2 text-body-md text-danger">High uncertainty detected. Review the price before sending it.{advice.risk.capped ? ' The automatic reserve was kept at the configured maximum.' : ''}</p>}
              {advice.risk.score.overall !== null && (
                <p className="mt-2 text-body-md">Overall risk score {advice.risk.score.overall} / 5. {advice.risk.score.categories.map((row) => `${row.label} ${row.score}/5`).join(', ')}.</p>
              )}
              <ul className="mt-3 list-disc space-y-1 pl-4 text-body-md">
                {advice.risk.factors.map((factor) => <li key={factor}>{factor}</li>)}
              </ul>
              <p className="mt-2 text-body-md text-text-muted">Unused reserve is not a customer refund. A new module is a change request, not a draw on this reserve. Keep this block off the client quotation.</p>
            </CardBody>
          </Card>

          <div className="grid items-start gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Contingency" meta="Private" />
              <CardBody className="p-3">
                <p className="text-body-md">Risk reserve {formatMoney(advice.risk.reserve, money)} at {advice.contingency.percent}% of the risk base. Recommended price {formatMoney(targetValue, money)}.</p>
                <p className="mt-2 text-body-md text-text-muted">The reserve protects the quote against uncertainty inside the approved scope. It is not guaranteed profit and it is not shown to the client.</p>
              </CardBody>
            </Card>
            <Card>
              <CardHeader className="min-h-0 px-3 py-2" title="Profitability" meta="Private" />
              <CardBody className="grid gap-2 p-3 sm:grid-cols-2">
                <p className="text-body-md">Estimated cost <span className="font-semibold tabular-nums">{formatMoney(advice.profit.estimated_cost, money)}</span>{advice.profit.labor_estimated ? ' (labor estimated)' : ''}</p>
                <p className="text-body-md">Selling price <span className="font-semibold tabular-nums">{formatMoney(targetValue, money)}</span></p>
                <p className="text-body-md">Gross profit <span className="font-semibold tabular-nums">{formatMoney(targetValue - advice.profit.estimated_cost, money)}</span></p>
                <p className="text-body-md">Margin <span className="font-semibold tabular-nums">{targetValue > 0 ? Math.round(((targetValue - advice.profit.estimated_cost) / targetValue) * 100) : 0}%</span></p>
                <p className="text-body-md">Effective hourly <span className="font-semibold tabular-nums">{advice.hours > 0 ? formatMoney(targetValue / advice.hours, money) : '—'}</span></p>
                <p className="text-body-md">First-year value <span className="font-semibold tabular-nums">{formatMoney(targetValue + (advice.recurring ? 0 : maintenanceValue * 12), money)}</span></p>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader className="min-h-0 px-3 py-2" title="If the client negotiates" meta="Private" />
            <CardBody className="grid gap-3 p-3">
              <Field label={<WikiHint slug="budget-vs-price" label="Client says their budget is" />} hint="The responses trade scope or commitment for a lower number. They do not add a larger discount.">
                <Input inputMode="decimal" value={clientOffer} onChange={(event) => setClientOffer(event.target.value)} />
              </Field>
              {strategies.length === 0 ? (
                <p className="text-body-md text-text-muted">Enter a budget below {formatMoney(targetValue, money)} to see responses.</p>
              ) : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {strategies.map((strategy) => (
                    <div key={strategy.name} className="rounded-md border border-border p-3">
                      <p className="text-headline-md">{strategy.name}</p>
                      <p className="mt-1 text-base font-semibold tabular-nums">
                        {formatMoney(strategy.initial, money)}
                        {strategy.monthly > 0 ? ` + ${formatMoney(strategy.monthly, money)}/month` : ''}
                      </p>
                      <p className="mt-1 text-body-md text-text-muted">{strategy.impact}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              className="min-h-0 px-3 py-2"
              title="Quotation draft"
              meta="Client-facing"
              actions={can('billing.create') ? <Button size="sm" variant="primary" loading={saving} disabled={saving || !canCreate} onClick={() => void createProposal()}>Create proposal</Button> : undefined}
            />
            <CardBody className="space-y-3 p-3">
              <p className="text-body-md text-text-muted">This draft uses your edited prices. Internal cost, contingency, the negotiation floor, and profitability stay off it.</p>
              <div>
                <h3 className="text-headline-md">{title}</h3>
                <p className="mt-1 text-body-md">{scope}</p>
              </div>
              <p className="text-body-md"><strong>{advice.structure.name}.</strong> {advice.approach}</p>
              {advice.options.map((option, index) => {
                const edit = options[index]
                if (!edit) return null
                return (
                  <div key={option.key}>
                    <p className="text-headline-md">Option {option.key} — {option.name}</p>
                    <p className="text-base font-semibold tabular-nums">{formatMoney(amount(edit.initial), money)}</p>
                    {amount(edit.monthly) > 0 && <p className="text-body-md">{formatMoney(amount(edit.monthly), money)} per month{amount(edit.months) > 0 ? ` for ${amount(edit.months)} months` : ''}</p>}
                    {edit.phases.length > 1 && <p className="text-body-md">{edit.phases.map((phase, phaseIndex) => `Phase ${phaseIndex + 1} ${formatMoney(amount(phase), money)}`).join(' · ')}</p>}
                    <p className="text-body-md text-text-muted">{option.summary}</p>
                  </div>
                )
              })}
              <div>
                <p className="text-headline-md">Payment schedule</p>
                <ul className="mt-1 space-y-1 text-body-md">
                  {advice.payments.map((row, index) => (
                    <li key={row.label}>{paymentPercents[index] ?? row.percent}% — {row.label} — {formatMoney(paymentAmounts[index] ?? 0, money)}</li>
                  ))}
                </ul>
              </div>
              <p className="text-body-md">{advice.recurring ? `Recurring fee ${formatMoney(maintenanceValue, money)}.` : `Maintenance ${advice.maintenance.cadence}: ${formatMoney(maintenanceValue, money)} per month.`}</p>
              {discountValue > 0 && (
                <p className="text-body-md">
                  Standard {formatMoney(targetValue, money)}. Conditional price {formatMoney(finalPrice, money)}. {advice.discount.recommended ? advice.discount.reason : 'The lower price applies only in exchange for payment on signing or a 12-month support agreement.'}
                </p>
              )}
              <div>
                <p className="text-headline-md">Not included</p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-body-md">
                  {advice.exclusions.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            </CardBody>
          </Card>
        </div>
      )}
      </div>
    </QuotationFrame>
  )
}
