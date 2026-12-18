import { formatDate, formatKes, formatNumber } from './format'
import { defaultChecklist } from './tenancyAgreement'
import {
  MOVE_IN_CONDITION_LABELS,
  type MoveInConditionStatus,
  type MoveOutChecklistItem,
  type MoveOutSettlement,
  type MoveOutSettlementStatus,
  type TenancyChecklistItem,
} from '../types/kodi'

/* ------------------------------------------------------------------ */
/* Checklist, totals and row mapping                                   */
/* ------------------------------------------------------------------ */

const CONDITION_STATUSES = ['good', 'minor_wear', 'needs_repair'] as const

function normalizeCondition(value: unknown): MoveInConditionStatus {
  return CONDITION_STATUSES.includes(value as (typeof CONDITION_STATUSES)[number])
    ? (value as MoveInConditionStatus)
    : 'good'
}

export function roundSettlementMoney(value: number): number {
  return Math.round(value * 100) / 100
}

// A move-out checklist starts from the signed move-in checklist so every item
// is rated side by side. Without an agreement the standard move-in items are
// used.
export function buildMoveOutChecklist(
  moveIn: TenancyChecklistItem[] | null | undefined,
): MoveOutChecklistItem[] {
  const source =
    moveIn && moveIn.length > 0
      ? moveIn
      : defaultChecklist().map((item) => ({ ...item, status: 'good' as const }))

  return source.map((item) => ({
    key: item.key,
    label: item.label,
    moveInStatus: item.status,
    moveInNotes: item.notes,
    moveOutStatus: 'good',
    moveOutNotes: '',
  }))
}

// Refresh the move-in side from the live agreement without losing the
// landlord's move-out ratings or notes.
export function mergeMoveOutChecklist(
  current: MoveOutChecklistItem[],
  moveIn: TenancyChecklistItem[] | null | undefined,
): MoveOutChecklistItem[] {
  if (!moveIn || moveIn.length === 0) {
    return current
  }

  const byKey = new Map(current.map((item) => [item.key, item]))

  return moveIn.map((item) => {
    const existing = byKey.get(item.key)

    return {
      key: item.key,
      label: item.label,
      moveInStatus: item.status,
      moveInNotes: item.notes,
      moveOutStatus: existing?.moveOutStatus ?? 'good',
      moveOutNotes: existing?.moveOutNotes ?? '',
    }
  })
}

export function computeMoveOutTotals(input: {
  securityDeposit: number
  arrearsDeduction: number
  utilityDeduction: number
  damageDeduction: number
  cleaningDeduction: number
}): { totalDeductions: number; netRefund: number } {
  const totalDeductions = roundSettlementMoney(
    Math.max(0, input.arrearsDeduction) +
      Math.max(0, input.utilityDeduction) +
      Math.max(0, input.damageDeduction) +
      Math.max(0, input.cleaningDeduction),
  )
  const netRefund = roundSettlementMoney(input.securityDeposit - totalDeductions)

  return { totalDeductions, netRefund }
}

export interface MoveOutSettlementRow {
  id: string
  unit_id: string
  user_id?: string | null
  agreement_id?: string | null
  property_name: string | null
  unit_label: string | null
  tenant_name: string | null
  tenant_phone: string | null
  move_out_date: string | null
  security_deposit: number | null
  opening_water_reading: number | null
  closing_water_reading: number | null
  opening_kplc_reading: number | null
  closing_kplc_reading: number | null
  arrears_deduction: number | null
  utility_deduction: number | null
  damage_deduction: number | null
  cleaning_deduction: number | null
  deduction_notes: string | null
  total_deductions: number | null
  net_refund: number | null
  checklist: unknown
  status: string | null
  sent_to_tenant_at?: string | null
  tenant_acknowledged_at?: string | null
  tenant_acknowledged_name?: string | null
  tenant_note?: string | null
  created_at: string | null
  updated_at: string | null
}

function normalizeChecklist(value: unknown): MoveOutChecklistItem[] {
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

    return [
      {
        key,
        label,
        moveInStatus: normalizeCondition(record.moveInStatus ?? record.move_in_status),
        moveInNotes:
          typeof (record.moveInNotes ?? record.move_in_notes) === 'string'
            ? ((record.moveInNotes ?? record.move_in_notes) as string)
            : '',
        moveOutStatus: normalizeCondition(
          record.moveOutStatus ?? record.move_out_status,
        ),
        moveOutNotes:
          typeof (record.moveOutNotes ?? record.move_out_notes) === 'string'
            ? ((record.moveOutNotes ?? record.move_out_notes) as string)
            : '',
      },
    ]
  })
}

