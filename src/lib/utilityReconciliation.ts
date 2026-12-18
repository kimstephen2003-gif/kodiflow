import type { MasterUtilityBill, UnitBilling } from '../types/kodi'

/* ------------------------------------------------------------------ */
/* Supabase row mapping                                                */
/* ------------------------------------------------------------------ */

export interface MasterUtilityBillRow {
  id: string
  user_id: string
  property_name: string
  billing_period: string
  master_water_units: number | null
  master_water_cost: number | null
  master_kplc_units: number | null
  master_kplc_cost: number | null
  master_garbage_cost: number | null
  notes: string | null
  created_at: string | null
  updated_at: string | null
}

export function masterUtilityBillFromRow(row: MasterUtilityBillRow): MasterUtilityBill {
  return {
    id: row.id,
    userId: row.user_id,
    propertyName: row.property_name,
    billingPeriod: row.billing_period,
    masterWaterUnits: row.master_water_units ?? 0,
    masterWaterCost: row.master_water_cost ?? 0,
    masterKplcUnits: row.master_kplc_units ?? 0,
    masterKplcCost: row.master_kplc_cost ?? 0,
    masterGarbageCost: row.master_garbage_cost ?? 0,
    notes: row.notes ?? '',
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.created_at ?? new Date().toISOString(),
  }
}

/* ------------------------------------------------------------------ */
/* Reconciliation                                                      */
/* ------------------------------------------------------------------ */

export type UtilityLossLevel = 'balanced' | 'watch' | 'leak' | 'unknown'
export type UtilityLossTone = 'success' | 'warning' | 'danger' | 'neutral'

export interface UtilityLossStatus {
  level: UtilityLossLevel
  label: string
  tone: UtilityLossTone
}

export interface UtilityMasterInput {
  waterUnits: number
  waterCost: number
  kplcUnits: number
  kplcCost: number
  garbageCost: number
}

export interface UtilityUnitBreakdown {
  unitId: string
  unitNumber: string
  tenantName: string
  waterUnits: number
  kplcUnits: number
  waterCost: number
  kplcCost: number
  garbageCost: number
  totalCost: number
}

export interface UtilityReconciliationSummary {
  occupiedUnits: number
  master: UtilityMasterInput
  billedWaterUnits: number
  billedKplcUnits: number
  billedWaterCost: number
  billedKplcCost: number
  billedGarbageCost: number
  billedUtilityTotal: number
  masterUtilityTotal: number
  waterVarianceUnits: number
  kplcVarianceUnits: number
  waterLossPercent: number | null
  kplcLossPercent: number | null
  waterStatus: UtilityLossStatus
  kplcStatus: UtilityLossStatus
  overallStatus: UtilityLossStatus
  waterRecoveryGap: number
  kplcRecoveryGap: number
  garbageRecoveryGap: number
  totalRecoveryGap: number
  units: UtilityUnitBreakdown[]
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0
}

export function classifyUtilityLoss(lossPercent: number | null): UtilityLossStatus {
  if (lossPercent === null || !Number.isFinite(lossPercent)) {
    return { level: 'unknown', label: 'No master data', tone: 'neutral' }
  }

  const loss = Math.max(0, lossPercent)

  if (loss <= 5) {
    return { level: 'balanced', label: 'Balanced', tone: 'success' }
  }

  if (loss <= 12) {
    return { level: 'watch', label: 'Watch', tone: 'warning' }
  }

  return { level: 'leak', label: 'Leak / Check Meters', tone: 'danger' }
}

function lossPercent(masterValue: number, billedValue: number): number | null {
  if (!Number.isFinite(masterValue) || masterValue <= 0) {
    return null
  }

  return Math.round(((masterValue - billedValue) / masterValue) * 1000) / 10
}

function lineAmount(
  billing: UnitBilling,
  type: 'water' | 'electricity' | 'garbage',
): number {
  return billing.lineItems
    .filter((item) => item.type === type)
    .reduce((sum, item) => sum + item.amount, 0)
}

const LEVEL_SEVERITY: Record<UtilityLossLevel, number> = {
  unknown: 0,
  balanced: 1,
  watch: 2,
  leak: 3,
}

