import type {
  Expense,
  InvoiceLineItem,
  InvoiceStatus,
  Payment,
  Property,
  PropertyBilling,
  PropertyMetrics,
  Unit,
  UnitBilling,
} from '../types/kodi'

function makeLineItem(
  unit: Unit,
  type: InvoiceLineItem['type'],
  description: string,
  amount: number,
  quantity: number | null = null,
  rate: number | null = null,
): InvoiceLineItem {
  return {
    id: `${unit.id}-${type}`,
    type,
    description,
    amount: Math.max(0, Math.round(amount)),
    quantity,
    rate,
  }
}

function consumption(previous: number, current: number): number {
  return Math.max(0, current - previous)
}

export function billingCycleStartedAtMs(property: Property): number | null {
  if (!property.billingCycleStartedAt) {
    return null
  }

  const startedAt = new Date(property.billingCycleStartedAt).getTime()
  return Number.isFinite(startedAt) ? startedAt : null
}

export function isPaymentInCycle(property: Property, payment: Payment): boolean {
  const startedAt = billingCycleStartedAtMs(property)

  if (startedAt === null) {
    return true
  }

  const paidAt = new Date(payment.date).getTime()
  return Number.isFinite(paidAt) ? paidAt >= startedAt : true
}

function resolveStatus(
  totalBilled: number,
  totalPaid: number,
  arrears: number,
): InvoiceStatus {
  const balance = Math.max(0, totalBilled - totalPaid)

  if (balance === 0) {
    return 'Paid'
  }

  if (arrears > 0) {
    return 'Overdue'
  }

  return totalPaid > 0 ? 'Partial' : 'Unpaid'
}

// A payment can reach local state twice: once optimistically when the tenant
// submits the STK push, then again when the unit's payments are re-read from
// Supabase. Count each payment id (and M-Pesa receipt code) only once.
function dedupePayments(payments: Payment[]): Payment[] {
  const seenIds = new Set<string>()
  const seenReferences = new Set<string>()
  const unique: Payment[] = []

  for (const payment of payments) {
    const reference = payment.reference.trim().toLowerCase()

    if (seenIds.has(payment.id) || (reference !== '' && seenReferences.has(reference))) {
      continue
    }

    seenIds.add(payment.id)

    if (reference !== '') {
      seenReferences.add(reference)
    }

    unique.push(payment)
  }

  return unique
}

