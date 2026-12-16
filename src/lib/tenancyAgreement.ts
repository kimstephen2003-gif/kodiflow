import { formatDate, formatKes, formatNumber } from './format'
import {
  MOVE_IN_CHECKLIST_LABELS,
  type MoveInConditionStatus,
  type Property,
  type TenancyAgreement,
  type TenancyChecklistItem,
  type Unit,
  type Workspace,
} from '../types/kodi'

export const DEFAULT_TENANCY_CLAUSES: string[] = [
  'Rent is due on or before the 5th day of each month. Late rent may attract the penalty set out by the landlord.',
  'Either party may terminate this tenancy by giving one (1) month of written notice to the other party.',
  'The security deposit is refundable on handover, less any unpaid rent, outstanding utility balances, or damages beyond fair wear and tear.',
  'Water and electricity are sub-metered. The tenant is responsible for paying for their metered consumption at the rates stated in this agreement.',
  'The tenant shall not sublet the premises, or any part of it, without the prior written consent of the landlord.',
]

export function defaultChecklist(): TenancyChecklistItem[] {
  return MOVE_IN_CHECKLIST_LABELS.map((item) => ({
    key: item.key,
    label: item.label,
    status: 'good' as MoveInConditionStatus,
    notes: '',
  }))
}

export function utilityTerms(property: Property): {
  waterTerms: string
  electricityTerms: string
  garbageTerms: string
} {
  const electricityTerms =
    property.electricityBillingMode === 'direct_token'
      ? 'The tenant purchases KPLC prepaid tokens directly. The landlord does not bill electricity.'
      : property.electricityBillingMode === 'fixed'
        ? `Electricity is charged at a flat monthly fee of ${formatKes(property.fixedElectricityFee ?? 0)}.`
        : `KPLC electricity is sub-metered at ${formatKes(property.electricityRatePerKwh ?? 0)}/kWh and billed monthly on metered consumption.`

  return {
    waterTerms: `Water is sub-metered at ${formatKes(property.waterRatePerCubicMeter)}/m³ and billed monthly on metered consumption.`,
    electricityTerms,
    garbageTerms: `Garbage collection is charged at ${formatKes(property.garbageFeeMonthly)} per month.`,
  }
}

export function buildTenancyDraft(
  unit: Unit,
  property: Property,
  workspace: Workspace,
): TenancyAgreement {
  const now = new Date().toISOString()
  const terms = utilityTerms(property)

  return {
    id: `preview-${unit.id}`,
    unitId: unit.id,
    propertyId: property.id,
    userId: null,
    propertyName: property.name,
    unitLabel: unit.unitNumber,
    landlordName: workspace.ownerName || workspace.name,
    tenantName: unit.tenantName ?? '',
    tenantPhone: unit.tenantPhone ?? '',
    leaseStartDate: unit.moveInDate ?? now.slice(0, 10),
    leaseType: '12-months',
    noticePeriodDays: 30,
    monthlyRent: unit.rentAmount,
    securityDeposit: unit.securityDepositHeld || unit.depositAmount,
    waterTerms: terms.waterTerms,
    electricityTerms: terms.electricityTerms,
    garbageTerms: terms.garbageTerms,
    clauses: [...DEFAULT_TENANCY_CLAUSES],
    checklist: defaultChecklist(),
    openingWaterReading: unit.waterMeterCurrent,
    openingElectricityReading: unit.electricityMeterCurrent,
    status: 'draft',
    signatureName: null,
    tenantIdNumber: null,
    signedAt: null,
    createdAt: now,
    updatedAt: now,
  }
}

export function tenancyStatusLabel(agreement: TenancyAgreement): string {
  if (agreement.status === 'signed') {
    return 'Signed'
  }

  if (agreement.status === 'pending_signature') {
    return 'Awaiting Signature'
  }

  return 'Draft'
}

export function tenancyAgreementFileName(agreement: TenancyAgreement): string {
  const unit = agreement.unitLabel.replace(/[^a-zA-Z0-9._-]+/g, '-') || 'unit'
  const stamp = agreement.id.replace(/[^a-zA-Z0-9._-]+/g, '').slice(0, 12) || 'agreement'
  return `KodiFlow-Tenancy-Agreement-${unit}-${stamp}.pdf`
}

