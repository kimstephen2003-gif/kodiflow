import { useMemo, useRef, useState } from 'react'
import {
  BadgeCheck,
  CalendarDays,
  Download,
  FileSpreadsheet,
  Landmark,
  ShieldCheck,
} from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { StatusBadge, type BadgeTone } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import type {
  Expense,
  Payment,
  Property,
  PropertyBilling,
  UnitBilling,
  Workspace,
} from '../types/kodi'

export const MRI_RATE = 0.075
export const HOUSING_LEVY_RATE = 0.015
const MRI_MONTHLY_FLOOR = 24_000
const MRI_MONTHLY_CAP = 1_250_000

type KraScope = 'building' | 'portfolio'

export interface KraDeadline {
  dueDate: Date
  daysLeft: number
}

interface KraUnitRow {
  building: string
  unitCode: string
  tenantName: string
  kraPin: string
  rentCollected: number
  mri: number
  levy: number
}

interface KraAggregate {
  grossRent: number
  mri: number
  levy: number
  collectedRevenue: number
  expenses: number
  rows: KraUnitRow[]
}

interface MriEligibility {
  label: string
  tone: BadgeTone
  annualized: number
}

const periodFormatter = new Intl.DateTimeFormat('en-KE', {
  month: 'short',
  year: 'numeric',
})

const monthShortFormatter = new Intl.DateTimeFormat('en-KE', { month: 'short' })

const MONTH_NAME_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
}

interface PeriodParts {
  year: number
  monthIndex: number
}

// Accepts machine keys (2026-09) and human labels (Sep 2026 / Sept 2026 /
// September 2026) so imported statements and billing periods match reliably.
function parsePeriodParts(value: string | null | undefined): PeriodParts | null {
  if (!value) {
    return null
  }

  const trimmed = value.trim()

  if (!trimmed) {
    return null
  }

  const numeric = /^(\d{4})-(\d{1,2})$/.exec(trimmed)

  if (numeric) {
    const year = Number(numeric[1])
    const monthIndex = Number(numeric[2]) - 1
    return monthIndex >= 0 && monthIndex <= 11 ? { year, monthIndex } : null
  }

  const named = /^([A-Za-z]+)\.?\s+(\d{4})$/.exec(trimmed)

  if (named) {
    const monthIndex = MONTH_NAME_INDEX[named[1].toLowerCase()]

    if (monthIndex !== undefined) {
      return { year: Number(named[2]), monthIndex }
    }
  }

  return null
}