export function moveOutSettlementFromRow(row: MoveOutSettlementRow): MoveOutSettlement {
  const status: MoveOutSettlementStatus =
    row.status === 'finalized' ||
    row.status === 'acknowledged' ||
    row.status === 'completed'
      ? row.status
      : 'draft'

  return {
    id: row.id,
    unitId: row.unit_id,
    userId: row.user_id ?? null,
    agreementId: row.agreement_id ?? null,
    propertyName: row.property_name ?? '',
    unitLabel: row.unit_label ?? '',
    tenantName: row.tenant_name ?? '',
    tenantPhone: row.tenant_phone ?? '',
    moveOutDate: row.move_out_date ?? new Date().toISOString().slice(0, 10),
    securityDeposit: row.security_deposit ?? 0,
    openingWaterReading: row.opening_water_reading ?? 0,
    closingWaterReading: row.closing_water_reading ?? 0,
    openingKplcReading: row.opening_kplc_reading ?? 0,
    closingKplcReading: row.closing_kplc_reading ?? 0,
    arrearsDeduction: row.arrears_deduction ?? 0,
    utilityDeduction: row.utility_deduction ?? 0,
    damageDeduction: row.damage_deduction ?? 0,
    cleaningDeduction: row.cleaning_deduction ?? 0,
    deductionNotes: row.deduction_notes ?? '',
    totalDeductions: row.total_deductions ?? 0,
    netRefund: row.net_refund ?? 0,
    checklist: normalizeChecklist(row.checklist),
    status,
    sentToTenantAt: row.sent_to_tenant_at ?? null,
    tenantAcknowledgedAt: row.tenant_acknowledged_at ?? null,
    tenantAcknowledgedName: row.tenant_acknowledged_name ?? '',
    tenantNote: row.tenant_note ?? '',
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.created_at ?? new Date().toISOString(),
  }
}

export function moveOutSettlementFileName(settlement: MoveOutSettlement): string {
  const unit = settlement.unitLabel.replace(/[^a-zA-Z0-9._-]+/g, '-') || 'unit'
  const stamp = settlement.id.replace(/[^a-zA-Z0-9._-]+/g, '').slice(0, 12) || 'settlement'
  return `KodiFlow-Move-Out-Settlement-${unit}-${stamp}.pdf`
}

/* ------------------------------------------------------------------ */
/* PDF export                                                          */
/* ------------------------------------------------------------------ */

const PAGE_WIDTH = 210
const PAGE_HEIGHT = 297
const MARGIN = 14
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2
const BOTTOM_LIMIT = PAGE_HEIGHT - 18
const BLANK = '____________________'

function settlementDateLabel(value: string): string {
  return value ? formatDate(value) : BLANK
}