export function reconcileUtility(input: {
  billings: UnitBilling[]
  master: UtilityMasterInput
}): UtilityReconciliationSummary {
  const occupied = input.billings.filter((billing) => billing.unit.status === 'occupied')
  const units: UtilityUnitBreakdown[] = occupied.map((billing) => {
    const waterUnits = Math.max(
      0,
      billing.unit.waterMeterCurrent - billing.unit.waterMeterPrevious,
    )
    const kplcUnits = Math.max(
      0,
      billing.unit.electricityMeterCurrent - billing.unit.electricityMeterPrevious,
    )
    const waterCost = lineAmount(billing, 'water')
    const kplcCost = lineAmount(billing, 'electricity')
    const garbageCost = lineAmount(billing, 'garbage')

    return {
      unitId: billing.unit.id,
      unitNumber: billing.unit.unitNumber,
      tenantName: billing.unit.tenantName ?? 'Occupied unit',
      waterUnits,
      kplcUnits,
      waterCost,
      kplcCost,
      garbageCost,
      totalCost: round2(waterCost + kplcCost + garbageCost),
    }
  })
  const master: UtilityMasterInput = {
    waterUnits: finiteOrZero(input.master.waterUnits),
    waterCost: finiteOrZero(input.master.waterCost),
    kplcUnits: finiteOrZero(input.master.kplcUnits),
    kplcCost: finiteOrZero(input.master.kplcCost),
    garbageCost: finiteOrZero(input.master.garbageCost),
  }
  const billedWaterUnits = round2(units.reduce((sum, unit) => sum + unit.waterUnits, 0))
  const billedKplcUnits = round2(units.reduce((sum, unit) => sum + unit.kplcUnits, 0))
  const billedWaterCost = round2(units.reduce((sum, unit) => sum + unit.waterCost, 0))
  const billedKplcCost = round2(units.reduce((sum, unit) => sum + unit.kplcCost, 0))
  const billedGarbageCost = round2(units.reduce((sum, unit) => sum + unit.garbageCost, 0))
  const billedUtilityTotal = round2(billedWaterCost + billedKplcCost + billedGarbageCost)
  const masterUtilityTotal = round2(
    master.waterCost + master.kplcCost + master.garbageCost,
  )
  const waterVarianceUnits = round2(master.waterUnits - billedWaterUnits)
  const kplcVarianceUnits = round2(master.kplcUnits - billedKplcUnits)
  const waterLossPercent = lossPercent(master.waterUnits, billedWaterUnits)
  const kplcLossPercent = lossPercent(master.kplcUnits, billedKplcUnits)
  const waterStatus = classifyUtilityLoss(waterLossPercent)
  const kplcStatus = classifyUtilityLoss(kplcLossPercent)
  const overallStatus =
    LEVEL_SEVERITY[waterStatus.level] >= LEVEL_SEVERITY[kplcStatus.level]
      ? waterStatus
      : kplcStatus

  return {
    occupiedUnits: units.length,
    master,
    billedWaterUnits,
    billedKplcUnits,
    billedWaterCost,
    billedKplcCost,
    billedGarbageCost,
    billedUtilityTotal,
    masterUtilityTotal,
    waterVarianceUnits,
    kplcVarianceUnits,
    waterLossPercent,
    kplcLossPercent,
    waterStatus,
    kplcStatus,
    overallStatus,
    waterRecoveryGap: round2(master.waterCost - billedWaterCost),
    kplcRecoveryGap: round2(master.kplcCost - billedKplcCost),
    garbageRecoveryGap: round2(master.garbageCost - billedGarbageCost),
    totalRecoveryGap: round2(masterUtilityTotal - billedUtilityTotal),
    units,
  }
}

/* ------------------------------------------------------------------ */
/* CSV export                                                          */
/* ------------------------------------------------------------------ */

export interface UtilityReconciliationCsvMeta {
  propertyName: string
  period: string
  generatedAt: string
  tenantTotalsAvailable: boolean
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function buildUtilityReconciliationCsv(
  summary: UtilityReconciliationSummary,
  meta: UtilityReconciliationCsvMeta,
): string {
  const percent = (value: number | null): string =>
    value === null ? 'n/a' : `${value}%`
  const rows: (string | number)[][] = [
    ['KodiFlow Utility Leakage & Recovery Reconciliation'],
    ['Building', meta.propertyName],
    ['Billing Period', meta.period],
    ['Generated', meta.generatedAt],
    ...(meta.tenantTotalsAvailable
      ? []
      : [
          [
            'Note',
            'Tenant sub-meter totals are only available for the current billing cycle.',
          ],
        ]),
    [],
    ['Metric', 'Master', 'Billed to Tenants', 'Variance', 'Loss %', 'Status'],
    [
      'Water (m3)',
      summary.master.waterUnits,
      summary.billedWaterUnits,
      summary.waterVarianceUnits,
      percent(summary.waterLossPercent),
      summary.waterStatus.label,
    ],
    [
      'KPLC (kWh)',
      summary.master.kplcUnits,
      summary.billedKplcUnits,
      summary.kplcVarianceUnits,
      percent(summary.kplcLossPercent),
      summary.kplcStatus.label,
    ],
    [
      'Water Cost (KES)',
      summary.master.waterCost,
      summary.billedWaterCost,
      summary.waterRecoveryGap,
      '',
      '',
    ],
    [
      'KPLC Cost (KES)',
      summary.master.kplcCost,
      summary.billedKplcCost,
      summary.kplcRecoveryGap,
      '',
      '',
    ],
    [
      'Garbage Cost (KES)',
      summary.master.garbageCost,
      summary.billedGarbageCost,
      summary.garbageRecoveryGap,
      '',
      '',
    ],
    [
      'Total Utility Cost (KES)',
      summary.masterUtilityTotal,
      summary.billedUtilityTotal,
      summary.totalRecoveryGap,
      '',
      '',
    ],
    [],
    [
      'Recovery Gap',
      summary.totalRecoveryGap > 0
        ? 'Under-recovered: unbilled leakage or common-area subsidy'
        : summary.totalRecoveryGap < 0
          ? 'Full recovery with surplus'
          : 'Full recovery',
    ],
    [],
    [
      'Unit',
      'Tenant',
      'Water m3',
      'KPLC kWh',
      'Water KES',
      'KPLC KES',
      'Garbage KES',
      'Total KES',
    ],
    ...summary.units.map((unit) => [
      unit.unitNumber,
      unit.tenantName,
      unit.waterUnits,
      unit.kplcUnits,
      unit.waterCost,
      unit.kplcCost,
      unit.garbageCost,
      unit.totalCost,
    ]),
  ]

  return rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n')
}
