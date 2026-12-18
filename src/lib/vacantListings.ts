import type {
  BillingMode,
  PublicVacantUnit,
  RentalApplication,
  RentalApplicationStatus,
  Workspace,
} from '../types/kodi'

const BILLING_MODES: BillingMode[] = ['metered', 'fixed', 'direct_token']
const APPLICATION_STATUSES: RentalApplicationStatus[] = [
  'pending',
  'approved',
  'declined',
]

function normalizeBillingMode(value: string | null): BillingMode {
  return BILLING_MODES.includes(value as BillingMode) ? (value as BillingMode) : 'metered'
}

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/* ------------------------------------------------------------------ */
/* Public vacant units                                                 */
/* ------------------------------------------------------------------ */

export interface PublicVacantUnitRow {
  unit_id: string
  user_id: string | null
  property_name: string | null
  unit_label: string | null
  unit_type: string | null
  floor: number | null
  monthly_rent: number | null
  deposit: number | null
  water_rate: number | null
  electricity_rate: number | null
  electricity_billing_mode: string | null
  fixed_electricity_fee: number | null
  garbage_fee: number | null
}

export function publicVacantUnitFromRow(row: PublicVacantUnitRow): PublicVacantUnit {
  return {
    unitId: row.unit_id,
    userId: row.user_id,
    propertyName: row.property_name ?? 'KodiFlow Property',
    unitLabel: row.unit_label ?? 'Unit',
    unitType: row.unit_type ?? 'Unit',
    floor: toNumber(row.floor, 1),
    monthlyRent: toNumber(row.monthly_rent),
    deposit: toNumber(row.deposit),
    waterRate: toNumber(row.water_rate),
    electricityRate: toNumber(row.electricity_rate),
    electricityBillingMode: normalizeBillingMode(row.electricity_billing_mode),
    fixedElectricityFee: toNumber(row.fixed_electricity_fee),
    garbageFee: toNumber(row.garbage_fee),
  }
}

// Demo Mode preview: derive listings from the local workspace portfolio
// without touching Supabase.
export function buildDemoVacantUnits(workspaces: Workspace[]): PublicVacantUnit[] {
  return workspaces.flatMap((workspace) =>
    workspace.properties.flatMap((property) =>
      property.units
        .filter((unit) => unit.status === 'vacant')
        .map((unit) => ({
          unitId: unit.id,
          userId: workspace.id,
          propertyName: property.name,
          unitLabel: unit.unitNumber,
          unitType: unit.type,
          floor: unit.floor,
          monthlyRent: unit.rentAmount,
          deposit: Math.max(unit.depositAmount, unit.securityDepositHeld),
          waterRate: property.waterRatePerCubicMeter,
          electricityRate: property.electricityRatePerKwh ?? 0,
          electricityBillingMode: property.electricityBillingMode,
          fixedElectricityFee: property.fixedElectricityFee ?? 0,
          garbageFee: property.garbageFeeMonthly,
        })),
    ),
  )
}

/* ------------------------------------------------------------------ */
/* Rental applications                                                 */
/* ------------------------------------------------------------------ */

export interface RentalApplicationRow {
  id: string
  unit_id: string
  user_id: string
  property_name: string | null
  unit_label: string | null
  applicant_name: string | null
  applicant_phone: string | null
  applicant_email: string | null
  id_number: string | null
  occupation: string | null
  preferred_move_in: string | null
  occupants: number | null
  notes: string | null
  status: string | null
  created_at: string | null
  updated_at: string | null
}

export function normalizeRentalApplicationStatus(
  value: string | null,
): RentalApplicationStatus {
  return APPLICATION_STATUSES.includes(value as RentalApplicationStatus)
    ? (value as RentalApplicationStatus)
    : 'pending'
}

export function rentalApplicationFromRow(row: RentalApplicationRow): RentalApplication {
  return {
    id: row.id,
    unitId: row.unit_id,
    userId: row.user_id,
    propertyName: row.property_name ?? '',
    unitLabel: row.unit_label ?? '',
    applicantName: row.applicant_name ?? '',
    applicantPhone: row.applicant_phone ?? '',
    applicantEmail: row.applicant_email ?? '',
    idNumber: row.id_number ?? '',
    occupation: row.occupation ?? '',
    preferredMoveIn: row.preferred_move_in,
    occupants: row.occupants ?? 1,
    notes: row.notes ?? '',
    status: normalizeRentalApplicationStatus(row.status),
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.created_at ?? new Date().toISOString(),
  }
}