export function buildUnitBilling(
  unit: Unit,
  property: Property,
  payments: Payment[],
  openingArrears: Record<string, number>,
): UnitBilling {
  const unitPayments = dedupePayments(
    payments.filter(
      (payment) => payment.unitId === unit.id && isPaymentInCycle(property, payment),
    ),
  )
  const totalPaid = unitPayments.reduce((sum, payment) => sum + payment.amount, 0)
  const lastPayment =
    [...unitPayments].sort((a, b) => {
      const dateDifference = new Date(b.date).getTime() - new Date(a.date).getTime()
      return dateDifference === 0 ? b.id.localeCompare(a.id) : dateDifference
    })[0] ?? null

  if (unit.status !== 'occupied') {
    return {
      unit,
      propertyId: property.id,
      lineItems: [],
      totalBilled: 0,
      totalPaid,
      balanceDue: Math.max(0, -totalPaid),
      status: totalPaid > 0 ? resolveStatus(0, totalPaid, 0) : 'Paid',
      lastPayment,
    }
  }

  const lineItems: InvoiceLineItem[] = [
    makeLineItem(unit, 'rent', 'Monthly rent', unit.rentAmount),
  ]

  const waterConsumption = consumption(unit.waterMeterPrevious, unit.waterMeterCurrent)
  if (waterConsumption > 0) {
    lineItems.push(
      makeLineItem(
        unit,
        'water',
        `Water — ${waterConsumption} m³`,
        waterConsumption * property.waterRatePerCubicMeter,
        waterConsumption,
        property.waterRatePerCubicMeter,
      ),
    )
  }

  if (property.electricityBillingMode === 'metered' && property.electricityRatePerKwh !== null) {
    const electricityConsumption = consumption(
      unit.electricityMeterPrevious,
      unit.electricityMeterCurrent,
    )

    if (electricityConsumption > 0) {
      lineItems.push(
        makeLineItem(
          unit,
          'electricity',
          `Electricity — ${electricityConsumption} kWh`,
          electricityConsumption * property.electricityRatePerKwh,
          electricityConsumption,
          property.electricityRatePerKwh,
        ),
      )
    }
  }

  if (property.electricityBillingMode === 'fixed' && property.fixedElectricityFee !== null) {
    lineItems.push(
      makeLineItem(
        unit,
        'electricity',
        'Electricity — fixed monthly',
        property.fixedElectricityFee,
        null,
        property.fixedElectricityFee,
      ),
    )
  }

  if (property.garbageFeeMonthly > 0) {
    lineItems.push(
      makeLineItem(
        unit,
        'garbage',
        'Garbage collection',
        property.garbageFeeMonthly,
        null,
        property.garbageFeeMonthly,
      ),
    )
  }

  for (const charge of property.customRecurringCharges ?? []) {
    if (!Number.isFinite(charge.amount) || charge.amount <= 0) {
      continue
    }

    lineItems.push({
      ...makeLineItem(unit, 'custom', charge.label || 'Recurring charge', charge.amount),
      id: `${unit.id}-custom-${charge.id}`,
    })
  }

  const openingBalance = unit.openingBalance ?? 0
  const arrears =
    (openingArrears[unit.id] ?? 0) + unit.arrears + Math.max(0, openingBalance)
  if (arrears > 0) {
    lineItems.push(makeLineItem(unit, 'arrears', 'Arrears carried forward', arrears))
  }

  const openingCredit = Math.max(0, -openingBalance)
  const totalBilled = lineItems.reduce((sum, item) => sum + item.amount, 0)

  return {
    unit,
    propertyId: property.id,
    lineItems,
    totalBilled,
    totalPaid,
    balanceDue: Math.max(0, totalBilled - totalPaid - openingCredit),
    status: resolveStatus(totalBilled, totalPaid + openingCredit, arrears),
    lastPayment,
  }
}

function buildMetrics(
  property: Property,
  units: UnitBilling[],
  expenses: Expense[],
): PropertyMetrics {
  const propertyExpenses = expenses.filter((expense) => expense.propertyId === property.id)
  const totalCollected = units.reduce((sum, unit) => sum + unit.totalPaid, 0)
  const totalExpenses = propertyExpenses.reduce((sum, expense) => sum + expense.amount, 0)
  const totalUnits = property.units.length
  const occupiedUnits = property.units.filter((unit) => unit.status === 'occupied').length

  return {
    grossExpected: units.reduce((sum, unit) => sum + unit.totalBilled, 0),
    totalCollected,
    totalArrears: units.reduce((sum, unit) => sum + unit.balanceDue, 0),
    totalExpenses,
    netOperatingIncome: totalCollected - totalExpenses,
    bulkKplcPaid: propertyExpenses
      .filter((expense) => expense.category === 'utilities')
      .reduce((sum, expense) => sum + expense.amount, 0),
    tenantElecBilled: units.reduce(
      (sum, unit) =>
        sum +
        unit.lineItems
          .filter((item) => item.type === 'electricity')
          .reduce((lineSum, item) => lineSum + item.amount, 0),
      0,
    ),
    waterRevenue: units.reduce(
      (sum, unit) =>
        sum +
        unit.lineItems
          .filter((item) => item.type === 'water')
          .reduce((lineSum, item) => lineSum + item.amount, 0),
      0,
    ),
    occupiedUnits,
    totalUnits,
    occupancy: totalUnits === 0 ? 0 : Math.round((occupiedUnits / totalUnits) * 100),
  }
}

export function buildPropertyBilling(
  property: Property,
  payments: Payment[],
  expenses: Expense[],
  openingArrears: Record<string, number>,
): PropertyBilling {
  const units = property.units.map((unit) =>
    buildUnitBilling(unit, property, payments, openingArrears),
  )

  return {
    property,
    units,
    metrics: buildMetrics(property, units, expenses),
  }
}