// Dates may arrive as ISO timestamps, plain dates, or month labels.
function parseFlexibleDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null
  }

  const parts = parsePeriodParts(value)

  if (parts) {
    return new Date(parts.year, parts.monthIndex, 1)
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function fallbackPeriodParts(): PeriodParts {
  const today = new Date()
  return { year: today.getFullYear(), monthIndex: today.getMonth() }
}

function periodKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function periodLabel(period: string): string {
  const parts = parsePeriodParts(period) ?? fallbackPeriodParts()
  return periodFormatter.format(new Date(parts.year, parts.monthIndex, 1))
}

export function monthRange(period: string): {
  start: Date
  end: Date
  year: number
  monthIndex: number
} {
  const parts = parsePeriodParts(period) ?? fallbackPeriodParts()
  return {
    start: new Date(parts.year, parts.monthIndex, 1),
    end: new Date(parts.year, parts.monthIndex + 1, 1),
    year: parts.year,
    monthIndex: parts.monthIndex,
  }
}

function ytdRange(period: string): { start: Date; end: Date; year: number } {
  const { end, year } = monthRange(period)
  return { start: new Date(year, 0, 1), end, year }
}

interface MonthOptionGroup {
  year: number
  options: { value: string; label: string }[]
}

// The select spans 24 months back (or the earliest recorded data, whichever
// is earlier) through 12 months ahead, grouped by year and newest first.
function monthOptionGroups(
  now: Date,
  earliestRecorded: Date | null,
): MonthOptionGroup[] {
  const baseline = new Date(now.getFullYear(), now.getMonth() - 24, 1)
  const start =
    earliestRecorded && earliestRecorded.getTime() < baseline.getTime()
      ? new Date(earliestRecorded.getFullYear(), 0, 1)
      : baseline
  const cursor = new Date(now.getFullYear(), now.getMonth() + 12, 1)
  const groups: MonthOptionGroup[] = []

  while (cursor.getTime() >= start.getTime()) {
    const year = cursor.getFullYear()
    let group = groups[groups.length - 1]

    if (!group || group.year !== year) {
      group = { year, options: [] }
      groups.push(group)
    }

    group.options.push({
      value: periodKey(cursor),
      label: periodFormatter.format(cursor),
    })
    cursor.setMonth(cursor.getMonth() - 1)
  }

  return groups
}

function earliestRecordDate(
  payments: Payment[],
  expenses: Expense[],
  workspace: Workspace,
): Date | null {
  const unitIds = new Set(
    workspace.properties.flatMap((property) => property.units.map((unit) => unit.id)),
  )
  const propertyIds = new Set(workspace.properties.map((property) => property.id))
  const candidates: Date[] = []
  const collect = (value: string | null | undefined) => {
    const date = parseFlexibleDate(value)

    if (date) {
      candidates.push(date)
    }
  }

  for (const payment of payments) {
    if (unitIds.has(payment.unitId)) {
      collect(payment.date)
    }
  }

  for (const expense of expenses) {
    if (propertyIds.has(expense.propertyId)) {
      collect(expense.date)
    }
  }

  for (const property of workspace.properties) {
    // Older buildings may not have createdAt persisted; they simply omit it.
    collect((property as Property & { createdAt?: string }).createdAt)
  }

  collect(workspace.createdAt)

  return candidates.length > 0
    ? candidates.reduce((earliest, date) => (date < earliest ? date : earliest))
    : null
}

function daysBetween(target: Date, now: Date): number {
  const targetDay = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((targetDay - today) / 86_400_000)
}

function nextMonthlyDeadline(day: number, now: Date): KraDeadline {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let dueDate = new Date(today.getFullYear(), today.getMonth(), day)

  if (dueDate.getTime() < today.getTime()) {
    dueDate = new Date(today.getFullYear(), today.getMonth() + 1, day)
  }

  return { dueDate, daysLeft: Math.max(0, daysBetween(dueDate, now)) }
}

export function kraDeadlineSnapshot(now: Date = new Date()): {
  mri: KraDeadline
  levy: KraDeadline
} {
  return {
    mri: nextMonthlyDeadline(20, now),
    levy: nextMonthlyDeadline(9, now),
  }
}

function statutoryDeadlines(
  period: string,
  now: Date,
): { mri: { due: Date; daysLeft: number }; levy: { due: Date; daysLeft: number } } {
  const { year, monthIndex } = monthRange(period)
  const mriDue = new Date(year, monthIndex + 1, 20)
  const levyDue = new Date(year, monthIndex + 1, 9)

  return {
    mri: { due: mriDue, daysLeft: daysBetween(mriDue, now) },
    levy: { due: levyDue, daysLeft: daysBetween(levyDue, now) },
  }
}

function mriEligibility(periodGross: number): MriEligibility {
  const annualized = periodGross * 12

  if (annualized > MRI_MONTHLY_CAP * 12) {
    return {
      label: 'Above KES 15M/yr Cap (Annual Income Tax)',
      tone: 'warning',
      annualized,
    }
  }

  if (annualized <= MRI_MONTHLY_FLOOR * 12) {
    return {
      label: 'Below KES 24,000/mo Threshold (Annual Return)',
      tone: 'neutral',
      annualized,
    }
  }

  return { label: 'Eligible for 7.5% Final MRI', tone: 'success', annualized }
}

// Each payment is split between residential rent and pass-through metered
// utility reimbursements in the same proportion as the unit's invoice, so
// deposits (never part of payments) and water/KPLC reimbursements stay out of
// the MRI and Housing Levy base.
function rentShare(billing: UnitBilling): number {
  if (billing.totalBilled <= 0) {
    return 1
  }

  const passThrough = billing.lineItems
    .filter((item) => item.type === 'water' || item.type === 'electricity')
    .reduce((sum, item) => sum + item.amount, 0)

  return Math.min(1, Math.max(0, (billing.totalBilled - passThrough) / billing.totalBilled))
}

interface PaymentWithBillingPeriod extends Payment {
  billingPeriod?: string
}

function monthKeyOf(value: string | null | undefined): PeriodParts | null {
  const parts = parsePeriodParts(value)

  if (parts) {
    return parts
  }

  const date = parseFlexibleDate(value)
  return date ? { year: date.getFullYear(), monthIndex: date.getMonth() } : null
}

export function aggregateForRange(
  billings: PropertyBilling[],
  payments: Payment[],
  expenses: Expense[],
  start: Date,
  end: Date,
): KraAggregate {
  const unitIndex = new Map<string, { billing: UnitBilling; buildingName: string }>()

  for (const propertyBilling of billings) {
    for (const unitBilling of propertyBilling.units) {
      unitIndex.set(unitBilling.unit.id, {
        billing: unitBilling,
        buildingName: propertyBilling.property.name,
      })
    }
  }

  const paidByUnit = new Map<string, number>()
  let collectedRevenue = 0

  for (const payment of payments) {
    // A payment may carry its own billing period label ("Sep 2026" or
    // "Sept 2026"); otherwise the payment date decides the month.
    const month =
      monthKeyOf((payment as PaymentWithBillingPeriod).billingPeriod) ??
      monthKeyOf(payment.date)

    if (!month) {
      continue
    }

    const paymentMonthStart = new Date(month.year, month.monthIndex, 1)

    if (paymentMonthStart < start || paymentMonthStart >= end) {
      continue
    }

    if (!unitIndex.has(payment.unitId)) {
      continue
    }

    collectedRevenue += payment.amount
    paidByUnit.set(payment.unitId, (paidByUnit.get(payment.unitId) ?? 0) + payment.amount)
  }

  const propertyIds = new Set(billings.map((entry) => entry.property.id))
  const buildingExpenses = expenses
    .filter((expense) => propertyIds.has(expense.propertyId))
    .filter((expense) => {
      const month = monthKeyOf(expense.date)

      if (!month) {
        return false
      }

      const expenseMonthStart = new Date(month.year, month.monthIndex, 1)
      return expenseMonthStart >= start && expenseMonthStart < end
    })
    .reduce((sum, expense) => sum + expense.amount, 0)

  const rows: KraUnitRow[] = []
  let grossRent = 0

  for (const [unitId, entry] of unitIndex) {
    const paid = paidByUnit.get(unitId) ?? 0
    const rentCollected = Math.round(paid * rentShare(entry.billing))

    if (rentCollected <= 0) {
      continue
    }

    grossRent += rentCollected
    rows.push({
      building: entry.buildingName,
      unitCode: entry.billing.unit.unitNumber,
      tenantName: entry.billing.unit.tenantName ?? 'Vacant',
      kraPin: entry.billing.unit.kraPin,
      rentCollected,
      mri: Math.round(rentCollected * MRI_RATE),
      levy: Math.round(rentCollected * HOUSING_LEVY_RATE),
    })
  }

  rows.sort(
    (a, b) => a.building.localeCompare(b.building) || a.unitCode.localeCompare(b.unitCode),
  )

  return {
    grossRent,
    mri: Math.round(grossRent * MRI_RATE),
    levy: Math.round(grossRent * HOUSING_LEVY_RATE),
    collectedRevenue,
    expenses: buildingExpenses,
    rows,
  }
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

async function downloadTaxSummaryPdf(
  element: HTMLElement,
  fileName: string,
): Promise<void> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ])

  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#F6F3EC',
    useCORS: true,
    logging: false,
  })
  const imageData = canvas.toDataURL('image/png')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 8
  const usableWidth = pageWidth - margin * 2
  const usableHeight = pageHeight - margin * 2
  const imageHeight = (canvas.height * usableWidth) / canvas.width

  let rendered = 0
  let page = 0

  while (rendered < imageHeight) {
    if (page > 0) {
      pdf.addPage()
    }

    pdf.addImage(imageData, 'PNG', margin, margin - rendered, usableWidth, imageHeight)
    rendered += usableHeight
    page += 1
  }

  pdf.save(fileName)
}