/* ------------------------------------------------------------------ */
/* Supabase row mapping                                                */
/* ------------------------------------------------------------------ */

export interface TenancyAgreementRow {
  id: string
  user_id: string | null
  property_id: string | null
  unit_id: string
  property_name: string | null
  unit_label: string | null
  landlord_name: string | null
  tenant_name: string | null
  tenant_phone: string | null
  lease_start_date: string | null
  lease_type: string | null
  notice_period_days: number | null
  monthly_rent: number | null
  security_deposit: number | null
  water_terms: string | null
  electricity_terms: string | null
  garbage_terms: string | null
  clauses: unknown
  checklist: unknown
  opening_water_reading: number | null
  opening_electricity_reading: number | null
  status: string | null
  signature_name: string | null
  tenant_id_number: string | null
  signed_at: string | null
  created_at: string | null
  updated_at: string | null
}

const MOVE_IN_STATUSES = ['good', 'minor_wear', 'needs_repair'] as const

function normalizeChecklist(value: unknown): TenancyChecklistItem[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') {
      return []
    }

    const record = entry as Record<string, unknown>
    const key = typeof record.key === 'string' ? record.key : ''
    const label = typeof record.label === 'string' ? record.label : ''

    if (!key || !label) {
      return []
    }

    const status = MOVE_IN_STATUSES.includes(
      record.status as (typeof MOVE_IN_STATUSES)[number],
    )
      ? (record.status as TenancyChecklistItem['status'])
      : 'good'

    return [
      {
        key,
        label,
        status,
        notes: typeof record.notes === 'string' ? record.notes : '',
      },
    ]
  })
}

function normalizeClauses(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
    : []
}

export function tenancyAgreementFromRow(row: TenancyAgreementRow): TenancyAgreement {
  const status =
    row.status === 'signed' ? 'signed' : row.status === 'draft' ? 'draft' : 'pending_signature'

  return {
    id: row.id,
    unitId: row.unit_id,
    propertyId: row.property_id ?? '',
    userId: row.user_id,
    propertyName: row.property_name ?? '',
    unitLabel: row.unit_label ?? '',
    landlordName: row.landlord_name ?? '',
    tenantName: row.tenant_name ?? '',
    tenantPhone: row.tenant_phone ?? '',
    leaseStartDate: row.lease_start_date ?? '',
    leaseType: row.lease_type === 'month-to-month' ? 'month-to-month' : '12-months',
    noticePeriodDays: row.notice_period_days ?? 30,
    monthlyRent: row.monthly_rent ?? 0,
    securityDeposit: row.security_deposit ?? 0,
    waterTerms: row.water_terms ?? '',
    electricityTerms: row.electricity_terms ?? '',
    garbageTerms: row.garbage_terms ?? '',
    clauses: normalizeClauses(row.clauses),
    checklist: normalizeChecklist(row.checklist),
    openingWaterReading: row.opening_water_reading ?? 0,
    openingElectricityReading: row.opening_electricity_reading ?? 0,
    status,
    signatureName: row.signature_name,
    tenantIdNumber: row.tenant_id_number,
    signedAt: row.signed_at,
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.created_at ?? new Date().toISOString(),
  }
}

// Columns an anonymous tenant may read: everything except tenant_id_number,
// which is protected by column-level grants in the tenancy migration.
export const TENANT_PORTAL_AGREEMENT_COLUMNS = [
  'id',
  'property_id',
  'unit_id',
  'property_name',
  'unit_label',
  'landlord_name',
  'tenant_name',
  'tenant_phone',
  'lease_start_date',
  'lease_type',
  'notice_period_days',
  'monthly_rent',
  'security_deposit',
  'water_terms',
  'electricity_terms',
  'garbage_terms',
  'clauses',
  'checklist',
  'opening_water_reading',
  'opening_electricity_reading',
  'status',
  'signature_name',
  'signed_at',
  'created_at',
  'updated_at',
].join(', ')

