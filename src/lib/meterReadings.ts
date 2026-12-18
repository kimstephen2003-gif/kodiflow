import type { UnitMeterReading, UtilityType } from '../types/kodi'

export interface UnitMeterReadingRow {
  id: string
  user_id: string
  property_id: string | null
  unit_id: string
  billing_period: string
  utility_type: string | null
  previous_reading: number | string | null
  current_reading: number | string | null
  units_consumed: number | string | null
  rate_per_unit: number | string | null
  total_charge: number | string | null
  reading_date: string | null
  photo_storage_path: string | null
  photo_url: string | null
  notes: string | null
  applied_to_bill: boolean | null
  created_at: string | null
  updated_at: string | null
}

export const METER_READINGS_STORAGE_KEY = 'kodiflow.unit-meter-readings.v1'

function toNumber(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : Number(value ?? 0)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0
}

export function normalizeUtilityType(value: string | null | undefined): UtilityType {
  return value === 'electricity' ? 'electricity' : 'water'
}

export function unitMeterReadingFromRow(row: UnitMeterReadingRow): UnitMeterReading {
  return {
    id: row.id,
    userId: row.user_id,
    propertyId: row.property_id,
    unitId: row.unit_id,
    billingPeriod: row.billing_period,
    utilityType: normalizeUtilityType(row.utility_type),
    previousReading: toNumber(row.previous_reading),
    currentReading: toNumber(row.current_reading),
    unitsConsumed: toNumber(row.units_consumed),
    ratePerUnit: toNumber(row.rate_per_unit),
    totalCharge: toNumber(row.total_charge),
    readingDate: row.reading_date ?? new Date().toISOString().slice(0, 10),
    photoStoragePath: row.photo_storage_path ?? '',
    photoUrl: row.photo_url ?? '',
    notes: row.notes ?? '',
    appliedToBill: row.applied_to_bill === true,
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.created_at ?? new Date().toISOString(),
  }
}

export function meterReadingKey(
  unitId: string,
  billingPeriod: string,
  utilityType: UtilityType,
): string {
  return `${unitId}|${billingPeriod}|${utilityType}`
}

export function meterPhotoStoragePath(
  userId: string,
  unitId: string,
  billingPeriod: string,
  utilityType: UtilityType,
  extension: string,
): string {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

  return `${userId}/${unitId}/${billingPeriod}/${utilityType}/${id}.${extension}`
}

function isReadingLike(entry: unknown): entry is Partial<UnitMeterReading> {
  return Boolean(
    entry &&
      typeof entry === 'object' &&
      typeof (entry as UnitMeterReading).id === 'string' &&
      typeof (entry as UnitMeterReading).unitId === 'string',
  )
}

export function readStoredMeterReadings(): UnitMeterReading[] {
  if (typeof window === 'undefined') {
    return []
  }

  try {
    const raw = window.localStorage.getItem(METER_READINGS_STORAGE_KEY)

    if (!raw) {
      return []
    }

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.filter(isReadingLike).map((entry) => ({
      id: entry.id as string,
      userId: entry.userId ?? null,
      propertyId: entry.propertyId ?? null,
      unitId: entry.unitId as string,
      billingPeriod: entry.billingPeriod ?? '',
      utilityType: normalizeUtilityType(entry.utilityType),
      previousReading: toNumber(entry.previousReading ?? 0),
      currentReading: toNumber(entry.currentReading ?? 0),
      unitsConsumed: toNumber(entry.unitsConsumed ?? 0),
      ratePerUnit: toNumber(entry.ratePerUnit ?? 0),
      totalCharge: toNumber(entry.totalCharge ?? 0),
      readingDate: entry.readingDate ?? new Date().toISOString().slice(0, 10),
      photoStoragePath: entry.photoStoragePath ?? '',
      photoUrl: entry.photoUrl ?? '',
      notes: entry.notes ?? '',
      appliedToBill: entry.appliedToBill === true,
      createdAt: entry.createdAt ?? new Date().toISOString(),
      updatedAt: entry.updatedAt ?? new Date().toISOString(),
    }))
  } catch {
    return []
  }
}

export function persistStoredMeterReadings(
  readings: UnitMeterReading[],
): string | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    window.localStorage.setItem(METER_READINGS_STORAGE_KEY, JSON.stringify(readings))
    return null
  } catch {
    return 'Meter readings could not be saved locally. Storage is full: remove some meter photos and try again.'
  }
}