function SummaryRow({
  label,
  value,
  tone = 'text-text',
}: {
  label: string
  value: string
  tone?: string
}) {
  return (
    <div className="flex items-center justify-between gap-sm border-b border-border pb-xs last:border-b-0 last:pb-0">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className={`text-amount ${tone}`}>{value}</dd>
    </div>
  )
}

function TaxSummaryCard({
  title,
  subtitle,
  aggregate,
  includeLevy,
}: {
  title: string
  subtitle: string
  aggregate: KraAggregate
  includeLevy: boolean
}) {
  const net =
    aggregate.collectedRevenue -
    aggregate.expenses -
    aggregate.mri -
    (includeLevy ? aggregate.levy : 0)

  return (
    <article className="rounded-md border border-border bg-background p-md">
      <div className="flex items-start justify-between gap-sm border-b border-border pb-sm">
        <div className="min-w-0">
          <h3 className="text-label text-primary">{title}</h3>
          <p className="text-caption text-text-muted">{subtitle}</p>
        </div>
        <StatusBadge tone="accent">
          {aggregate.rows.length} {aggregate.rows.length === 1 ? 'unit' : 'units'} paid
        </StatusBadge>
      </div>
      <dl className="mt-sm space-y-xs">
        <SummaryRow
          label="Gross Residential Rent Collected"
          value={formatKes(aggregate.grossRent)}
        />
        <SummaryRow
          label="MRI 7.5% (final tax)"
          value={`-${formatKes(aggregate.mri)}`}
          tone="text-danger"
        />
        <SummaryRow
          label={includeLevy ? 'Housing Levy 1.5%' : 'Housing Levy 1.5% (excluded)'}
          value={`${includeLevy ? '-' : ''}${formatKes(aggregate.levy)}`}
          tone={includeLevy ? 'text-warning' : 'text-text-muted'}
        />
        <SummaryRow
          label="Building Expenses"
          value={`-${formatKes(aggregate.expenses)}`}
          tone="text-text-muted"
        />
        <SummaryRow
          label="Collected Revenue (all payments)"
          value={formatKes(aggregate.collectedRevenue)}
          tone="text-text-muted"
        />
        <SummaryRow
          label="Net Operating Cashflow After Taxes"
          value={net >= 0 ? formatKes(net) : `-${formatKes(Math.abs(net))}`}
          tone={net >= 0 ? 'text-success' : 'text-danger'}
        />
      </dl>
    </article>
  )
}