/* ------------------------------------------------------------------ */
/* PDF export                                                          */
/* ------------------------------------------------------------------ */

const PAGE_WIDTH = 210
const PAGE_HEIGHT = 297
const MARGIN = 14
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2
const BOTTOM_LIMIT = PAGE_HEIGHT - 18

export async function downloadTenancyAgreementPdf(
  agreement: TenancyAgreement,
  propertyAddress?: string,
): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  let y = MARGIN + 4

  const setInk = (size = 9, style: 'normal' | 'bold' | 'italic' = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(0, 0, 0)
  }

  const ensure = (height: number) => {
    if (y + height > BOTTOM_LIMIT) {
      doc.addPage()
      y = MARGIN + 4
    }
  }

  const write = (
    text: string,
    options: { size?: number; style?: 'normal' | 'bold' | 'italic'; indent?: number; gap?: number; width?: number } = {},
  ) => {
    const { size = 9, style = 'normal', indent = 0, gap = 2, width = CONTENT_WIDTH - indent } = options
    setInk(size, style)
    const lines = doc.splitTextToSize(text, width) as string[]
    const lineHeight = size * 0.42

    for (const line of lines) {
      ensure(lineHeight)
      doc.text(line, MARGIN + indent, y)
      y += lineHeight
    }

    y += gap
  }

  const section = (title: string) => {
    ensure(12)
    y += 2
    setInk(10, 'bold')
    doc.text(title.toUpperCase(), MARGIN, y)
    y += 2
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y)
    y += 4
  }

  const kvs = (rows: [string, string][]) => {
    for (const [label, value] of rows) {
      setInk(9, 'bold')
      const labelLines = doc.splitTextToSize(`${label}:`, 52) as string[]
      setInk(9)
      const valueLines = doc.splitTextToSize(value || '—', CONTENT_WIDTH - 56) as string[]
      const lineCount = Math.max(labelLines.length, valueLines.length)
      ensure(lineCount * 4.2)

      for (let index = 0; index < lineCount; index += 1) {
        if (labelLines[index]) {
          setInk(9, 'bold')
          doc.text(labelLines[index], MARGIN, y)
        }

        if (valueLines[index]) {
          setInk(9)
          doc.text(valueLines[index], MARGIN + 56, y)
        }

        y += 4.2
      }
    }

    y += 1.5
  }

  // Header
  setInk(15, 'bold')
  doc.text('RESIDENTIAL TENANCY AGREEMENT', MARGIN, y)
  y += 6
  setInk(8)
  doc.text('KodiFlow · Digital tenancy record · Kenya', MARGIN, y)
  setInk(8, 'bold')
  doc.text(
    `${agreement.status === 'signed' ? 'SIGNED' : 'AWAITING SIGNATURE'} · ${agreement.id.slice(0, 14)}`,
    PAGE_WIDTH - MARGIN,
    y,
    { align: 'right' },
  )
  y += 3
  doc.setLineWidth(0.6)
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y)
  y += 6

  section('1. Parties & premises')
  kvs([
    ['Landlord', agreement.landlordName || '—'],
    ['Tenant', agreement.tenantName || 'Tenant to be confirmed'],
    [
      'Premises',
      `Unit ${agreement.unitLabel || '—'}, ${agreement.propertyName || 'Property'}${
        propertyAddress ? `, ${propertyAddress}` : ''
      }`,
    ],
    ['Tenant phone', agreement.tenantPhone || '—'],
  ])

  section('2. Lease terms')
  kvs([
    ['Lease start', formatDate(agreement.leaseStartDate)],
    [
      'Lease type',
      agreement.leaseType === '12-months' ? '12 Months Fixed' : 'Month-to-Month',
    ],
    ['Notice period', `${agreement.noticePeriodDays} days`],
    ['Monthly rent', formatKes(agreement.monthlyRent)],
    ['Security deposit', formatKes(agreement.securityDeposit)],
    ['Water', agreement.waterTerms || 'Sub-metered, billed monthly'],
    ['Electricity / KPLC', agreement.electricityTerms || 'Sub-metered, billed monthly'],
    ['Garbage', agreement.garbageTerms || 'Billed monthly'],
    ['Opening water meter', `${formatNumber(agreement.openingWaterReading)} m³`],
    ['Opening KPLC meter', `${formatNumber(agreement.openingElectricityReading)} kWh`],
  ])

  section('3. Tenancy clauses')
  agreement.clauses.forEach((clause, index) => {
    write(`${index + 1}. ${clause}`, { indent: 0, gap: 1.6 })
  })

  section('4. Move-in condition checklist')
  setInk(8, 'bold')
  ensure(4)
  doc.text('ITEM', MARGIN, y)
  doc.text('CONDITION', MARGIN + 78, y)
  doc.text('NOTES', MARGIN + 112, y)
  y += 1.5
  doc.setLineWidth(0.4)
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y)
  y += 4

  const conditionLabels: Record<MoveInConditionStatus, string> = {
    good: 'Good',
    minor_wear: 'Minor Wear',
    needs_repair: 'Needs Repair',
  }

  for (const item of agreement.checklist) {
    setInk(9)
    const itemLines = doc.splitTextToSize(item.label, 74) as string[]
    const noteLines = doc.splitTextToSize(item.notes || '—', CONTENT_WIDTH - 112) as string[]
    const rowLines = Math.max(itemLines.length, noteLines.length, 1)
    ensure(rowLines * 4.2 + 1)

    itemLines.forEach((line, index) => doc.text(line, MARGIN, y + index * 4.2))
    setInk(9, 'bold')
    doc.text(conditionLabels[item.status], MARGIN + 78, y)
    setInk(9)
    noteLines.forEach((line, index) => doc.text(line, MARGIN + 112, y + index * 4.2))
    y += rowLines * 4.2
    doc.setDrawColor(160, 160, 160)
    doc.setLineWidth(0.15)
    doc.line(MARGIN, y - 1.4, PAGE_WIDTH - MARGIN, y - 1.4)
    y += 1.2
  }

  section('5. Signatures')
  setInk(9, 'bold')
  ensure(24)
  doc.text('Landlord', MARGIN, y)
  doc.text('Tenant', PAGE_WIDTH / 2 + 4, y)
  y += 4
  setInk(9)
  doc.text(agreement.landlordName || '________________________', MARGIN, y)
  doc.text(
    agreement.signatureName || 'Pending tenant signature',
    PAGE_WIDTH / 2 + 4,
    y,
  )
  y += 6
  doc.setDrawColor(0, 0, 0)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, y, MARGIN + 78, y)
  doc.line(PAGE_WIDTH / 2 + 4, y, PAGE_WIDTH / 2 + 82, y)
  y += 4
  setInk(8)
  doc.text('Signature', MARGIN, y)
  doc.text('Signature', PAGE_WIDTH / 2 + 4, y)
  y += 4.6
  setInk(8)
  doc.text(`Date: ${formatDate(new Date().toISOString())}`, MARGIN, y)
  doc.text(
    agreement.signedAt
      ? `Date: ${formatDate(agreement.signedAt)}`
      : 'Date: ____________________',
    PAGE_WIDTH / 2 + 4,
    y,
  )
  y += 6
  setInk(8)
  if (agreement.tenantIdNumber) {
    doc.text(`Tenant National ID: ${agreement.tenantIdNumber}`, MARGIN, y)
    y += 4
  }
  write(
    agreement.signedAt
      ? `Digitally signed by the tenant on ${new Date(agreement.signedAt).toLocaleString('en-KE')} through the KodiFlow tenant portal.`
      : 'This agreement is pending the tenant signature in the KodiFlow tenant portal.',
    { size: 8, style: 'italic', gap: 0 },
  )

  const pageCount = doc.getNumberOfPages()

  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page)
    setInk(7)
    doc.text(
      `KodiFlow · Tenancy Agreement · Unit ${agreement.unitLabel} · Page ${page} of ${pageCount}`,
      MARGIN,
      PAGE_HEIGHT - 8,
    )
  }

  doc.save(tenancyAgreementFileName(agreement))
}