export async function downloadMoveOutSettlementPdf(
  settlement: MoveOutSettlement,
  propertyAddress?: string,
  landlordName?: string,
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
    options: {
      size?: number
      style?: 'normal' | 'bold' | 'italic'
      indent?: number
      gap?: number
      width?: number
    } = {},
  ) => {
    const {
      size = 9,
      style = 'normal',
      indent = 0,
      gap = 2,
      width = CONTENT_WIDTH - indent,
    } = options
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
      const valueLines = doc.splitTextToSize(value || BLANK, CONTENT_WIDTH - 56) as string[]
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

  const waterConsumption = Math.max(
    0,
    settlement.closingWaterReading - settlement.openingWaterReading,
  )
  const kplcConsumption = Math.max(
    0,
    settlement.closingKplcReading - settlement.openingKplcReading,
  )
  const isFinalized = settlement.status === 'finalized'

  // Header
  setInk(15, 'bold')
  doc.text('MOVE-OUT & DEPOSIT REFUND SETTLEMENT', MARGIN, y)
  y += 6
  setInk(8)
  doc.text('KodiFlow · Unit handover statement · Kenya', MARGIN, y)
  setInk(8, 'bold')
  doc.text(
    `${isFinalized ? 'FINALIZED' : 'DRAFT'} · ${settlement.id.slice(0, 14)}`,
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
    ['Landlord', landlordName || BLANK],
    ['Tenant', settlement.tenantName || BLANK],
    ['Tenant phone', settlement.tenantPhone || BLANK],
    [
      'Premises',
      `Unit ${settlement.unitLabel || BLANK}, ${settlement.propertyName || 'Property'}${
        propertyAddress ? `, ${propertyAddress}` : ''
      }`,
    ],
    ['Move-out date', settlementDateLabel(settlement.moveOutDate)],
  ])

  section('2. Final meter readings')
  setInk(8, 'bold')
  ensure(6)
  doc.text('METER', MARGIN, y)
  doc.text('OPENING', MARGIN + 58, y)
  doc.text('CLOSING', MARGIN + 88, y)
  doc.text('USED', MARGIN + 118, y)
  doc.text('UNIT', MARGIN + 146, y)
  y += 1.5
  doc.setLineWidth(0.4)
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y)
  y += 4
  setInk(9)
  doc.text('Water', MARGIN, y)
  doc.text(formatNumber(settlement.openingWaterReading), MARGIN + 58, y)
  doc.text(formatNumber(settlement.closingWaterReading), MARGIN + 88, y)
  doc.text(formatNumber(waterConsumption), MARGIN + 118, y)
  doc.text('m³', MARGIN + 146, y)
  y += 5
  doc.text('KPLC electricity', MARGIN, y)
  doc.text(formatNumber(settlement.openingKplcReading), MARGIN + 58, y)
  doc.text(formatNumber(settlement.closingKplcReading), MARGIN + 88, y)
  doc.text(formatNumber(kplcConsumption), MARGIN + 118, y)
  doc.text('kWh', MARGIN + 146, y)
  y += 7
  kvs([['Utility balance deducted', formatKes(settlement.utilityDeduction)]])

  section('3. Condition checklist (move-in vs move-out)')
  setInk(8, 'bold')
  ensure(4)
  doc.text('ITEM', MARGIN, y)
  doc.text('MOVE-IN', MARGIN + 72, y)
  doc.text('MOVE-OUT', MARGIN + 104, y)
  doc.text('NOTES', MARGIN + 136, y)
  y += 1.5
  doc.setLineWidth(0.4)
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y)
  y += 4

  if (settlement.checklist.length === 0) {
    write('No checklist items were recorded for this handover.', { gap: 1.5 })
  }

  for (const item of settlement.checklist) {
    setInk(9)
    const itemLines = doc.splitTextToSize(item.label, 68) as string[]
    const noteLines = doc.splitTextToSize(
      item.moveOutNotes || BLANK,
      CONTENT_WIDTH - 136,
    ) as string[]
    const rowLines = Math.max(itemLines.length, noteLines.length, 1)
    ensure(rowLines * 4.2 + 1)

    itemLines.forEach((line, index) => doc.text(line, MARGIN, y + index * 4.2))
    setInk(9, 'bold')
    doc.text(MOVE_IN_CONDITION_LABELS[item.moveInStatus], MARGIN + 72, y)
    doc.text(MOVE_IN_CONDITION_LABELS[item.moveOutStatus], MARGIN + 104, y)
    setInk(9)
    noteLines.forEach((line, index) => doc.text(line, MARGIN + 136, y + index * 4.2))
    y += rowLines * 4.2
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.15)
    doc.line(MARGIN, y - 1.4, PAGE_WIDTH - MARGIN, y - 1.4)
    y += 1.2
  }

  section('4. Deposit & deductions')
  kvs([
    ['Security deposit held', formatKes(settlement.securityDeposit)],
    ['Less: rent arrears', formatKes(settlement.arrearsDeduction)],
    ['Less: unpaid utilities', formatKes(settlement.utilityDeduction)],
    ['Less: damages', formatKes(settlement.damageDeduction)],
    ['Less: cleaning / painting', formatKes(settlement.cleaningDeduction)],
    ['Total deductions', formatKes(settlement.totalDeductions)],
  ])

  ensure(10)
  setInk(10, 'bold')
  doc.text(
    settlement.netRefund >= 0
      ? `NET DEPOSIT REFUND DUE TO TENANT: ${formatKes(settlement.netRefund)}`
      : `BALANCE PAYABLE BY TENANT: ${formatKes(Math.abs(settlement.netRefund))}`,
    MARGIN,
    y,
  )
  y += 8

  section('5. Deduction notes')
  write(settlement.deductionNotes || 'No additional notes.', { gap: 2 })

  section('6. Handover & signatures')
  write(
    'Both parties confirm the unit was inspected together on the move-out date and that the meter readings and condition ratings above were recorded at handover.',
    { size: 8, style: 'italic', gap: 4 },
  )
  setInk(9, 'bold')
  ensure(30)
  doc.text('Landlord', MARGIN, y)
  doc.text('Tenant', PAGE_WIDTH / 2 + 4, y)
  y += 5
  setInk(9)
  doc.text(`Name: ${BLANK}`, MARGIN, y)
  doc.text(`Name: ${settlement.tenantName || BLANK}`, PAGE_WIDTH / 2 + 4, y)
  y += 7
  doc.text(`Signature: ${BLANK}`, MARGIN, y)
  doc.text(`Signature: ${BLANK}`, PAGE_WIDTH / 2 + 4, y)
  y += 7
  doc.text('Date: ________________', MARGIN, y)
  doc.text('Date: ________________', PAGE_WIDTH / 2 + 4, y)
  y += 8

  const pageCount = doc.getNumberOfPages()

  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page)
    setInk(7)
    doc.text(
      `KodiFlow · Move-Out Settlement · Unit ${settlement.unitLabel || BLANK} · Page ${page} of ${pageCount}`,
      MARGIN,
      PAGE_HEIGHT - 8,
    )
  }

  doc.save(moveOutSettlementFileName(settlement))
}