function DeadlineChip({
  label,
  due,
  daysLeft,
  note,
}: {
  label: string
  due: Date
  daysLeft: number
  note: string
}) {
  const tone: BadgeTone = daysLeft < 0 ? 'danger' : daysLeft <= 3 ? 'warning' : 'accent'

  return (
    <div className="flex flex-1 items-start gap-sm rounded-md border border-border bg-surface p-sm">
      <CalendarDays className="mt-xs size-4 shrink-0 text-accent" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-label text-text">{label}</p>
        <p className="text-caption text-text-muted">
          Due {formatDate(due.toISOString())} · {note}
        </p>
      </div>
      <StatusBadge tone={tone} className="ml-auto shrink-0">
        {daysLeft < 0
          ? `${Math.abs(daysLeft)}d overdue`
          : daysLeft === 0
            ? 'Due today'
            : `${daysLeft}d left`}
      </StatusBadge>
    </div>
  )
}

export function KraTaxReportModal({ onClose }: { onClose: () => void }) {
  const { activeWorkspace, activeProperty, activeWorkspaceBillings, payments, expenses } =
    useKodi()
  const [scope, setScope] = useState<KraScope>('building')
  const [period, setPeriod] = useState(() => periodKey(new Date()))
  const [includeLevy, setIncludeLevy] = useState(true)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const summaryRef = useRef<HTMLDivElement>(null)
  const now = useMemo(() => new Date(), [])
  const earliestRecorded = useMemo(
    () => earliestRecordDate(payments, expenses, activeWorkspace),
    [payments, expenses, activeWorkspace],
  )
  const periodGroups = useMemo(
    () => monthOptionGroups(now, earliestRecorded),
    [now, earliestRecorded],
  )
  const deadlines = useMemo(() => statutoryDeadlines(period, now), [period, now])

  const billings = useMemo(
    () =>
      scope === 'building'
        ? activeWorkspaceBillings.filter(
            (billing) => billing.property.id === activeProperty.id,
          )
        : activeWorkspaceBillings,
    [scope, activeWorkspaceBillings, activeProperty.id],
  )

  const { periodAggregate, ytdAggregate } = useMemo(() => {
    const periodRange = monthRange(period)
    const yearRange = ytdRange(period)

    return {
      periodAggregate: aggregateForRange(
        billings,
        payments,
        expenses,
        periodRange.start,
        periodRange.end,
      ),
      ytdAggregate: aggregateForRange(
        billings,
        payments,
        expenses,
        yearRange.start,
        yearRange.end,
      ),
    }
  }, [billings, payments, expenses, period])

  const eligibility = mriEligibility(periodAggregate.grossRent)
  const scopeLabel =
    scope === 'building'
      ? activeProperty.name
      : `All Buildings · ${activeWorkspace.portfolioName}`
  const selectedPeriod = monthRange(period)
  const ytdLabel = `Jan – ${monthShortFormatter.format(selectedPeriod.start)} ${
    selectedPeriod.year
  }`

  function handleExportCsv() {
    const rows: string[][] = [
      ['KodiFlow KRA MRI & Housing Levy Schedule'],
      ['Taxpayer', activeWorkspace.ownerName],
      ['Scope', scopeLabel],
      ['Period', periodLabel(period)],
      ['Generated', new Date().toLocaleString('en-KE')],
      ['MRI Regime', eligibility.label],
      [],
      [
        'Building',
        'Unit Code',
        'Tenant Name',
        'Tenant KRA PIN',
        'Rent Collected',
        'MRI 7.5%',
        'Housing Levy 1.5%',
      ],
      ...periodAggregate.rows.map((row) => [
        row.building,
        row.unitCode,
        row.tenantName,
        row.kraPin,
        String(row.rentCollected),
        String(row.mri),
        String(row.levy),
      ]),
      [
        'Totals',
        '',
        '',
        '',
        String(periodAggregate.grossRent),
        String(periodAggregate.mri),
        String(periodAggregate.levy),
      ],
      [],
      ['Year to date', ytdLabel],
      ['YTD Gross Residential Rent Collected', String(ytdAggregate.grossRent)],
      ['YTD MRI 7.5%', String(ytdAggregate.mri)],
      ['YTD Housing Levy 1.5%', String(ytdAggregate.levy)],
    ]
    const csv = rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')

    anchor.href = url
    anchor.download = `KodiFlow-KRA-MRI-${period}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  async function handleDownloadPdf() {
    if (!summaryRef.current) {
      return
    }

    setPdfBusy(true)
    setPdfError('')

    try {
      await downloadTaxSummaryPdf(
        summaryRef.current,
        `KodiFlow-KRA-Tax-Summary-${period}.pdf`,
      )
    } catch (error) {
      setPdfError(
        error instanceof Error ? error.message : 'Could not generate the PDF summary.',
      )
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <ModalShell
      titleId="kra-tax-title"
      kicker={`${activeProperty.name} · KRA compliance`}
      title="KRA Tax & Levy Center"
      icon={Landmark}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="mt-md space-y-md">
        <div className="flex flex-wrap items-center gap-sm">
          <div
            className="flex rounded-full border border-border bg-background p-xs"
            role="group"
            aria-label="Report scope"
          >
            {(
              [
                { value: 'building', label: 'Active Building' },
                { value: 'portfolio', label: 'All Buildings' },
              ] as const
            ).map((option) => {
              const isActive = scope === option.value

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setScope(option.value)}
                  className={`focus-ring rounded-full px-sm py-xs text-caption ${
                    isActive
                      ? 'bg-primary text-primary-contrast'
                      : 'text-text-muted hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>

          <label className="inline-flex items-center gap-xs text-caption text-text-muted">
            Billing period
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="focus-ring rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text"
            >
              {periodGroups.map((group) => (
                <optgroup key={group.year} label={String(group.year)}>
                  {group.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-xs text-caption text-text-muted">
            <input
              type="checkbox"
              checked={includeLevy}
              onChange={(event) => setIncludeLevy(event.target.checked)}
              className="size-3.5 accent-accent"
            />
            Include 1.5% Housing Levy in summary
          </label>
        </div>

        <div className="rounded-md border border-border bg-background p-md">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <div className="min-w-0">
              <p className="flex items-center gap-xs text-label text-primary">
                {eligibility.tone === 'success' ? (
                  <BadgeCheck className="size-4 text-success" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
                )}
                KRA MRI regime eligibility · {scopeLabel}
              </p>
              <p className="mt-xs text-caption text-text-muted">
                Annualized residential rent {formatKes(eligibility.annualized)} · 2026/27
                band KES 288,000 – KES 15,000,000 per year (KES 24,000 – KES 1,250,000
                per month).
              </p>
            </div>
            <StatusBadge tone={eligibility.tone}>{eligibility.label}</StatusBadge>
          </div>
        </div>

        {periodAggregate.grossRent === 0 ? (
          <p className="rounded-sm border border-warning/40 bg-warning/10 px-sm py-xs text-caption text-warning">
            No residential rent collected in {periodLabel(period)}. File a NIL return on
            KRA iTax / eRITS before the 20th.
          </p>
        ) : null}

        <div className="flex flex-wrap gap-sm">
          <DeadlineChip
            label="7.5% MRI return & payment"
            due={deadlines.mri.due}
            daysLeft={deadlines.mri.daysLeft}
            note="iTax / eRITS · 20th of the following month"
          />
          <DeadlineChip
            label="1.5% Housing Levy"
            due={deadlines.levy.due}
            daysLeft={deadlines.levy.daysLeft}
            note="9th working day of the following month"
          />
        </div>

        <div ref={summaryRef} className="grid gap-md md:grid-cols-2">
          <TaxSummaryCard
            title={`Selected period · ${periodLabel(period)}`}
            subtitle="Cash basis · rent collected in the period"
            aggregate={periodAggregate}
            includeLevy={includeLevy}
          />
          <TaxSummaryCard
            title={`Year to date · ${ytdLabel}`}
            subtitle={`Cash basis · rent collected in ${selectedPeriod.year}`}
            aggregate={ytdAggregate}
            includeLevy={includeLevy}
          />
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <Button variant="secondary" onClick={handleExportCsv}>
            <FileSpreadsheet className="size-4" aria-hidden="true" />
            Export KRA CSV
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void handleDownloadPdf()
            }}
            disabled={pdfBusy}
          >
            <Download className="size-4" aria-hidden="true" />
            {pdfBusy ? 'Preparing PDF…' : 'Download PDF Tax Summary'}
          </Button>
          <span className="text-caption text-text-muted">
            CSV file: KodiFlow-KRA-MRI-{period}.csv
          </span>
        </div>

        {pdfError ? <p className="text-caption text-danger">{pdfError}</p> : null}

        <div className="rounded-md border border-border">
          <div className="flex items-center justify-between gap-sm border-b border-border p-sm">
            <h3 className="text-label text-primary">
              Unit schedule · {periodLabel(period)}
            </h3>
            <span className="text-caption text-text-muted">
              {periodAggregate.rows.length}{' '}
              {periodAggregate.rows.length === 1 ? 'row' : 'rows'}
            </span>
          </div>

          {periodAggregate.rows.length === 0 ? (
            <p className="p-md text-caption text-text-muted">
              No rent collected in this period. The exported schedule will contain the
              NIL summary only.
            </p>
          ) : (
            <div className="max-h-64 overflow-auto">
              <table className="w-full min-w-[42rem] border-collapse text-left">
                <thead>
                  <tr className="bg-surface-subtle">
                    {[
                      'Building',
                      'Unit',
                      'Tenant',
                      'KRA PIN',
                      'Rent Collected',
                      'MRI 7.5%',
                      'Levy 1.5%',
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-sm py-xs text-caption uppercase tracking-wide text-text-muted"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {periodAggregate.rows.map((row) => (
                    <tr
                      key={`${row.building}-${row.unitCode}`}
                      className="border-t border-border"
                    >
                      <td className="px-sm py-xs text-label text-text">{row.building}</td>
                      <td className="px-sm py-xs font-mono text-caption text-text">
                        {row.unitCode}
                      </td>
                      <td className="px-sm py-xs text-label text-text">
                        {row.tenantName}
                      </td>
                      <td className="px-sm py-xs font-mono text-caption text-text-muted">
                        {row.kraPin || '—'}
                      </td>
                      <td className="px-sm py-xs text-amount text-text">
                        {formatNumber(row.rentCollected)}
                      </td>
                      <td className="px-sm py-xs text-amount text-danger">
                        {formatNumber(row.mri)}
                      </td>
                      <td className="px-sm py-xs text-amount text-warning">
                        {formatNumber(row.levy)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-surface-subtle">
                    <td colSpan={4} className="px-sm py-xs text-caption text-text-muted">
                      Totals
                    </td>
                    <td className="px-sm py-xs text-amount text-text">
                      {formatNumber(periodAggregate.grossRent)}
                    </td>
                    <td className="px-sm py-xs text-amount text-danger">
                      {formatNumber(periodAggregate.mri)}
                    </td>
                    <td className="px-sm py-xs text-amount text-warning">
                      {formatNumber(periodAggregate.levy)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        <p className="rounded-sm bg-background p-sm text-caption text-text-muted">
          Cash basis: rent collected is payments received in the period, split pro-rata
          between rent and pass-through metered water/KPLC reimbursements using each
          unit&apos;s invoice. Security deposits held are excluded. The 7.5% MRI is a
          final tax filed on the 20th; the 1.5% Affordable Housing Levy is remitted by
          the 9th working day of the following month.
        </p>
      </div>
    </ModalShell>
  )
}
