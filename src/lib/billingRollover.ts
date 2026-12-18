import { buildUnitBilling } from './billing'
import type {
  BillingRollover,
  MonthEndRolloverBuildingPreview,
  MonthEndRolloverPreview,
  Payment,
  Workspace,
} from '../types/kodi'

/* ------------------------------------------------------------------ */
/* Supabase row mapping                                                */
/* ------------------------------------------------------------------ */

export interface BillingRolloverRow {
  id: string
  user_id: string
  billing_period: string
  units_rolled: number | null
  total_arrears_carried: number | null
  ran_at: string | null
}

export function billingRolloverFromRow(row: BillingRolloverRow): BillingRollover {
  return {
    id: row.id,
    userId: row.user_id,
    billingPeriod: row.billing_period,
    unitsRolled: row.units_rolled ?? 0,
    totalArrearsCarried: row.total_arrears_carried ?? 0,
    ranAt: row.ran_at ?? new Date().toISOString(),
  }
}

/* ------------------------------------------------------------------ */
/* Dry-run preview                                                     */
/* ------------------------------------------------------------------ */

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function billingPeriodLabel(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period)

  if (!match) {
    return period || 'Not set'
  }

  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1)

  return date.toLocaleDateString('en-KE', { month: 'long', year: 'numeric' })
}

// Mirrors the rollover applied by the context: every occupied unit in a
// building that is behind the target period carries its balance due forward
// (Prior Arrears + Current Month Unpaid, net of opening credits).
export function buildMonthEndRolloverPreview(input: {
  workspaces: Workspace[]
  payments: Payment[]
  openingArrears: Record<string, number>
  targetPeriod: string
}): MonthEndRolloverPreview {
  const buildings: MonthEndRolloverBuildingPreview[] = []

  for (const workspace of input.workspaces) {
    for (const property of workspace.properties) {
      if ((property.currentBillingPeriod || '') >= input.targetPeriod) {
        continue
      }

      let occupiedUnits = 0
      let arrears = 0
      let credits = 0

      for (const unit of property.units) {
        if (unit.status !== 'occupied') {
          continue
        }

        const billing = buildUnitBilling(
          unit,
          property,
          input.payments,
          input.openingArrears,
        )
        const openingCredit = Math.max(0, -(unit.openingBalance ?? 0))

        occupiedUnits += 1
        arrears += billing.balanceDue
        credits += Math.max(
          0,
          billing.totalPaid + openingCredit - billing.totalBilled,
        )
      }

      buildings.push({
        propertyId: property.id,
        propertyName: property.name,
        activePeriod: property.currentBillingPeriod || '',
        occupiedUnits,
        arrearsCarryingForward: round2(arrears),
        tenantCredits: round2(credits),
      })
    }
  }

  return {
    targetPeriod: input.targetPeriod,
    buildings,
    occupiedUnits: buildings.reduce((sum, building) => sum + building.occupiedUnits, 0),
    totalArrearsCarryingForward: round2(
      buildings.reduce((sum, building) => sum + building.arrearsCarryingForward, 0),
    ),
    totalTenantCredits: round2(
      buildings.reduce((sum, building) => sum + building.tenantCredits, 0),
    ),
  }
}
