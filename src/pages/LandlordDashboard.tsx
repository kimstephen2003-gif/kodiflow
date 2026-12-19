import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Clock,
  CloudOff,
  Coins,
  Copy,
  Download,
  Droplets,
  Eye,
  FilePenLine,
  Gauge,
  Inbox,
  KeyRound,
  Landmark,
  Layers,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Pencil,
  PlugZap,
  Plus,
  Printer,
  Receipt,
  ScrollText,
  Search,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { ActionMenuItem } from '../components/ActionMenu'
import { Breathing, fading } from '../components/AttentionSeekers'
import { AddPropertyModal } from '../components/AddPropertyModal'
import { AuditTrailModal } from '../components/AuditTrailModal'
import { BillingCycleModal } from '../components/BillingCycleModal'
import { BulkMeterReadingsSection } from '../components/BulkMeterReadingsSection'
import { Button } from '../components/Button'
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton'
import { DataBackupCard } from '../components/DataBackupCard'
import { ExpenseFormModal } from '../components/ExpenseFormModal'
import { InvoiceDrawer } from '../components/InvoiceDrawer'
import { KraTaxReportModal, kraDeadlineSnapshot } from '../components/KraTaxReportModal'
import { ModalShell } from '../components/ModalShell'
import { MonthEndRolloverCard } from '../components/MonthEndRolloverCard'
import { PlatformSupportCard } from '../components/PlatformSupportCard'
import { PortfolioLedgerModal } from '../components/PortfolioLedgerModal'
import { PropertyExpensesSection } from '../components/PropertyExpensesSection'
import { PropertySetupWizard } from '../components/PropertySetupWizard'
import { RapidMeterSheetModal } from '../components/RapidMeterSheetModal'
import { ScrollReveal, TiltSpotlightCard } from '../components/MotionPrimitives'
import { SmsReconcilerModal } from '../components/SmsReconcilerModal'
import { StatusBadge, type BadgeTone } from '../components/StatusBadge'
import { TenancyAgreementModal } from '../components/TenancyAgreementModal'
import { UnitFormModal } from '../components/UnitFormModal'
import { UtilityReconciliationCard } from '../components/UtilityReconciliationCard'
import { RentalApplicationsModal } from '../components/RentalApplicationsModal'
import { VacantListingShareModal } from '../components/VacantListingShareModal'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber, getInitials } from '../lib/format'
import { supabase } from '../lib/supabase'
import { normalizeKenyanPhone, sanitizeAmountInput } from '../lib/validation'
import { MAINTENANCE_CATEGORY_LABELS } from '../types/kodi'
import type {
  CaretakerStaff,
  DashboardSection,
  Expense,
  ExpenseCategory,
  InvoiceStatus,
  MaintenanceCategory,
  MaintenanceTicket,
  MonthlyTrend,
  Payment,
  Property,
  RentalApplication,
  UnitBilling,
} from '../types/kodi'

type UnitFilter = 'all' | 'occupied' | 'vacant' | 'arrears'
type KpiTone = 'primary' | 'success' | 'warning' | 'danger' | 'accent'

const pillSpring = { type: 'spring', stiffness: 420, damping: 34 } as const

const dashboardSections: {
  value: DashboardSection
  label: string
  icon: LucideIcon
}[] = [
  { value: 'overview', label: 'Overview', icon: LayoutGrid },
  { value: 'billing', label: 'Billing', icon: Receipt },
  { value: 'arrears', label: 'Arrears', icon: AlertTriangle },
  { value: 'utilities', label: 'Utilities', icon: PlugZap },
  { value: 'kra', label: 'KRA Tax', icon: Landmark },
]

function clickableRowProps(onActivate: () => void, label: string) {
  return {
    tabIndex: 0,
    'aria-label': label,
    onClick: onActivate,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onActivate()
      }
    },
  }
}

const unitFilters: { value: UnitFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'occupied', label: 'Occupied' },
  { value: 'vacant', label: 'Vacant' },
  { value: 'arrears', label: 'Arrears' },
]

const kpiToneClasses: Record<KpiTone, string> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  accent: 'bg-accent-soft text-accent-text',
}

const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  utilities: 'Utilities',
  repairs: 'Repairs',
  security: 'Security',
  management: 'Management',
  salaries: 'Salaries',
  garbage: 'Garbage',
  taxes: 'Taxes',
  other: 'Other',
}

const expenseCategoryTones: Record<ExpenseCategory, BadgeTone> = {
  utilities: 'warning',
  repairs: 'danger',
  security: 'accent',
  management: 'neutral',
  salaries: 'success',
  garbage: 'warning',
  taxes: 'danger',
  other: 'neutral',
}

function unitStatusMeta(billing: UnitBilling): { label: string; tone: BadgeTone } {
  if (billing.unit.status !== 'occupied') {
    return { label: 'Vacant', tone: 'neutral' }
  }

  const tone: Record<InvoiceStatus, BadgeTone> = {
    Paid: 'success',
    Partial: 'warning',
    Unpaid: 'warning',
    Overdue: 'danger',
  }

  return { label: billing.status, tone: tone[billing.status] }
}

function electricityRuleLabel(mode: string, rate: number | null, fee: number | null): string {
  if (mode === 'direct_token') {
    return 'Direct KPLC Tokens'
  }

  if (mode === 'fixed') {
    return `Fixed Flat Fee · ${formatKes(fee ?? 0)}/month`
  }

  return `Sub-Metered · ${formatKes(rate ?? 0)}/kWh`
}

function propertyLocationLine(property: Property, fallback: string): string {
  const primary = (property.location || property.areaOrEstate || '').trim()
  const county = (property.townAndCounty || '').replace(/ County$/i, '').trim()

  if (primary && county && !primary.toLowerCase().includes(county.toLowerCase())) {
    return `${primary}, ${county}`
  }

  return primary || county || fallback || 'Location not set'
}

const monthFormatter = new Intl.DateTimeFormat('en-KE', { month: 'short', year: 'numeric' })

function monthKey(value: string): string | null {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return null
  }

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function buildLiveTrends(
  property: Property,
  payments: Payment[],
  expenses: Expense[],
): MonthlyTrend[] {
  const unitIds = new Set(property.units.map((unit) => unit.id))
  const buckets = new Map<string, { collected: number; expenses: number }>()

  function bucketFor(key: string) {
    const existing = buckets.get(key)

    if (existing) {
      return existing
    }

    const bucket = { collected: 0, expenses: 0 }
    buckets.set(key, bucket)
    return bucket
  }

  for (const payment of payments) {
    if (!unitIds.has(payment.unitId)) {
      continue
    }

    const key = monthKey(payment.date)

    if (key) {
      bucketFor(key).collected += payment.amount
    }
  }

  for (const expense of expenses) {
    if (expense.propertyId !== property.id) {
      continue
    }

    const key = monthKey(expense.date)

    if (key) {
      bucketFor(key).expenses += expense.amount
    }
  }

  if (buckets.size === 0) {
    return []
  }

  const keys = [...buckets.keys()].sort()
  const [firstYear, firstMonth] = keys[0].split('-').map(Number)
  const [lastYear, lastMonth] = keys[keys.length - 1].split('-').map(Number)
  const cursor = new Date(firstYear, firstMonth - 1, 1)
  const end = new Date(lastYear, lastMonth - 1, 1)
  const expected = property.units
    .filter((unit) => unit.status === 'occupied')
    .reduce((sum, unit) => sum + unit.rentAmount, 0)
  const trends: MonthlyTrend[] = []

  while (cursor <= end) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
    const bucket = buckets.get(key) ?? { collected: 0, expenses: 0 }

    trends.push({
      month: monthFormatter.format(cursor),
      expected,
      collected: bucket.collected,
      expenses: bucket.expenses,
    })
    cursor.setMonth(cursor.getMonth() + 1)
  }

  return trends.slice(-12)
}

interface KpiCardProps {
  label: string
  value: number
  hint: string
  icon: LucideIcon
  tone: KpiTone
  badge?: ReactNode
  progress?: number
  valueClassName?: string
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  badge,
  progress,
  valueClassName = 'text-text',
}: KpiCardProps) {
  return (
    <ScrollReveal className="h-full">
      <TiltSpotlightCard className="h-full">
        <article className="spotlight-card pulse-box h-full rounded-md border border-border bg-surface p-md shadow-card sm:p-lg">
          <div className="flex items-start justify-between gap-sm">
            <p className="text-label text-text-muted">{label}</p>
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-md ${kpiToneClasses[tone]}`}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-md flex min-w-0 flex-wrap items-center gap-sm">
            <AnimatedNumber value={value} prefix="KES " className={`text-kpi ${valueClassName}`} />
            {badge}
          </div>
          <p className="mt-xs text-caption text-text-muted">{hint}</p>
          {typeof progress === 'number' ? (
            <div
              className="mt-md h-1.5 overflow-hidden rounded-full bg-surface-subtle"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.max(0, progress))}
              aria-label="Rent collected against gross expected"
            >
              <div
                className="h-full rounded-full bg-success"
                style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
              />
            </div>
          ) : null}
        </article>
      </TiltSpotlightCard>
    </ScrollReveal>
  )
}

function IncomeExpenseChart({
  trends,
  onAction,
}: {
  trends: MonthlyTrend[]
  onAction?: () => void
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const width = 720
  const height = 260
  const top = 16
  const bottom = 32
  const plotHeight = height - top - bottom
  const maxValue = Math.max(
    1,
    ...trends.flatMap((trend) => [trend.collected, trend.expenses]),
  )
  const groupWidth = trends.length > 0 ? width / trends.length : width
  const barWidth = Math.min(18, groupWidth * 0.26)
  const activeTrend = activeIndex !== null ? trends[activeIndex] : null
  const tooltipLeft =
    activeIndex !== null
      ? Math.min(70, Math.max(30, ((activeIndex + 0.5) / Math.max(1, trends.length)) * 100))
      : 50

  if (trends.length === 0) {
    return (
      <div className="flex flex-col gap-sm rounded-md border border-dashed border-border bg-background p-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-sm">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-text-muted">
            <TrendingUp className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-label text-text">No monthly trends yet</p>
            <p className="text-caption text-text-muted">
              Payments and expenses appear here as soon as they are recorded.
            </p>
          </div>
        </div>
        {onAction ? (
          <Button variant="secondary" onClick={onAction} className="shrink-0">
            <Receipt className="size-4" aria-hidden="true" />
            Log an expense
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="relative">
      {activeTrend ? (
        <div
          className="pointer-events-none absolute top-xs z-10 w-48 -translate-x-1/2 rounded-md border border-border bg-surface p-sm shadow-elevated"
          style={{ left: `${tooltipLeft}%` }}
        >
          <p className="text-caption uppercase tracking-wide text-text-muted">
            {activeTrend.month}
          </p>
          <div className="mt-xs space-y-xs font-mono text-caption tabular-nums">
            <div className="flex items-center justify-between gap-sm">
              <span className="text-text-muted">Income</span>
              <span className="text-success">{formatKes(activeTrend.collected)}</span>
            </div>
            <div className="flex items-center justify-between gap-sm">
              <span className="text-text-muted">Expenses</span>
              <span className="text-secondary">{formatKes(activeTrend.expenses)}</span>
            </div>
            <div className="flex items-center justify-between gap-sm border-t border-border pt-xs">
              <span className="text-text-muted">Net Profit</span>
              <span
                className={
                  activeTrend.collected - activeTrend.expenses >= 0
                    ? 'text-success'
                    : 'text-danger'
                }
              >
                {formatKes(activeTrend.collected - activeTrend.expenses)}
              </span>
            </div>
          </div>
        </div>
      ) : null}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-64 w-full overflow-visible"
        role="img"
        aria-label="Monthly income versus expenses grouped bar chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = top + plotHeight * (1 - tick)
          return (
            <line
              key={tick}
              x1={0}
              x2={width}
              y1={y}
              y2={y}
              stroke="var(--color-border)"
              strokeWidth={1}
            />
          )
        })}

        {trends.map((trend, index) => {
          const incomeHeight = (trend.collected / maxValue) * plotHeight
          const expenseHeight = (trend.expenses / maxValue) * plotHeight
          const center = index * groupWidth + groupWidth / 2
          const incomeX = center - barWidth - 2
          const expenseX = center + 2
          const isActive = activeIndex === index

          return (
            <g
              key={`${trend.month}-${index}`}
              tabIndex={0}
              aria-label={`${trend.month}: income ${formatKes(trend.collected)}, expenses ${formatKes(trend.expenses)}`}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex(index)}
              onBlur={() => setActiveIndex(null)}
              className="focus-ring cursor-default"
            >
              <rect
                x={index * groupWidth}
                y={0}
                width={groupWidth}
                height={height}
                fill="transparent"
              />
              <rect
                x={incomeX}
                y={top + plotHeight - incomeHeight}
                width={barWidth}
                height={incomeHeight}
                fill="var(--color-success)"
                opacity={isActive ? 1 : 0.82}
              />
              <rect
                x={expenseX}
                y={top + plotHeight - expenseHeight}
                width={barWidth}
                height={expenseHeight}
                fill="var(--color-secondary)"
                opacity={isActive ? 1 : 0.65}
              />
              <text
                x={center}
                y={height - 10}
                textAnchor="middle"
                fill="var(--color-text-muted)"
                className="text-caption"
              >
                {trend.month.slice(0, 3)}
              </text>
            </g>
          )
        })}
      </svg>

      <div className="mt-sm flex flex-wrap items-center gap-md text-caption text-text-muted">
        <span className="inline-flex items-center gap-xs">
          <span className="size-2 rounded-full bg-success" aria-hidden="true" />
          Income
        </span>
        <span className="inline-flex items-center gap-xs">
          <span className="size-2 rounded-full bg-secondary" aria-hidden="true" />
          Expenses
        </span>
      </div>
    </div>
  )
}

function ChartCard({
  trends,
  className = 'lg:col-span-8',
  onLogExpense,
}: {
  trends: MonthlyTrend[]
  className?: string
  onLogExpense?: () => void
}) {
  const { activeProperty } = useKodi()

  return (
    <motion.div
      variants={fading}
      className={`pulse-box rounded-md border border-border bg-surface shadow-card ${className}`}
    >
      <div className="flex flex-col gap-sm border-b border-border p-lg sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-section text-primary">Monthly Income vs. Expenses</h2>
          <p className="mt-xs text-label text-text-muted">
            {activeProperty.name} · live payments received against logged operating expenses.
          </p>
        </div>
        <StatusBadge tone="accent">
          <TrendingUp className="size-3" aria-hidden="true" />
          Live ledger · up to 12 months
        </StatusBadge>
      </div>
      <div className="p-lg">
        <IncomeExpenseChart trends={trends} onAction={onLogExpense} />
      </div>
    </motion.div>
  )
}

function SectionActionCard({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = 'default',
}: {
  icon: LucideIcon
  title: string
  description: string
  actionLabel: string
  onAction: () => void
  tone?: 'default' | 'danger'
}) {
  const isDanger = tone === 'danger'

  return (
    <article
      className={`pulse-box flex h-full flex-col rounded-md border bg-surface p-lg shadow-card ${
        isDanger ? 'border-danger/30' : 'border-border'
      }`}
    >
      <span
        className={`flex size-9 items-center justify-center rounded-md ${
          isDanger ? 'bg-danger/10 text-danger' : 'bg-accent-soft text-accent-text'
        }`}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <h3 className="mt-sm text-label text-text">{title}</h3>
      <p className="mt-xs flex-1 text-caption text-text-muted">{description}</p>
      <button
        type="button"
        onClick={onAction}
        className={`focus-ring mt-md inline-flex min-h-11 w-full items-center justify-between gap-xs rounded-sm border px-sm py-sm text-label ${
          isDanger
            ? 'border-danger/40 text-danger hover:border-danger hover:bg-danger/10'
            : 'border-border text-text hover:border-accent/60 hover:bg-surface-subtle'
        }`}
      >
        {actionLabel}
        <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
      </button>
    </article>
  )
}

function KplcAuditCard({
  className = 'lg:col-span-4',
  onLogExpense,
}: {
  className?: string
  onLogExpense?: () => void
}) {
  const { activeProperty, activePropertyMetrics } = useKodi()
  const directToken = activeProperty.electricityBillingMode === 'direct_token'
  const bulk = activePropertyMetrics.bulkKplcPaid
  const tenant = activePropertyMetrics.tenantElecBilled
  const water = activePropertyMetrics.waterRevenue
  const combined = tenant + water
  const combinedRecovery = bulk > 0 ? Math.round((combined / bulk) * 100) : 0
  const combinedTone: BadgeTone =
    bulk === 0 ? 'neutral' : combinedRecovery >= 100 ? 'success' : combinedRecovery >= 80 ? 'warning' : 'danger'
  const combinedBarClass =
    combinedTone === 'success'
      ? 'bg-success'
      : combinedTone === 'warning'
        ? 'bg-warning'
        : combinedTone === 'danger'
          ? 'bg-danger'
          : 'bg-border'
  const recovery = bulk > 0 ? Math.round((tenant / bulk) * 100) : 0
  const variance = tenant - bulk
  const recoveryTone =
    recovery >= 100 ? 'success' : recovery >= 80 ? 'warning' : 'danger'
  const recoveryBarClass =
    recoveryTone === 'success'
      ? 'bg-success'
      : recoveryTone === 'warning'
        ? 'bg-warning'
        : 'bg-danger'

  return (
    <motion.div
      variants={fading}
      className={`pulse-box rounded-md border border-border bg-surface shadow-card ${className}`}
    >
      <div className="flex items-center justify-between gap-sm border-b border-border p-lg">
        <div>
          <h2 className="text-section text-primary">KPLC & Water Recovery</h2>
          <p className="mt-xs text-label text-text-muted">Utility recovery audit</p>
        </div>
        <span className="flex size-9 items-center justify-center rounded-md bg-warning/10 text-warning">
          <Zap className="size-4" aria-hidden="true" />
        </span>
      </div>

      <div className="p-lg">
        {directToken ? (
          <div className="rounded-md border border-accent/40 bg-surface-subtle p-md">
            <StatusBadge tone="accent">Direct KPLC Tokens</StatusBadge>
            <p className="mt-sm text-body text-text-muted">
              Tenants purchase KPLC prepaid tokens directly. There is no bulk postpaid bill to
              reconcile for this building.
            </p>
          </div>
        ) : bulk > 0 ? (
          <>
            <div className="flex items-end justify-between gap-sm">
              <div>
                <p className="text-caption text-text-muted">Recovery rate</p>
                <p className="mt-xs font-mono text-kpi tabular-nums text-text">{recovery}%</p>
              </div>
              <StatusBadge tone={recoveryTone}>
                {variance >= 0 ? 'Recovered' : 'Under-recovered'}
              </StatusBadge>
            </div>

            <div className="mt-md h-2 overflow-hidden rounded-full bg-surface-subtle">
              <div
                className={`h-full rounded-full ${recoveryBarClass}`}
                style={{ width: `${Math.min(100, Math.max(0, recovery))}%` }}
              />
            </div>

            <dl className="mt-md space-y-sm">
              <div className="flex items-center justify-between gap-sm border-b border-border pb-sm">
                <dt className="text-label text-text-muted">Bulk KPLC paid</dt>
                <dd className="text-amount text-text">
                  <AnimatedNumber value={bulk} prefix="KES " />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-sm border-b border-border pb-sm">
                <dt className="text-label text-text-muted">Tenant electricity billed</dt>
                <dd className="text-amount text-text">
                  <AnimatedNumber value={tenant} prefix="KES " />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-label text-text-muted">Variance</dt>
                <dd
                  className={`text-amount ${
                    variance >= 0 ? 'text-success' : 'text-danger'
                  }`}
                >
                  <AnimatedNumber value={Math.abs(variance)} prefix="KES " />{' '}
                  {variance >= 0 ? 'surplus' : 'unrecovered'}
                </dd>
              </div>
            </dl>

            <p className="mt-md rounded-sm bg-background p-sm text-caption text-text-muted">
              Review security lighting, common-area load, and meter losses when recovery falls
              below 100%.
            </p>
          </>
        ) : (
          <div className="flex items-start gap-sm rounded-md border border-dashed border-border bg-background p-sm">
            <Zap className="mt-xs size-4 shrink-0 text-text-muted" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-label text-text">No bulk KPLC bill logged</p>
              <p className="text-caption text-text-muted">
                Log the KPLC expense to audit recovery against tenant billings.
              </p>
            </div>
            {onLogExpense ? (
              <button
                type="button"
                onClick={onLogExpense}
                className="focus-ring shrink-0 rounded-sm border border-border px-sm py-xs text-caption text-text hover:border-accent/60 hover:bg-surface-subtle"
              >
                Log bill
              </button>
            ) : null}
          </div>
        )}

        <div className="mt-lg border-t border-border pt-md">
          <div className="flex items-center justify-between gap-sm">
            <p className="text-caption uppercase tracking-wide text-text-muted">
              Water & combined utility spread
            </p>
            {bulk > 0 || combined > 0 ? (
              <StatusBadge tone={combinedTone}>{combinedRecovery}%</StatusBadge>
            ) : (
              <StatusBadge tone="neutral">No data</StatusBadge>
            )}
          </div>

          {bulk > 0 || combined > 0 ? (
            <>
              <div className="mt-md h-2 overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className={`h-full rounded-full ${combinedBarClass}`}
                  style={{ width: `${Math.min(100, Math.max(0, combinedRecovery))}%` }}
                />
              </div>

              <dl className="mt-md space-y-sm">
                <div className="flex items-center justify-between gap-sm border-b border-border pb-sm">
                  <dt className="text-label text-text-muted">Water sub-metered billed</dt>
                  <dd className="text-amount text-text">
                    <AnimatedNumber value={water} prefix="KES " />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-sm border-b border-border pb-sm">
                  <dt className="text-label text-text-muted">KPLC billed to tenants</dt>
                  <dd className="text-amount text-text">
                    <AnimatedNumber value={tenant} prefix="KES " />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-sm">
                  <dt className="text-label text-text-muted">Utility expenses logged</dt>
                  <dd className="text-amount text-text">
                    <AnimatedNumber value={bulk} prefix="KES " />
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="mt-sm text-caption text-text-muted">
              Utility recoveries appear once a water or KPLC bill is logged.
            </p>
          )}
        </div>
      </div>
    </motion.div>
  )
}

function ArrearsBreakdownCard({
  onInspectUnit,
}: {
  onInspectUnit: (unitId: string) => void
}) {
  const { activeProperty, activePropertyMetrics, activeUnitBillings, expenses } = useKodi()
  const metrics = activePropertyMetrics
  const recovery =
    metrics.grossExpected > 0
      ? Math.round((metrics.totalCollected / metrics.grossExpected) * 100)
      : 0
  const recoveryTone: BadgeTone =
    recovery >= 80 ? 'success' : recovery >= 50 ? 'warning' : 'danger'
  const recoveryBarClass =
    recovery >= 80 ? 'bg-success' : recovery >= 50 ? 'bg-warning' : 'bg-danger'
  const unpaidBillings = activeUnitBillings.filter((billing) => billing.balanceDue > 0)
  const topUnpaid = [...unpaidBillings]
    .sort((a, b) => b.balanceDue - a.balanceDue)
    .slice(0, 4)
  const utilityExpenses = expenses.filter(
    (expense) => expense.propertyId === activeProperty.id && expense.category === 'utilities',
  )
  const waterBulkLogged = utilityExpenses
    .filter((expense) => /water|borehole/i.test(expense.description))
    .reduce((sum, expense) => sum + expense.amount, 0)
  const kplcBulkLogged = utilityExpenses
    .filter((expense) => !/water|borehole/i.test(expense.description))
    .reduce((sum, expense) => sum + expense.amount, 0)
  const waterVariance = metrics.waterRevenue - waterBulkLogged
  const kplcVariance = metrics.tenantElecBilled - kplcBulkLogged
  const waterProgress =
    waterBulkLogged > 0
      ? Math.min(100, Math.round((metrics.waterRevenue / waterBulkLogged) * 100))
      : 0
  const kplcProgress =
    kplcBulkLogged > 0
      ? Math.min(100, Math.round((metrics.tenantElecBilled / kplcBulkLogged) * 100))
      : 0
  function varianceBadge(
    variance: number,
    bulk: number,
  ): { label: string; tone: BadgeTone } {
    if (bulk === 0) {
      return {
        label: variance > 0 ? `${formatKes(variance)} billed · no bulk bill` : 'No bulk bill',
        tone: 'neutral',
      }
    }

    return variance >= 0
      ? { label: `+${formatKes(variance)} surplus`, tone: 'success' }
      : { label: `${formatKes(Math.abs(variance))} unrecovered`, tone: 'danger' }
  }

  const waterBadge = varianceBadge(waterVariance, waterBulkLogged)
  const kplcBadge = varianceBadge(kplcVariance, kplcBulkLogged)

  return (
    <section
      aria-label="Arrears and collection breakdown"
      className="pulse-box mt-lg rounded-lg border border-border bg-surface shadow-card"
    >
      <div className="flex flex-col gap-sm border-b border-border p-lg sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-section text-primary">Arrears & Collection Breakdown</h2>
          <p className="mt-xs text-label text-text-muted">
            Collection recovery, unpaid unit balances, and utility recovery spread.
          </p>
        </div>
        <StatusBadge tone={recoveryTone}>{recovery}% collected</StatusBadge>
      </div>

      <div className="grid gap-lg p-lg lg:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <p className="text-label text-text">Collection recovery</p>
            <span className="text-amount text-text-muted">
              {formatKes(metrics.totalCollected)} / {formatKes(metrics.grossExpected)}
            </span>
          </div>
          <div className="mt-sm h-2 overflow-hidden rounded-full bg-surface-subtle">
            <div
              className={`h-full rounded-full ${recoveryBarClass}`}
              style={{ width: `${Math.min(100, Math.max(0, recovery))}%` }}
            />
          </div>
          <p className="mt-xs text-caption text-text-muted">
            {formatKes(metrics.totalArrears)} outstanding across {unpaidBillings.length}{' '}
            {unpaidBillings.length === 1 ? 'unit' : 'units'}.
          </p>

          <h3 className="mt-md text-label text-primary">Top unpaid units</h3>
          {topUnpaid.length > 0 ? (
            <ul className="mt-sm divide-y divide-border rounded-md border border-border">
              {topUnpaid.map((billing) => (
                <li key={billing.unit.id}>
                  <button
                    type="button"
                    onClick={() => onInspectUnit(billing.unit.id)}
                    aria-label={`Open invoice for unit ${billing.unit.unitNumber}`}
                    className="focus-ring flex w-full items-center justify-between gap-sm p-sm text-left hover:bg-surface-subtle"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-label text-text">
                        Unit {billing.unit.unitNumber} ·{' '}
                        {billing.unit.tenantName ?? 'Tenant'}
                      </span>
                      <span className="block text-caption text-text-muted">
                        {billing.status} · billed {formatKes(billing.totalBilled)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-xs">
                      <span className="text-amount text-danger">
                        {formatKes(billing.balanceDue)}
                      </span>
                      <ArrowUpRight className="size-3.5 text-text-muted" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-sm rounded-md border border-border bg-background p-sm text-caption text-text-muted">
              No outstanding balances. All units are settled.
            </p>
          )}
        </div>

        <div>
          <p className="rounded-sm bg-background p-sm text-caption text-text">
            Compares sub-metered water and KPLC charges billed to tenants against bulk utility
            bills logged for this building.
          </p>

          <div className="mt-md space-y-md">
            <div className="rounded-md border border-border bg-surface p-sm">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <p className="text-label text-text">
                  Water Recovery
                </p>
                <StatusBadge tone={waterBadge.tone}>{waterBadge.label}</StatusBadge>
              </div>

              <dl className="mt-sm space-y-xs">
                <div className="flex items-center justify-between gap-sm">
                  <dt className="text-caption text-text-muted">
                    Billed to Tenants
                  </dt>
                  <dd className="text-amount text-text">
                    {formatKes(metrics.waterRevenue)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-sm">
                  <dt className="text-caption text-text-muted">
                    Bulk Water Bill
                  </dt>
                  <dd className="text-amount text-text">
                    {formatKes(waterBulkLogged)}
                  </dd>
                </div>
              </dl>

              <div
                className="mt-sm h-2 overflow-hidden rounded-full bg-surface-subtle"
                role="progressbar"
                aria-label="Water billed to tenants against bulk water bill"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={waterProgress}
              >
                <div
                  className="h-full rounded-full bg-info"
                  style={{ width: `${waterProgress}%` }}
                />
              </div>
            </div>

            <div className="rounded-md border border-border bg-surface p-sm">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <p className="text-label text-text">
                  KPLC / Electricity Recovery
                </p>
                <StatusBadge tone={kplcBadge.tone}>{kplcBadge.label}</StatusBadge>
              </div>

              <dl className="mt-sm space-y-xs">
                <div className="flex items-center justify-between gap-sm">
                  <dt className="text-caption text-text-muted">
                    Billed to Tenants
                  </dt>
                  <dd className="text-amount text-text">
                    {formatKes(metrics.tenantElecBilled)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-sm">
                  <dt className="text-caption text-text-muted">
                    Bulk KPLC Bill
                  </dt>
                  <dd className="text-amount text-text">
                    {formatKes(kplcBulkLogged)}
                  </dd>
                </div>
              </dl>

              <div
                className="mt-sm h-2 overflow-hidden rounded-full bg-surface-subtle"
                role="progressbar"
                aria-label="KPLC billed to tenants against bulk KPLC bill"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={kplcProgress}
              >
                <div
                  className="h-full rounded-full bg-warning"
                  style={{ width: `${kplcProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text)
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  textarea.remove()

  return Promise.resolve()
}

function caretakerUrl(buildingId: string): string {
  return `${window.location.origin}/?caretaker=${buildingId}`
}

function modalInputClass(hasError = false): string {
  return `focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-secondary/40'
  }`
}

const floorLabelSuggestions = [
  'Ground Floor',
  'First Floor',
  'Second Floor',
  'Third Floor',
  'Fourth Floor',
  'Fifth Floor',
  'Rooftop',
]

const CUSTOM_FLOOR_OPTION = 'Custom...'

const unitTypeOptions = ['Bedsitter', '1 Bedroom', '2 Bedroom', '3 Bedroom', 'Shop']

function parseFloorLabel(value: string): number | null {
  const normalized = value.trim().toLowerCase()

  if (!normalized) {
    return null
  }

  const namedIndex = floorLabelSuggestions.findIndex(
    (label) => label.toLowerCase() === normalized,
  )

  if (namedIndex >= 0) {
    return namedIndex
  }

  const numeric = Number.parseInt(normalized, 10)
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null
}

function floorDisplayLabel(floor: number): string {
  return floorLabelSuggestions[floor] ?? `Floor ${floor}`
}

function BulkAddUnitsModal({ onClose }: { onClose: () => void }) {
  const { activeProperty, bulkAddUnits } = useKodi()
  const [blockPrefix, setBlockPrefix] = useState('A')
  const [startNumber, setStartNumber] = useState('1')
  const [endNumber, setEndNumber] = useState('10')
  const [floorLabel, setFloorLabel] = useState('Ground Floor')
  const [customFloorLabel, setCustomFloorLabel] = useState('')
  const [unitType, setUnitType] = useState('Bedsitter')
  const [rentAmount, setRentAmount] = useState('6500')
  const [garbageFee, setGarbageFee] = useState(String(activeProperty.garbageFeeMonthly || 300))
  const [billingMode, setBillingMode] = useState<'metered' | 'flat'>('metered')
  const [flatElectricityFee, setFlatElectricityFee] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<string | null>(null)

  const start = Number.parseInt(startNumber, 10)
  const end = Number.parseInt(endNumber, 10)
  const rent = Number(rentAmount)
  const isCustomFloor = floorLabel === CUSTOM_FLOOR_OPTION
  const effectiveFloorLabel = isCustomFloor ? customFloorLabel : floorLabel
  const parsedFloor = parseFloorLabel(effectiveFloorLabel)
  const validRange =
    Number.isFinite(start) && Number.isFinite(end) && start >= 1 && end >= start
  const prefixes = [
    ...new Set(
      blockPrefix
        .split(',')
        .map((prefix) => prefix.trim().toUpperCase())
        .filter(Boolean),
    ),
  ]
  const count = validRange ? (end - start + 1) * prefixes.length : 0
  const taken = new Set(
    activeProperty.units.map((unit) => unit.unitNumber.toUpperCase()),
  )
  const previewCodes: string[] = []
  const previewRanges: string[] = []
  let duplicates = 0

  if (validRange && prefixes.length > 0) {
    for (const prefix of prefixes) {
      const codes: string[] = []

      for (let index = start; index <= end; index += 1) {
        const code = `${prefix}${index}`

        if (taken.has(code)) {
          duplicates += 1
        } else {
          taken.add(code)
          previewCodes.push(code)
          codes.push(code)
        }
      }

      if (codes.length > 0) {
        previewRanges.push(
          codes.length === 1 ? codes[0] : `${codes[0]} – ${codes[codes.length - 1]}`,
        )
      }
    }
  }

  function handleSubmit() {
    setError('')

    try {
      const outcome = bulkAddUnits({
        blockPrefix,
        startNumber: start,
        endNumber: end,
        floor: parsedFloor ?? undefined,
        type: unitType,
        rentAmount: rent,
        garbageFeeMonthly: Number(garbageFee) || 0,
        billingMode,
        flatElectricityFee: flatElectricityFee.trim() ? Number(flatElectricityFee) : undefined,
      })

      setResult(
        `Created ${outcome.created.length} vacant ${
          outcome.created.length === 1 ? 'unit' : 'units'
        }${outcome.skipped.length > 0 ? ` · skipped ${outcome.skipped.length} existing` : ''}.`,
      )
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not add units.')
    }
  }

  return (
    <ModalShell
      titleId="bulk-units-title"
      kicker={`${activeProperty.name} · unit roster`}
      title="Bulk Add Units"
      icon={Layers}
      onClose={onClose}
    >
      <div className="mt-md space-y-md">
        <div className="grid gap-md sm:grid-cols-3">
          <div>
            <label htmlFor="bulk-prefix" className="text-caption text-text-muted">
              Block / Floor Prefix
            </label>
            <input
              id="bulk-prefix"
              value={blockPrefix}
              onChange={(event) => setBlockPrefix(event.target.value)}
              placeholder="e.g. F2- or C"
              autoFocus
              className={`${modalInputClass()} font-mono uppercase`}
            />
            <p className="mt-xs text-caption text-text-muted">
              Single prefix like F2- or C. Comma-separate for multiple blocks: 2A, 2B.
            </p>
          </div>
          <div>
            <label htmlFor="bulk-start" className="text-caption text-text-muted">
              Start Number
            </label>
            <input
              id="bulk-start"
              value={startNumber}
              onChange={(event) => setStartNumber(event.target.value)}
              inputMode="numeric"
              className={`${modalInputClass()} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="bulk-end" className="text-caption text-text-muted">
              End Number
            </label>
            <input
              id="bulk-end"
              value={endNumber}
              onChange={(event) => setEndNumber(event.target.value)}
              inputMode="numeric"
              className={`${modalInputClass()} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="bulk-floor" className="text-caption text-text-muted">
              Floor Label
            </label>
            <select
              id="bulk-floor"
              value={floorLabel}
              onChange={(event) => setFloorLabel(event.target.value)}
              className={modalInputClass()}
            >
              {floorLabelSuggestions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
              <option value={CUSTOM_FLOOR_OPTION}>{CUSTOM_FLOOR_OPTION}</option>
            </select>
            {isCustomFloor ? (
              <input
                id="bulk-floor-custom"
                value={customFloorLabel}
                onChange={(event) => setCustomFloorLabel(event.target.value)}
                placeholder="e.g. Mezzanine"
                aria-label="Custom floor label"
                className={modalInputClass()}
              />
            ) : null}
            <p className="mt-xs text-caption text-text-muted">
              {parsedFloor !== null
                ? `Saved as floor ${parsedFloor}.`
                : 'Unrecognised label: floor is derived from the unit code.'}
            </p>
          </div>
          <div>
            <label htmlFor="bulk-type" className="text-caption text-text-muted">
              Unit Type
            </label>
            <select
              id="bulk-type"
              value={unitType}
              onChange={(event) => setUnitType(event.target.value)}
              className={modalInputClass()}
            >
              {unitTypeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="bulk-rent" className="text-caption text-text-muted">
              Monthly Base Rent (KES)
            </label>
            <input
              id="bulk-rent"
              value={rentAmount}
              onChange={(event) => setRentAmount(event.target.value)}
              inputMode="decimal"
              placeholder="e.g. 6500"
              className={`${modalInputClass()} font-mono text-amount tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="bulk-garbage" className="text-caption text-text-muted">
              Monthly Garbage Fee (KES)
            </label>
            <input
              id="bulk-garbage"
              value={garbageFee}
              onChange={(event) => setGarbageFee(event.target.value)}
              inputMode="decimal"
              placeholder="e.g. 300"
              className={`${modalInputClass()} font-mono text-amount tabular-nums`}
            />
          </div>
        </div>

        <fieldset>
          <legend className="text-caption text-text-muted">Utility Billing Mode</legend>
          <div className="mt-xs grid grid-cols-2 gap-xs" role="group" aria-label="Utility billing mode">
            {(
              [
                { value: 'metered', label: 'Sub-metered' },
                { value: 'flat', label: 'Flat Fee' },
              ] as const
            ).map((option) => {
              const isActive = billingMode === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setBillingMode(option.value)}
                  className={`focus-ring rounded-full border px-sm py-xs text-caption ${
                    isActive
                      ? 'border-transparent bg-primary text-primary-contrast'
                      : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        {billingMode === 'flat' ? (
          <div>
            <label htmlFor="bulk-flat-electricity" className="text-caption text-text-muted">
              Flat Electricity Fee (KES/mo, optional)
            </label>
            <input
              id="bulk-flat-electricity"
              value={flatElectricityFee}
              onChange={(event) => setFlatElectricityFee(event.target.value)}
              inputMode="decimal"
              placeholder="e.g. 800"
              className={`${modalInputClass()} font-mono text-amount tabular-nums`}
            />
            <p className="mt-xs text-caption text-text-muted">
              Applied to the building as a fixed electricity fee. Water stays sub-metered per
              building rate.
            </p>
          </div>
        ) : null}

        <div
          aria-live="polite"
          className={`rounded-md border p-md ${
            validRange && previewCodes.length > 0
              ? 'border-accent/40 bg-accent-soft text-accent-text'
              : 'border-border bg-background text-text-muted'
          }`}
        >
          {validRange && prefixes.length > 0 ? (
            previewCodes.length > 0 ? (
              <p className="text-label">
                Creates {previewCodes.length} vacant{' '}
                {previewCodes.length === 1 ? 'unit' : 'units'}:{' '}
                <span className="font-mono">{previewRanges.join(', ')}</span>{' '}
                at {formatKes(Number.isFinite(rent) ? rent : 0)}/mo · {unitType}
                {parsedFloor !== null ? ` · ${floorDisplayLabel(parsedFloor)}` : ''}
                {duplicates > 0 ? ` · skips ${duplicates} existing` : ''}
              </p>
            ) : (
              <p className="text-label">
                All {count} unit codes already exist in {activeProperty.name}. Nothing to create.
              </p>
            )
          ) : (
            <p className="text-label">
              Enter a block prefix and a valid number range to preview the units.
            </p>
          )}
        </div>

        {error ? <p className="text-caption text-danger">{error}</p> : null}
        {result ? (
          <p className="rounded-sm border border-success/30 bg-success/10 px-sm py-xs text-caption text-success">
            {result}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {result ? 'Done' : 'Cancel'}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!validRange || previewCodes.length === 0}
            className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            <Plus className="size-4" aria-hidden="true" />
            Create {previewCodes.length} Units
          </Button>
        </div>
      </div>
    </ModalShell>
  )
}

function CaretakerPinModal({ onClose }: { onClose: () => void }) {
  const { caretakerPin, updateCaretakerPin } = useKodi()
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  function handleSave() {
    setError('')
    setSaved(false)

    if (pin !== confirmPin) {
      setError('The two PIN entries do not match.')
      return
    }

    try {
      updateCaretakerPin(pin)
      setSaved(true)
      setPin('')
      setConfirmPin('')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the PIN.')
    }
  }

  return (
    <ModalShell
      titleId="caretaker-pin-title"
      kicker="Caretaker access lock"
      title="Landlord PIN"
      icon={KeyRound}
      onClose={onClose}
      maxWidth="max-w-mobile"
    >
      <div className="mt-md space-y-md">
        <p className="text-body text-text-muted">
          The 4-digit PIN unlocks the full landlord dashboard from caretaker mode. It is stored on
          this device in localStorage.
        </p>
        <div className="flex items-center justify-between gap-sm rounded-sm border border-border bg-background px-sm py-xs">
          <span className="text-caption text-text-muted">Current PIN</span>
          <span className="font-mono text-amount tabular-nums text-text">
            {'•'.repeat(caretakerPin.length)}
          </span>
        </div>

        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="caretaker-pin-new" className="text-caption text-text-muted">
              New PIN
            </label>
            <input
              id="caretaker-pin-new"
              value={pin}
              onChange={(event) => {
                setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                setError('')
                setSaved(false)
              }}
              inputMode="numeric"
              autoComplete="off"
              placeholder="••••"
              maxLength={4}
              className={`${modalInputClass()} text-center font-mono text-kpi tracking-[0.5em]`}
            />
          </div>
          <div>
            <label htmlFor="caretaker-pin-confirm" className="text-caption text-text-muted">
              Confirm PIN
            </label>
            <input
              id="caretaker-pin-confirm"
              value={confirmPin}
              onChange={(event) => {
                setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                setError('')
                setSaved(false)
              }}
              inputMode="numeric"
              autoComplete="off"
              placeholder="••••"
              maxLength={4}
              className={`${modalInputClass()} text-center font-mono text-kpi tracking-[0.5em]`}
            />
          </div>
        </div>

        {error ? <p className="text-caption text-danger">{error}</p> : null}
        {saved ? (
          <p className="rounded-sm border border-success/30 bg-success/10 px-sm py-xs text-caption text-success">
            PIN updated. Caretakers will need the new PIN to unlock.
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            onClick={handleSave}
            disabled={pin.length !== 4 || confirmPin.length !== 4}
            className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            Save PIN
          </Button>
        </div>
      </div>
    </ModalShell>
  )
}

function CaretakerTeamModal({ onClose }: { onClose: () => void }) {
  const {
    activeProperty,
    caretakerStaff,
    addCaretakerStaff,
    setCaretakerStaffActive,
    resetCaretakerPin,
  } = useKodi()
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [linkCopied, setLinkCopied] = useState(false)
  const [pinResetStaffId, setPinResetStaffId] = useState<string | null>(null)
  const [pinResetValue, setPinResetValue] = useState('')
  const [pinResetConfirm, setPinResetConfirm] = useState('')
  const [pinResetBusy, setPinResetBusy] = useState(false)
  const [pinResetError, setPinResetError] = useState('')
  const [pinResetMessage, setPinResetMessage] = useState('')
  const staff = caretakerStaff.filter((entry) => entry.buildingId === activeProperty.id)
  const activeStaff = staff.filter((entry) => entry.isActive)
  const fieldLink = caretakerUrl(activeProperty.id)

  function handleAdd() {
    setError('')

    if (pin !== confirmPin) {
      setError('The two PIN entries do not match.')
      return
    }

    try {
      addCaretakerStaff({
        fullName,
        phone: phone.trim() || undefined,
        accessPin: pin,
      })
      setFullName('')
      setPhone('')
      setPin('')
      setConfirmPin('')
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : 'Could not add the caretaker.')
    }
  }

  async function handleResetPin(entry: CaretakerStaff) {
    setPinResetError('')
    setPinResetMessage('')

    if (!/^\d{4}$/.test(pinResetValue)) {
      setPinResetError('Enter a new 4-digit PIN.')
      return
    }

    if (pinResetValue !== pinResetConfirm) {
      setPinResetError('The two PIN entries do not match.')
      return
    }

    setPinResetBusy(true)

    try {
      await resetCaretakerPin(entry.id, pinResetValue)
      setPinResetMessage(
        `PIN reset for ${entry.fullName}. Share the new PIN privately with the caretaker.`,
      )
      setPinResetStaffId(null)
      setPinResetValue('')
      setPinResetConfirm('')
    } catch (resetError) {
      setPinResetError(
        resetError instanceof Error ? resetError.message : 'Could not reset the caretaker PIN.',
      )
    } finally {
      setPinResetBusy(false)
    }
  }

  function handleCopyLink() {
    void copyText(fieldLink).then(() => {
      setLinkCopied(true)
      window.setTimeout(() => setLinkCopied(false), 2000)
    })
  }

  return (
    <ModalShell
      titleId="caretaker-team-title"
      kicker={`${activeProperty.name} · field operations`}
      title="Caretaker Team"
      icon={Users}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="mt-md space-y-md">
        <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-accent/40 bg-accent-soft p-sm">
          <div className="min-w-0">
            <p className="text-label text-accent-text">Caretaker Field Link</p>
            <p className="mt-xs break-all font-mono text-caption text-accent-text">
              {fieldLink}
            </p>
          </div>
          <Button variant="secondary" onClick={handleCopyLink} className="shrink-0">
            {linkCopied ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {linkCopied ? 'Link Copied' : 'Copy Link'}
          </Button>
        </div>

        <div>
          <div className="flex items-center justify-between gap-sm">
            <h3 className="text-label text-primary">Named caretakers</h3>
            <StatusBadge tone={activeStaff.length > 0 ? 'success' : 'warning'}>
              {activeStaff.length} on duty
            </StatusBadge>
          </div>

          {staff.length === 0 ? (
            <p className="mt-sm rounded-md border border-border bg-background p-sm text-caption text-text-muted">
              No named caretakers yet. Until you add one, the field link opens with the
              landlord PIN as the fallback gate.
            </p>
          ) : (
            <ul className="mt-sm divide-y divide-border rounded-md border border-border">
              {staff.map((entry) => (
                <li key={entry.id} className="p-sm">
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <div className="min-w-0">
                      <p className="text-label text-text">{entry.fullName}</p>
                      <p className="text-caption text-text-muted">
                        {entry.phone ?? 'No phone'} · PIN {'•'.repeat(4)} · added{' '}
                        {formatDate(entry.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-xs">
                      <StatusBadge tone={entry.isActive ? 'success' : 'neutral'}>
                        {entry.isActive ? 'On duty' : 'Inactive'}
                      </StatusBadge>
                      <button
                        type="button"
                        onClick={() => {
                          setPinResetStaffId(
                            pinResetStaffId === entry.id ? null : entry.id,
                          )
                          setPinResetValue('')
                          setPinResetConfirm('')
                          setPinResetError('')
                          setPinResetMessage('')
                        }}
                        aria-expanded={pinResetStaffId === entry.id}
                        className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
                      >
                        <KeyRound className="size-3" aria-hidden="true" />
                        Reset PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => setCaretakerStaffActive(entry.id, !entry.isActive)}
                        className={`focus-ring rounded-full border px-sm py-xs text-caption ${
                          entry.isActive
                            ? 'border-danger/40 bg-danger/5 text-danger hover:border-danger'
                            : 'border-success/40 bg-success/10 text-success hover:border-success'
                        }`}
                      >
                        {entry.isActive ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </div>
                  </div>

                  {pinResetStaffId === entry.id ? (
                    <div className="mt-sm rounded-sm border border-accent/40 bg-accent-soft p-sm">
                      <label
                        htmlFor={`caretaker-reset-pin-${entry.id}`}
                        className="text-caption text-accent-text"
                      >
                        4-Digit PIN for {entry.fullName}
                      </label>
                      <div className="mt-xs flex flex-wrap items-center gap-xs">
                        <input
                          id={`caretaker-reset-pin-${entry.id}`}
                          value={pinResetValue}
                          onChange={(event) => {
                            setPinResetValue(event.target.value.replace(/\D/g, '').slice(0, 4))
                            setPinResetError('')
                          }}
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={4}
                          placeholder="••••"
                          autoFocus
                          className="focus-ring w-28 rounded-sm border border-border bg-surface px-sm py-xs text-center font-mono tracking-[0.4em] text-text"
                        />
                      </div>
                      <label
                        htmlFor={`caretaker-reset-pin-confirm-${entry.id}`}
                        className="mt-xs block text-caption text-accent-text"
                      >
                        Confirm 4-Digit PIN
                      </label>
                      <div className="mt-xs flex flex-wrap items-center gap-xs">
                        <input
                          id={`caretaker-reset-pin-confirm-${entry.id}`}
                          value={pinResetConfirm}
                          onChange={(event) => {
                            setPinResetConfirm(event.target.value.replace(/\D/g, '').slice(0, 4))
                            setPinResetError('')
                          }}
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={4}
                          placeholder="••••"
                          className="focus-ring w-28 rounded-sm border border-border bg-surface px-sm py-xs text-center font-mono tracking-[0.4em] text-text"
                        />
                        <Button
                          onClick={() => {
                            void handleResetPin(entry)
                          }}
                          disabled={
                            pinResetBusy ||
                            pinResetValue.length !== 4 ||
                            pinResetConfirm.length !== 4
                          }
                          className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                        >
                          {pinResetBusy ? 'Saving…' : 'Save PIN'}
                        </Button>
                        <button
                          type="button"
                          onClick={() => {
                            setPinResetStaffId(null)
                            setPinResetValue('')
                            setPinResetConfirm('')
                            setPinResetError('')
                          }}
                          className="focus-ring rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:text-text"
                        >
                          Cancel
                        </button>
                      </div>
                      {pinResetValue &&
                      pinResetConfirm &&
                      pinResetValue !== pinResetConfirm ? (
                        <p className="mt-xs text-caption text-danger">
                          The two PIN entries do not match.
                        </p>
                      ) : null}
                      {pinResetError ? (
                        <p className="mt-xs text-caption text-danger">{pinResetError}</p>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {pinResetMessage ? (
            <p className="mt-sm rounded-sm border border-success/30 bg-success/10 px-sm py-xs text-caption text-success">
              {pinResetMessage}
            </p>
          ) : null}
        </div>

        <div className="rounded-md border border-border bg-background p-md">
          <h3 className="text-label text-primary">Add a named caretaker</h3>
          <div className="mt-sm grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="caretaker-name" className="text-caption text-text-muted">
                Full name
              </label>
              <input
                id="caretaker-name"
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value)
                  setError('')
                }}
                placeholder="e.g. John Mwangi"
                className={modalInputClass()}
              />
            </div>
            <div>
              <label htmlFor="caretaker-phone" className="text-caption text-text-muted">
                Phone (optional)
              </label>
              <input
                id="caretaker-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                inputMode="tel"
                placeholder="0712 345 678"
                className={modalInputClass()}
              />
            </div>
          </div>
          <div className="mt-md grid max-w-[26rem] gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="caretaker-staff-pin" className="text-caption text-text-muted">
                4-Digit PIN
              </label>
              <input
                id="caretaker-staff-pin"
                value={pin}
                onChange={(event) => {
                  setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                  setError('')
                }}
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                placeholder="••••"
                className={`${modalInputClass()} text-center font-mono text-kpi tracking-[0.5em]`}
              />
            </div>
            <div>
              <label
                htmlFor="caretaker-staff-pin-confirm"
                className="text-caption text-text-muted"
              >
                Confirm 4-Digit PIN
              </label>
              <input
                id="caretaker-staff-pin-confirm"
                value={confirmPin}
                onChange={(event) => {
                  setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                  setError('')
                }}
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                placeholder="••••"
                className={`${modalInputClass()} text-center font-mono text-kpi tracking-[0.5em]`}
              />
            </div>
          </div>
          {pin && confirmPin && pin !== confirmPin ? (
            <p className="mt-sm text-caption text-danger">The two PIN entries do not match.</p>
          ) : null}

          {error ? <p className="mt-sm text-caption text-danger">{error}</p> : null}

          <div className="mt-md flex justify-end">
            <Button
              onClick={handleAdd}
              disabled={!fullName.trim() || pin.length !== 4 || confirmPin.length !== 4}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Caretaker
            </Button>
          </div>
        </div>

        <p className="text-caption text-text-muted">
          Every field action (meter readings, repairs, occupancy changes) is attributed to the
          caretaker who signs in on the field link and written to the Audit Log.
        </p>
      </div>
    </ModalShell>
  )
}

function ResetWorkspaceModal({ onClose }: { onClose: () => void }) {
  const { resetWorkspaceData, user } = useKodi()
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleReset() {
    if (confirmation !== 'RESET') {
      return
    }

    setBusy(true)
    setError('')

    try {
      await resetWorkspaceData()
      onClose()
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Could not reset workspace.')
      setBusy(false)
    }
  }

  return (
    <ModalShell
      titleId="reset-workspace-title"
      kicker="Guarded workspace action"
      title="Reset Workspace Data"
      icon={ShieldAlert}
      onClose={onClose}
      maxWidth="max-w-copy"
    >
      <div className="mt-md space-y-md">
        <div className="rounded-md border border-danger/30 bg-danger/10 p-md text-caption text-danger">
          This permanently deletes every building, unit, payment, and expense in this portfolio
          {user ? ' from Supabase' : ' from this session'}. Use it to clear sample data before
          onboarding real apartments. This cannot be undone.
        </div>

        <div>
          <label htmlFor="reset-confirmation" className="text-caption text-text-muted">
            Type <span className="font-mono text-danger">RESET</span> to confirm
          </label>
          <input
            id="reset-confirmation"
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value)
              setError('')
            }}
            autoComplete="off"
            placeholder="RESET"
            autoFocus
            className={`${modalInputClass()} font-mono uppercase`}
          />
        </div>

        {error ? <p className="text-caption text-danger">{error}</p> : null}

        <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              void handleReset()
            }}
            disabled={confirmation !== 'RESET' || busy}
            className="border border-danger bg-danger text-primary-contrast hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            <ShieldAlert className="size-4" aria-hidden="true" />
            {busy ? 'Resetting…' : 'Delete Workspace Data'}
          </Button>
        </div>
      </div>
    </ModalShell>
  )
}

type ReminderStage = 1 | 2 | 3 | 4

interface ReminderStageMeta {
  label: string
  window: string
  tone: BadgeTone
  summary: string
}

const reminderStageMeta: Record<ReminderStage, ReminderStageMeta> = {
  1: {
    label: 'Friendly Due Notice',
    window: 'Days 1–5',
    tone: 'success',
    summary: 'Polite itemized notice with Paybill/Till details and the M-Pesa STK link.',
  },
  2: {
    label: 'Overdue Nudge',
    window: 'Days 6–10',
    tone: 'warning',
    summary: 'Firm reminder of the unpaid balance and the late-penalty policy.',
  },
  3: {
    label: 'Final Demand Notice',
    window: 'Days 11–15+',
    tone: 'danger',
    summary: 'Formal final notice with arrears and penalty breakdown before lease action.',
  },
  4: {
    label: 'Cleared Receipt Confirmation',
    window: 'Balance settled',
    tone: 'accent',
    summary: 'Thank-you confirmation for tenants whose balance is fully cleared.',
  },
}

const reminderStages: ReminderStage[] = [1, 2, 3, 4]

function suggestedReminderStage(dayOfMonth: number, balanceDue: number): ReminderStage {
  if (balanceDue <= 0) {
    return 4
  }

  if (dayOfMonth <= 5) {
    return 1
  }

  if (dayOfMonth <= 10) {
    return 2
  }

  return 3
}

function settlementChannel(property: Property, unitNumber: string): string {
  const shortcode = property.accountOrShortcode || 'your shortcode'

  if (property.settlementType === 'till') {
    return `M-Pesa Till ${shortcode}`
  }

  if (property.settlementType === 'bank') {
    return `Bank transfer · ${property.payingBank || 'your bank'} · Account ${shortcode}`
  }

  return `M-Pesa Paybill ${shortcode} · Account ${unitNumber}`
}

function reminderMessage(
  stage: ReminderStage,
  property: Property,
  billing: UnitBilling,
): string {
  const unit = billing.unit
  const tenant = unit.tenantName ?? 'tenant'
  const payLink = `${window.location.origin}/?pay=${unit.id}`
  const payInfo = settlementChannel(property, unit.unitNumber)
  const penalty = Math.round((billing.balanceDue * property.latePenaltyPercent) / 100)

  if (stage === 4) {
    return [
      `Hello ${tenant},`,
      '',
      `Thank you! Your account for Unit ${unit.unitNumber} at ${property.name} is fully settled.`,
      billing.lastPayment
        ? `Last payment received: ${formatKes(billing.lastPayment.amount)} on ${formatDate(billing.lastPayment.date)}.`
        : 'No balance is outstanding on your account.',
      '',
      `For any queries contact ${property.contactPhone || 'the management'}.`,
    ].join('\n')
  }

  const heading =
    stage === 1
      ? `Rent due notice · ${property.name} · Unit ${unit.unitNumber}`
      : stage === 2
        ? `Overdue rent reminder · ${property.name} · Unit ${unit.unitNumber}`
        : `FINAL DEMAND NOTICE · ${property.name} · Unit ${unit.unitNumber}`

  const lines = [
    `Hello ${tenant},`,
    '',
    heading,
    '',
    `Outstanding balance: ${formatKes(billing.balanceDue)}`,
    'Breakdown:',
    ...billing.lineItems.map((item) => `- ${item.description}: ${formatKes(item.amount)}`),
    ...(billing.totalPaid > 0
      ? [`- Payments received: -${formatKes(billing.totalPaid)}`]
      : []),
  ]

  if (stage === 1) {
    lines.push(
      '',
      'Your rent for this month is now due. Kindly settle at your earliest convenience.',
      `Pay via ${payInfo}`,
      `or securely online: ${payLink}`,
      '',
      'Thank you for keeping your account current.',
    )
  } else if (stage === 2) {
    lines.push(
      '',
      `Our records show the balance above is past due.${
        property.latePenaltyPercent > 0
          ? ` A late penalty of ${property.latePenaltyPercent}% applies to overdue balances.`
          : ''
      }`,
      `Pay via ${payInfo}`,
      `or securely online: ${payLink}`,
      '',
      'Please settle to avoid further penalties.',
    )
  } else {
    lines.push(
      '',
      'This is a formal FINAL NOTICE before late-penalty charges and lease action.',
      ...(property.latePenaltyPercent > 0
        ? [
            `Accrued late penalty (${property.latePenaltyPercent}%): ${formatKes(penalty)}`,
            `Total payable now: ${formatKes(billing.balanceDue + penalty)}`,
          ]
        : ['No late penalty is currently configured for this building.']),
      `Pay via ${payInfo}`,
      `or securely online: ${payLink}`,
      '',
      'Settle within 48 hours to avoid escalation.',
    )
  }

  return lines.join('\n')
}

function whatsappHref(phone: string | null | undefined, message: string): string | null {
  const normalized = normalizeKenyanPhone(phone)
  return normalized
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
    : null
}

function SendRemindersModal({ onClose }: { onClose: () => void }) {
  const { activeProperty, activeUnitBillings, logAudit } = useKodi()
  const today = new Date()
  const dayOfMonth = today.getDate()
  const unpaid = activeUnitBillings
    .filter((billing) => billing.unit.status === 'occupied' && billing.balanceDue > 0)
    .sort((a, b) => b.balanceDue - a.balanceDue)
  const cleared = activeUnitBillings
    .filter((billing) => billing.unit.status === 'occupied' && billing.balanceDue <= 0)
    .sort((a, b) => a.unit.unitNumber.localeCompare(b.unit.unitNumber))
  const suggested = suggestedReminderStage(dayOfMonth, unpaid[0]?.balanceDue ?? 0)
  const [stage, setStage] = useState<ReminderStage>(suggested)
  const [copiedUnitId, setCopiedUnitId] = useState<string | null>(null)
  const [copiedAll, setCopiedAll] = useState(false)
  const meta = reminderStageMeta[stage]
  const stageBillings = stage === 4 ? cleared : unpaid
  const totalDue = unpaid.reduce((sum, billing) => sum + billing.balanceDue, 0)
  const stageTotal = stageBillings.reduce(
    (sum, billing) => sum + billing.balanceDue,
    0,
  )

  function countFor(target: ReminderStage): number {
    return target === 4 ? cleared.length : unpaid.length
  }

  function logDispatch(billing: UnitBilling, via: 'WhatsApp' | 'copy') {
    logAudit({
      buildingId: activeProperty.id,
      unitId: billing.unit.id,
      unitCode: billing.unit.unitNumber,
      actionType: 'sms_batch',
      summary: `Stage ${stage} ${meta.label} ${
        via === 'WhatsApp' ? 'sent' : 'copied'
      } · Unit ${billing.unit.unitNumber} · ${billing.unit.tenantName ?? 'Tenant'} · ${formatKes(
        billing.balanceDue,
      )} ${stage === 4 ? 'settled' : 'outstanding'}.`,
    })
  }

  function handleCopy(billing: UnitBilling) {
    void copyText(reminderMessage(stage, activeProperty, billing)).then(() => {
      setCopiedUnitId(billing.unit.id)
      window.setTimeout(() => setCopiedUnitId(null), 2000)
      logDispatch(billing, 'copy')
    })
  }

  function handleCopyAll() {
    const text = stageBillings
      .map((billing) => reminderMessage(stage, activeProperty, billing))
      .join('\n\n---\n\n')

    void copyText(text).then(() => {
      setCopiedAll(true)
      window.setTimeout(() => setCopiedAll(false), 2000)
      logAudit({
        buildingId: activeProperty.id,
        actionType: 'sms_batch',
        summary: `Stage ${stage} ${meta.label} batch copied · ${
          stageBillings.length
        } ${stageBillings.length === 1 ? 'tenant' : 'tenants'} · ${formatKes(
          stageTotal,
        )} ${stage === 4 ? 'settled' : 'outstanding'}.`,
      })
    })
  }

  return (
    <ModalShell
      titleId="send-reminders-title"
      kicker={`${activeProperty.name} · 4-stage arrears ladder`}
      title="Send Payment Reminders"
      icon={Bell}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="mt-md space-y-md">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <p className="text-body text-text-muted">
            {unpaid.length} {unpaid.length === 1 ? 'unit has' : 'units have'} an
            outstanding balance · {formatKes(totalDue)} total · {cleared.length} cleared.
          </p>
          <Button
            variant="secondary"
            onClick={handleCopyAll}
            disabled={stageBillings.length === 0}
          >
            {copiedAll ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copiedAll ? 'Copied Stage Messages' : 'Copy All Stage Messages'}
          </Button>
        </div>

        <p className="rounded-md border border-accent/40 bg-accent-soft px-sm py-xs text-caption text-accent-text">
          Today is {formatDate(today.toISOString())} · day {dayOfMonth} of the month.
          Suggested stage:{' '}
          <span className="font-semibold">
            Stage {suggested} · {reminderStageMeta[suggested].label}
          </span>{' '}
          from the current day and unit balances.
        </p>

        <div className="flex flex-wrap gap-xs" role="tablist" aria-label="Reminder stage">
          {reminderStages.map((option) => {
            const optionMeta = reminderStageMeta[option]
            const isActive = stage === option

            return (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setStage(option)}
                className={`focus-ring rounded-full border px-sm py-xs text-caption ${
                  isActive
                    ? 'border-transparent bg-primary text-primary-contrast'
                    : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                }`}
              >
                Stage {option} · {optionMeta.label} · {countFor(option)}
                <span className="block text-[10px] font-normal opacity-70">
                  {optionMeta.window}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-sm">
          <p className="text-caption text-text-muted">{meta.summary}</p>
          <StatusBadge tone={meta.tone}>
            Stage {stage} · {meta.window}
          </StatusBadge>
        </div>

        {stageBillings.length === 0 ? (
          <p className="rounded-md border border-border bg-background p-md text-caption text-text-muted">
            {stage === 4
              ? 'No cleared tenants to thank yet.'
              : 'No outstanding balances in this building. Nothing to remind.'}
          </p>
        ) : (
          <ul className="max-h-[26rem] space-y-sm overflow-y-auto pr-xs">
            {stageBillings.map((billing) => {
              const message = reminderMessage(stage, activeProperty, billing)
              const phone =
                billing.unit.tenantPhone ?? billing.unit.secondaryPhones[0] ?? ''
              const href = whatsappHref(phone, message)
              const penalty = Math.round(
                (billing.balanceDue * activeProperty.latePenaltyPercent) / 100,
              )

              return (
                <li
                  key={billing.unit.id}
                  className="rounded-md border border-border bg-background p-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <p className="text-label text-text">
                        Unit {billing.unit.unitNumber} ·{' '}
                        {billing.unit.tenantName ?? 'Tenant'}
                      </p>
                      <p className="text-caption text-text-muted">
                        {phone || 'No phone on file'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-xs">
                      <span
                        className={`text-amount ${
                          billing.balanceDue > 0 ? 'text-danger' : 'text-success'
                        }`}
                      >
                        {formatKes(billing.balanceDue)}
                      </span>
                      {stage === 3 && activeProperty.latePenaltyPercent > 0 ? (
                        <StatusBadge tone="danger">+{formatKes(penalty)} penalty</StatusBadge>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleCopy(billing)}
                        className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
                      >
                        {copiedUnitId === billing.unit.id ? (
                          <Check className="size-3" aria-hidden="true" />
                        ) : (
                          <Copy className="size-3" aria-hidden="true" />
                        )}
                        {copiedUnitId === billing.unit.id ? 'Copied' : 'Copy'}
                      </button>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => logDispatch(billing, 'WhatsApp')}
                          className="focus-ring inline-flex items-center gap-xs rounded-full border border-success/40 bg-success/10 px-sm py-xs text-caption text-success hover:border-success"
                        >
                          <Send className="size-3" aria-hidden="true" />
                          WhatsApp
                        </a>
                      ) : (
                        <span className="rounded-full border border-border bg-surface-subtle px-sm py-xs text-caption text-text-muted">
                          Add a valid phone
                        </span>
                      )}
                    </div>
                  </div>

                  {stage === 3 ? (
                    <div className="mt-sm grid gap-xs rounded-sm border border-danger/30 bg-danger/5 p-sm text-caption text-danger sm:grid-cols-3">
                      <span>
                        Arrears: <span className="font-mono">{formatKes(billing.balanceDue)}</span>
                      </span>
                      <span>
                        Penalty ({activeProperty.latePenaltyPercent}%):{' '}
                        <span className="font-mono">{formatKes(penalty)}</span>
                      </span>
                      <span>
                        Total:{' '}
                        <span className="font-mono font-semibold">
                          {formatKes(billing.balanceDue + penalty)}
                        </span>
                      </span>
                    </div>
                  ) : null}

                  <details className="mt-sm border-t border-border pt-xs">
                    <summary className="cursor-pointer text-caption text-text-muted">
                      Message preview
                    </summary>
                    <pre className="mt-xs max-h-40 overflow-y-auto whitespace-pre-wrap rounded-sm bg-surface p-sm font-sans text-caption text-text-muted">
                      {message}
                    </pre>
                  </details>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </ModalShell>
  )
}

interface SmartAlert {
  id: string
  tone: BadgeTone
  icon: LucideIcon
  title: string
  detail: string
  actionLabel?: string
  onAction?: () => void
}

const smartAlertToneClasses: Record<BadgeTone, string> = {
  success: 'border-success/30 bg-success-soft text-success',
  warning: 'border-warning/40 bg-warning-soft text-warning',
  danger: 'border-danger/30 bg-danger-soft text-danger',
  accent: 'border-accent/40 bg-accent-soft text-accent-text',
  neutral: 'border-border bg-surface-subtle text-text-muted',
}

function deadlineCountdown(daysLeft: number): string {
  if (daysLeft === 0) {
    return 'today'
  }

  return `in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`
}

function ComplianceAlertStrip({
  onOpenKra,
  onOpenRepairs,
  onReviewKyc,
}: {
  onOpenKra: () => void
  onOpenRepairs: () => void
  onReviewKyc: () => void
}) {
  const { activeProperty, maintenanceTickets } = useKodi()
  const [dismissed, setDismissed] = useState<string[]>([])
  const now = new Date()
  const deadlines = kraDeadlineSnapshot(now)
  const missingKyc = activeProperty.units.filter(
    (unit) =>
      unit.status === 'occupied' && (!unit.nationalId.trim() || !unit.tenantPhone?.trim()),
  )
  const staleRepairs = maintenanceTickets.filter((ticket) => {
    if (ticket.buildingId !== activeProperty.id || ticket.status === 'resolved') {
      return false
    }

    const createdAt = new Date(ticket.createdAt).getTime()
    return Number.isFinite(createdAt) && now.getTime() - createdAt > 48 * 60 * 60 * 1000
  })

  const alerts: SmartAlert[] = [
    {
      id: 'kra-mri',
      tone: deadlines.mri.daysLeft <= 3 ? 'danger' : 'warning',
      icon: CalendarDays,
      title: `7.5% MRI return & payment due ${deadlineCountdown(
        deadlines.mri.daysLeft,
      )} (${formatDate(deadlines.mri.dueDate.toISOString())})`,
      detail: 'File and pay via KRA iTax / eRITS on or before the 20th.',
      actionLabel: 'Open KRA Center',
      onAction: onOpenKra,
    },
    {
      id: 'kra-levy',
      tone: deadlines.levy.daysLeft <= 3 ? 'danger' : 'accent',
      icon: Landmark,
      title: `1.5% Housing Levy due ${deadlineCountdown(
        deadlines.levy.daysLeft,
      )} (${formatDate(deadlines.levy.dueDate.toISOString())})`,
      detail: 'Remit by the 9th working day of the following month.',
      actionLabel: 'Open KRA Center',
      onAction: onOpenKra,
    },
  ]

  if (missingKyc.length > 0) {
    alerts.push({
      id: 'kyc',
      tone: 'danger',
      icon: ShieldAlert,
      title: `${missingKyc.length} occupied ${
        missingKyc.length === 1 ? 'unit is' : 'units are'
      } missing KYC details`,
      detail: `National ID or phone missing: ${missingKyc
        .slice(0, 4)
        .map((unit) => unit.unitNumber)
        .join(', ')}${missingKyc.length > 4 ? '…' : ''}`,
      actionLabel: 'Review occupied units',
      onAction: onReviewKyc,
    })
  }

  if (staleRepairs.length > 0) {
    alerts.push({
      id: 'repairs',
      tone: 'warning',
      icon: Wrench,
      title: `${staleRepairs.length} repair ${
        staleRepairs.length === 1 ? 'ticket has' : 'tickets have'
      } been open for over 48 hours`,
      detail: 'Unresolved maintenance older than two days.',
      actionLabel: 'Open Repairs',
      onAction: onOpenRepairs,
    })
  }

  const visible = alerts.filter((alert) => !dismissed.includes(alert.id))

  if (visible.length === 0) {
    return null
  }

  return (
    <section
      aria-label="Compliance and tenancy alerts"
      className="mt-lg rounded-lg border border-border bg-surface p-md shadow-card"
    >
      <div className="flex items-center justify-between gap-sm">
        <p className="text-caption uppercase tracking-wide text-text-muted">
          Compliance & tenancy alerts
        </p>
        <StatusBadge tone="neutral">{visible.length} active</StatusBadge>
      </div>
      <ul className="mt-sm grid gap-sm md:grid-cols-2">
        {visible.map((alert) => {
          const Icon = alert.icon
          const action = alert.onAction
          const actionLabel = alert.actionLabel

          return (
            <li
              key={alert.id}
              className={`flex items-start gap-sm rounded-md border p-sm ${smartAlertToneClasses[alert.tone]}`}
            >
              <Icon className="mt-xs size-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-label">{alert.title}</p>
                <p className="text-caption font-normal opacity-80">{alert.detail}</p>
                {actionLabel && action ? (
                  <button
                    type="button"
                    onClick={action}
                    className="focus-ring mt-xs inline-flex items-center gap-xs rounded-full border border-current px-sm py-xs text-caption hover:bg-surface/60"
                  >
                    {actionLabel}
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setDismissed((current) => [...current, alert.id])}
                aria-label={`Dismiss ${alert.title}`}
                className="focus-ring shrink-0 rounded-sm p-xs opacity-70 hover:opacity-100"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function billingPeriodLabel(property: Property): string {
  return property.billingCycleStartedAt
    ? `Billing period since ${formatDate(property.billingCycleStartedAt)}`
    : 'Current billing period · all recorded activity'
}

function lineAmount(
  billing: UnitBilling,
  type: 'rent' | 'water' | 'electricity' | 'garbage',
): number {
  return billing.lineItems
    .filter((item) => item.type === type)
    .reduce((sum, item) => sum + item.amount, 0)
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function reportFileSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'building'
}

function OwnerStatementPrintDocument({ onDone }: { onDone: () => void }) {
  const { activeWorkspace, activeProperty, activePropertyMetrics, activeUnitBillings } = useKodi()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.print()
      onDone()
    }, 150)

    return () => window.clearTimeout(timer)
  }, [onDone])

  const metrics = activePropertyMetrics
  const period = billingPeriodLabel(activeProperty)
  const [generatedAt] = useState(() => formatDate(new Date().toISOString()))
  const totals = activeUnitBillings.reduce(
    (sum, billing) => ({
      baseRent: sum.baseRent + lineAmount(billing, 'rent'),
      water: sum.water + lineAmount(billing, 'water'),
      electricity: sum.electricity + lineAmount(billing, 'electricity'),
      garbage: sum.garbage + lineAmount(billing, 'garbage'),
      billed: sum.billed + billing.totalBilled,
      paid: sum.paid + billing.totalPaid,
      balance: sum.balance + billing.balanceDue,
    }),
    { baseRent: 0, water: 0, electricity: 0, garbage: 0, billed: 0, paid: 0, balance: 0 },
  )

  return createPortal(
        <article className="owner-statement-print print-paper bg-white text-black">
      <header className="flex items-start justify-between gap-lg border-b-2 border-black pb-md">
        <div>
          <p className="text-caption uppercase tracking-wide">
            KodiFlow · Owner payout statement
          </p>
          <h1 className="mt-xs font-display text-2xl font-semibold">
            {activeWorkspace.ownerName}
          </h1>
          <p className="mt-xs text-label">
            {activeWorkspace.portfolioName}
            {activeWorkspace.location ? ` · ${activeWorkspace.location}` : ''}
          </p>
        </div>
        <dl className="shrink-0 space-y-xs text-right font-mono text-caption tabular-nums">
          <div>
            <dt className="uppercase tracking-wide">Statement date</dt>
            <dd>{generatedAt}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-wide">Billing period</dt>
            <dd>{period}</dd>
          </div>
        </dl>
      </header>

      <section
        aria-label="Building details"
        className="mt-md grid gap-sm text-caption sm:grid-cols-2"
      >
        <dl>
          <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
            <dt>Building</dt>
            <dd className="font-semibold">{activeProperty.name}</dd>
          </div>
          <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
            <dt>Location</dt>
            <dd className="text-right">
              {activeProperty.address || activeProperty.location || '—'}
            </dd>
          </div>
        </dl>
        <dl>
          <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
            <dt>Units</dt>
            <dd>
              {metrics.totalUnits} total · {metrics.occupiedUnits} occupied
            </dd>
          </div>
          <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
            <dt>Outstanding arrears</dt>
            <dd>{formatKes(metrics.totalArrears)}</dd>
          </div>
        </dl>
      </section>

      <section aria-label="Owner payout summary" className="mt-md grid grid-cols-3 gap-sm">
        {[
          { label: 'Gross Collections', value: metrics.totalCollected },
          { label: 'Total Operating Expenses', value: metrics.totalExpenses },
          { label: 'Net Owner Payout', value: metrics.netOperatingIncome },
        ].map((item) => (
          <div key={item.label} className="rounded-sm border border-black p-sm">
            <p className="text-caption uppercase tracking-wide">{item.label}</p>
            <p className="mt-xs font-mono text-lg font-semibold tabular-nums">
              {formatKes(item.value)}
            </p>
          </div>
        ))}
      </section>

      <section aria-label="Unit-by-unit breakdown" className="mt-md">
        <h2 className="text-label font-semibold uppercase tracking-wide">
          Unit-by-unit breakdown
        </h2>
        <table className="mt-xs w-full border-collapse text-left text-[10px] leading-tight">
          <thead>
            <tr className="border-b-2 border-black">
              {[
                'Unit',
                'Floor',
                'Type',
                'Tenant',
                'Base Rent',
                'Water',
                'Electricity',
                'Garbage',
                'Total Billed',
                'Paid',
                'Balance Due',
              ].map((heading, index) => (
                <th
                  key={heading}
                  className={`py-xs pr-xs font-semibold ${index >= 4 ? 'text-right' : ''}`}
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {activeUnitBillings.map((billing) => (
              <tr key={billing.unit.id} className="border-b border-black/30 font-mono tabular-nums">
                <td className="py-xs pr-xs font-sans font-semibold">
                  {billing.unit.unitNumber}
                </td>
                <td className="py-xs pr-xs font-sans">
                  {floorDisplayLabel(billing.unit.floor)}
                </td>
                <td className="py-xs pr-xs font-sans">{billing.unit.type}</td>
                <td className="max-w-[7rem] truncate py-xs pr-xs font-sans">
                  {billing.unit.tenantName ?? 'Vacant'}
                </td>
                <td className="py-xs pr-xs text-right">{formatNumber(lineAmount(billing, 'rent'))}</td>
                <td className="py-xs pr-xs text-right">
                  {formatNumber(lineAmount(billing, 'water'))}
                </td>
                <td className="py-xs pr-xs text-right">
                  {formatNumber(lineAmount(billing, 'electricity'))}
                </td>
                <td className="py-xs pr-xs text-right">
                  {formatNumber(lineAmount(billing, 'garbage'))}
                </td>
                <td className="py-xs pr-xs text-right">{formatNumber(billing.totalBilled)}</td>
                <td className="py-xs pr-xs text-right">{formatNumber(billing.totalPaid)}</td>
                <td className="py-xs text-right">{formatNumber(billing.balanceDue)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-black font-semibold">
              <td className="py-xs pr-xs" colSpan={4}>
                Totals · {activeUnitBillings.length} units
              </td>
              <td className="py-xs pr-xs text-right">{formatNumber(totals.baseRent)}</td>
              <td className="py-xs pr-xs text-right">{formatNumber(totals.water)}</td>
              <td className="py-xs pr-xs text-right">{formatNumber(totals.electricity)}</td>
              <td className="py-xs pr-xs text-right">{formatNumber(totals.garbage)}</td>
              <td className="py-xs pr-xs text-right">{formatNumber(totals.billed)}</td>
              <td className="py-xs pr-xs text-right">{formatNumber(totals.paid)}</td>
              <td className="py-xs text-right">{formatNumber(totals.balance)}</td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-xs text-caption">
          Amounts in KES. Water and electricity follow sub-metered consumption where applicable.
        </p>
      </section>

      <footer className="mt-lg flex items-end justify-between gap-lg border-t border-black pt-sm text-caption">
        <p className="max-w-sm">
          Prepared by KodiFlow for {activeWorkspace.ownerName}. Gross collections are payments
          recorded in the billing period; operating expenses are logged building costs.
        </p>
        <div className="shrink-0 text-right">
          <p className="w-40 border-t border-black pt-xs">Authorized signature</p>
        </div>
      </footer>
    </article>,
    document.body,
  )
}

function maintenanceCategoryTone(category: MaintenanceCategory): BadgeTone {
  if (category === 'plumbing') {
    return 'accent'
  }

  if (category === 'electrical') {
    return 'warning'
  }

  if (category === 'door_lock') {
    return 'danger'
  }

  return 'neutral'
}

function maintenanceStatusMeta(status: MaintenanceTicket['status']): {
  label: string
  tone: BadgeTone
} {
  if (status === 'resolved') {
    return { label: 'Resolved', tone: 'success' }
  }

  if (status === 'in_progress') {
    return { label: 'In Progress', tone: 'warning' }
  }

  return { label: 'Open', tone: 'danger' }
}

const maintenanceStatusRank: Record<MaintenanceTicket['status'], number> = {
  open: 0,
  in_progress: 1,
  resolved: 2,
}

const repairDateTimeFormatter = new Intl.DateTimeFormat('en-KE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function formatRepairDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : repairDateTimeFormatter.format(date)
}

function repairSeenByLabel(acknowledgedBy: string): string {
  if (acknowledgedBy === 'Landlord' || acknowledgedBy.startsWith('Caretaker')) {
    return acknowledgedBy
  }

  return `Caretaker ${acknowledgedBy}`
}

const repairNoteChips = [
  'Seen — inspecting today',
  'Technician scheduled tomorrow',
  'Parts ordered — fixing soon',
]

function repairWhatsAppMessage(ticket: MaintenanceTicket, propertyName: string): string {
  const lines = [
    `Hello ${ticket.tenantName},`,
    '',
    `Update on your repair request at ${propertyName} · Unit ${ticket.unitCode}:`,
    `Issue: ${MAINTENANCE_CATEGORY_LABELS[ticket.category]}`,
    `Status: ${ticket.status === 'resolved' ? 'Resolved' : 'Seen & action scheduled'}`,
  ]

  if (ticket.acknowledgedBy) {
    lines.push(`Seen by: ${repairSeenByLabel(ticket.acknowledgedBy)}`)
  }

  if (ticket.staffNote) {
    lines.push(`Caretaker update: ${ticket.staffNote}`)
  }

  lines.push(
    '',
    `Track your request and view your bill: ${window.location.origin}/?pay=${ticket.unitId}`,
  )

  return lines.join('\n')
}

function RepairsDrawer({ onClose }: { onClose: () => void }) {
  const { activeProperty, maintenanceTickets, updateMaintenanceTicket, addExpense } = useKodi()
  const [costDrafts, setCostDrafts] = useState<Record<string, string>>({})
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})
  const [logExpense, setLogExpense] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const tickets = maintenanceTickets
    .filter((ticket) => ticket.buildingId === activeProperty.id)
    .sort(
      (a, b) =>
        maintenanceStatusRank[a.status] - maintenanceStatusRank[b.status] ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  const activeTickets = tickets.filter((ticket) => ticket.status !== 'resolved')

  function costFor(ticket: MaintenanceTicket): number {
    const draft = costDrafts[ticket.id]
    const parsed =
      draft === undefined || draft.trim() === ''
        ? (ticket.repairCost ?? 0)
        : Number(draft)
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
  }

  function noteFor(ticket: MaintenanceTicket): string {
    return noteDrafts[ticket.id] ?? ticket.staffNote ?? ''
  }

  function tenantPhoneFor(ticket: MaintenanceTicket): string {
    const unit = activeProperty.units.find(
      (candidate) =>
        candidate.id === ticket.unitId || candidate.unitNumber === ticket.unitCode,
    )
    return unit?.tenantPhone ?? unit?.secondaryPhones[0] ?? ''
  }

  function handleMarkSeen(ticket: MaintenanceTicket) {
    setError('')

    try {
      updateMaintenanceTicket(ticket.id, {
        status: 'in_progress',
        staffNote: noteFor(ticket).trim() || undefined,
      })
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Could not acknowledge the repair ticket.',
      )
    }
  }

  function handleUpdateNote(ticket: MaintenanceTicket) {
    setError('')
    const note = noteFor(ticket).trim()

    if (!note) {
      setError('Write a short response or ETA note before updating.')
      return
    }

    try {
      updateMaintenanceTicket(ticket.id, { status: ticket.status, staffNote: note })
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Could not update the repair note.',
      )
    }
  }

  function handleResolve(ticket: MaintenanceTicket) {
    setError('')
    const cost = costFor(ticket)

    try {
      updateMaintenanceTicket(ticket.id, {
        status: 'resolved',
        repairCost: cost,
        staffNote:
          noteDrafts[ticket.id] !== undefined ? noteDrafts[ticket.id] : undefined,
      })

      if (cost > 0 && (logExpense[ticket.id] ?? true)) {
        addExpense({
          propertyId: activeProperty.id,
          category: 'repairs',
          description: `Repair · Unit ${ticket.unitCode} · ${MAINTENANCE_CATEGORY_LABELS[ticket.category]}`,
          amount: cost,
          unitId: ticket.unitId,
          vendor: 'Tenant repair ticket',
          receiptAttached: Boolean(ticket.photoUrl),
        })
      }
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Could not resolve the repair ticket.',
      )
    }
  }

  return (
    <ModalShell
      titleId="repairs-drawer-title"
      kicker={`${activeProperty.name} · maintenance queue`}
      title="Open Repairs"
      icon={Wrench}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="mt-md space-y-md">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <p className="text-body text-text-muted">
            {activeTickets.length} active · {tickets.length} total tickets for this building.
          </p>
          <StatusBadge tone={activeTickets.length > 0 ? 'warning' : 'success'}>
            {activeTickets.length > 0 ? 'Needs attention' : 'All clear'}
          </StatusBadge>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
          >
            {error}
          </p>
        ) : null}

        {tickets.length === 0 ? (
          <p className="rounded-md border border-border bg-background p-md text-caption font-normal text-text-muted">
            No repair tickets for this building yet. Tenants can report issues from their
            tenant portal.
          </p>
        ) : (
          <ul className="max-h-[28rem] space-y-sm overflow-y-auto pr-xs">
            {tickets.map((ticket) => {
              const status = maintenanceStatusMeta(ticket.status)
              const cost = costFor(ticket)
              const shouldLog = logExpense[ticket.id] ?? true
              const note = noteFor(ticket)
              const tenantPhone = tenantPhoneFor(ticket)
              const waHref =
                ticket.status !== 'open'
                  ? whatsappHref(
                      tenantPhone,
                      repairWhatsAppMessage(ticket, activeProperty.name),
                    )
                  : null

              return (
                <li
                  key={ticket.id}
                  className="rounded-md border border-border bg-background p-md"
                >
                  <div className="flex flex-wrap items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <p className="text-label text-text">
                        Unit {ticket.unitCode} · {ticket.tenantName}
                      </p>
                      <p className="text-caption font-normal text-text-muted">
                        Reported {formatDate(ticket.createdAt)} · Ticket{' '}
                        {ticket.id.slice(-6).toUpperCase()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-xs">
                      <StatusBadge tone={maintenanceCategoryTone(ticket.category)}>
                        {MAINTENANCE_CATEGORY_LABELS[ticket.category]}
                      </StatusBadge>
                      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                    </div>
                  </div>

                  <p className="mt-sm text-body text-text">{ticket.description}</p>

                  {ticket.photoUrl ? (
                    <img
                      src={ticket.photoUrl}
                      alt={`Repair photo for unit ${ticket.unitCode}`}
                      className="mt-sm max-h-36 rounded-sm border border-border object-cover"
                    />
                  ) : null}

                  {ticket.status === 'resolved' ? (
                    <div className="mt-sm space-y-sm">
                      <p className="rounded-sm border border-success/30 bg-success/10 px-sm py-xs text-caption font-normal text-success">
                        Resolved{' '}
                        {ticket.resolvedAt ? formatRepairDateTime(ticket.resolvedAt) : ''}
                        {ticket.repairCost && ticket.repairCost > 0
                          ? ` · ${formatKes(ticket.repairCost)} repair cost`
                          : ''}
                        {ticket.acknowledgedBy
                          ? ` · seen by ${repairSeenByLabel(ticket.acknowledgedBy)}`
                          : ''}
                      </p>
                      {ticket.staffNote ? (
                        <p className="rounded-sm border border-border bg-surface px-sm py-xs text-caption font-normal text-text-muted">
                          <span className="text-text">Caretaker note: </span>
                          {ticket.staffNote}
                        </p>
                      ) : null}
                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="focus-ring inline-flex items-center gap-xs rounded-full border border-success/40 bg-success/10 px-sm py-xs text-caption text-success hover:border-success"
                        >
                          <Send className="size-3" aria-hidden="true" />
                          Notify Tenant on WhatsApp
                        </a>
                      ) : null}
                    </div>
                  ) : (
                    <div className="mt-sm space-y-sm border-t border-border pt-sm">
                      {ticket.acknowledgedBy ? (
                        <p className="rounded-sm border border-border bg-surface px-sm py-xs text-caption font-normal text-text-muted">
                          Seen by{' '}
                          <span className="text-text">
                            {repairSeenByLabel(ticket.acknowledgedBy)}
                          </span>
                          {ticket.acknowledgedAt
                            ? ` · ${formatRepairDateTime(ticket.acknowledgedAt)}`
                            : ''}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-end gap-sm">
                        <div className="w-32">
                          <label
                            htmlFor={`repair-cost-${ticket.id}`}
                            className="text-caption text-text-muted"
                          >
                            Repair cost (KES)
                          </label>
                          <input
                            id={`repair-cost-${ticket.id}`}
                            value={
                              costDrafts[ticket.id] ??
                              (ticket.repairCost !== undefined
                                ? String(ticket.repairCost)
                                : '')
                            }
                            onChange={(event) =>
                              setCostDrafts((current) => ({
                                ...current,
                                [ticket.id]: sanitizeAmountInput(event.target.value),
                              }))
                            }
                            inputMode="decimal"
                            placeholder="0"
                            className="focus-ring mt-xs w-full rounded-sm border border-border bg-surface px-sm py-xs font-mono text-amount tabular-nums text-text"
                          />
                        </div>
                        <label className="inline-flex items-center gap-xs pb-xs text-caption text-text-muted">
                          <input
                            type="checkbox"
                            checked={shouldLog}
                            onChange={(event) =>
                              setLogExpense((current) => ({
                                ...current,
                                [ticket.id]: event.target.checked,
                              }))
                            }
                            className="size-3.5 accent-accent"
                          />
                          Log to Building Expenses
                        </label>
                      </div>

                      <div className="rounded-md border border-border bg-surface p-sm">
                        <label
                          htmlFor={`repair-note-${ticket.id}`}
                          className="text-caption text-text-muted"
                        >
                          Response / ETA note
                        </label>
                        <textarea
                          id={`repair-note-${ticket.id}`}
                          value={note}
                          onChange={(event) => {
                            setNoteDrafts((current) => ({
                              ...current,
                              [ticket.id]: event.target.value,
                            }))
                            setError('')
                          }}
                          rows={2}
                          placeholder="e.g. Plumber inspecting today; parts may take two days."
                          className="focus-ring mt-xs w-full resize-y rounded-sm border border-border bg-background px-sm py-xs text-label text-text placeholder:text-text-muted"
                        />
                        <div className="mt-xs flex flex-wrap gap-xs">
                          {repairNoteChips.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() =>
                                setNoteDrafts((current) => ({
                                  ...current,
                                  [ticket.id]: chip,
                                }))
                              }
                              className="focus-ring rounded-full border border-accent/40 bg-accent-soft px-sm py-xs text-caption text-accent-text hover:border-accent"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-xs">
                        {waHref ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="focus-ring mr-auto inline-flex items-center gap-xs rounded-full border border-success/40 bg-success/10 px-sm py-xs text-caption text-success hover:border-success"
                          >
                            <Send className="size-3" aria-hidden="true" />
                            Notify Tenant on WhatsApp
                          </a>
                        ) : null}
                        {ticket.status === 'open' ? (
                          <Button
                            variant="secondary"
                            onClick={() => handleMarkSeen(ticket)}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            Mark Seen
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            onClick={() => handleUpdateNote(ticket)}
                            disabled={!note.trim()}
                            className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                          >
                            <MessageSquare className="size-3.5" aria-hidden="true" />
                            Update Note
                          </Button>
                        )}
                        <Button onClick={() => handleResolve(ticket)}>
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Mark Resolved{cost > 0 ? ` · ${formatKes(cost)}` : ''}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </ModalShell>
  )
}

type DesktopUnitFilter = 'all' | 'paid' | 'arrears' | 'unpaid'

const desktopUnitFilters: { value: DesktopUnitFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'arrears', label: 'Arrears' },
  { value: 'unpaid', label: 'Unpaid' },
]

function buildWeeklyCollection(
  property: Property,
  payments: Payment[],
): { label: string; amount: number }[] {
  const unitIds = new Set(property.units.map((unit) => unit.id))
  const [year, month] = (property.currentBillingPeriod || '').split('-').map(Number)
  const anchor = year && month ? new Date(year, month - 1, 1) : new Date()
  const targetYear = anchor.getFullYear()
  const targetMonth = anchor.getMonth()
  const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate()
  const weekCount = Math.max(2, Math.ceil(daysInMonth / 7))
  const buckets = Array.from({ length: weekCount }, (_, index) => ({
    label: `W${index + 1}`,
    amount: 0,
  }))

  for (const payment of payments) {
    if (!unitIds.has(payment.unitId)) {
      continue
    }

    const date = new Date(payment.date)

    if (
      Number.isNaN(date.getTime()) ||
      date.getFullYear() !== targetYear ||
      date.getMonth() !== targetMonth
    ) {
      continue
    }

    const index = Math.min(weekCount - 1, Math.floor((date.getDate() - 1) / 7))
    buckets[index].amount += payment.amount
  }

  return buckets
}

function WeeklyCollectionChart({ data }: { data: { label: string; amount: number }[] }) {
  if (data.length === 0) {
    return null
  }

  const width = 320
  const height = 96
  const padding = 10
  const max = Math.max(1, ...data.map((point) => point.amount))
  const step = data.length > 1 ? (width - padding * 2) / (data.length - 1) : 0
  const points = data.map((point, index) => ({
    ...point,
    x: padding + index * step,
    y: height - padding - (point.amount / max) * (height - padding * 2),
  }))
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`)
    .join(' ')
  const area = `${line} L${points[points.length - 1].x},${height - padding} L${
    points[0].x
  },${height - padding} Z`

  return (
    <div className="mt-sm">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-24 w-full"
        role="img"
        aria-label="Weekly collection trend for the active billing period"
      >
        <defs>
          <linearGradient id="weekly-collection-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-success)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--color-success)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#weekly-collection-fill)" />
        <path
          d={line}
          fill="none"
          stroke="var(--color-success)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((point) => (
          <circle
            key={point.label}
            cx={point.x}
            cy={point.y}
            r={2.5}
            fill="var(--color-success)"
          />
        ))}
      </svg>
      <div className="mt-xs flex text-caption text-text-muted">
        {points.map((point) => (
          <span key={point.label} className="min-w-0 flex-1 text-center">
            {point.label}
          </span>
        ))}
      </div>
    </div>
  )
}

interface DesktopSidebarProps {
  section: DashboardSection
  filter: UnitFilter
  unitsFocused: boolean
  onOverview: () => void
  onUnits: () => void
  onTenants: () => void
  onSelectSection: (section: DashboardSection) => void
}

function DesktopSidebar({
  section,
  filter,
  unitsFocused,
  onOverview,
  onUnits,
  onTenants,
  onSelectSection,
}: DesktopSidebarProps) {
  const {
    activeWorkspace,
    activeProperty,
    ownerDisplayName,
    workspaces,
    selectWorkspace,
    selectProperty,
    user,
    isSyncing,
    signOut,
    openAuthModal,
  } = useKodi()
  const [portfolioOpen, setPortfolioOpen] = useState(false)
  const locationLabel = propertyLocationLine(activeProperty, activeWorkspace.location)

  const navGroups: {
    label: string
    items: {
      key: string
      label: string
      icon: LucideIcon
      active: boolean
      onClick: () => void
    }[]
  }[] = [
    {
      label: 'Overview',
      items: [
        {
          key: 'overview',
          label: 'Overview',
          icon: LayoutGrid,
          active: section === 'overview' && !unitsFocused && filter !== 'occupied',
          onClick: onOverview,
        },
      ],
    },
    {
      label: 'Portfolio',
      items: [
        {
          key: 'properties',
          label: 'Properties',
          icon: Building2,
          active: portfolioOpen,
          onClick: () => setPortfolioOpen((open) => !open),
        },
        {
          key: 'units',
          label: 'Units',
          icon: Layers,
          active: section === 'overview' && unitsFocused,
          onClick: onUnits,
        },
        {
          key: 'tenants',
          label: 'Tenants',
          icon: Users,
          active: section === 'overview' && filter === 'occupied',
          onClick: onTenants,
        },
      ],
    },
    {
      label: 'Finance',
      items: [
        {
          key: 'billing',
          label: 'Billing',
          icon: Receipt,
          active: section === 'billing',
          onClick: () => onSelectSection('billing'),
        },
        {
          key: 'arrears',
          label: 'Arrears',
          icon: AlertTriangle,
          active: section === 'arrears',
          onClick: () => onSelectSection('arrears'),
        },
      ],
    },
    {
      label: 'Operations',
      items: [
        {
          key: 'utilities',
          label: 'Water & KPLC',
          icon: PlugZap,
          active: section === 'utilities',
          onClick: () => onSelectSection('utilities'),
        },
        {
          key: 'kra',
          label: 'KRA Tax',
          icon: Landmark,
          active: section === 'kra',
          onClick: () => onSelectSection('kra'),
        },
      ],
    },
  ]

  return (
    <aside
      className="hidden bg-royal text-royal-contrast lg:flex lg:h-full lg:min-h-0 lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto"
    >
      <div className="flex items-center gap-sm px-lg pb-md pt-lg">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-white/15 font-display text-section font-bold text-white">
          K
        </span>
        <span className="font-display text-section font-bold tracking-tight">
          Kodi<span className="text-royal-muted">Flow</span>
        </span>
      </div>

      <div className="px-md">
        <button
          type="button"
          onClick={() => setPortfolioOpen((open) => !open)}
          aria-expanded={portfolioOpen}
          aria-controls="desktop-portfolio-panel"
          className="focus-ring w-full rounded-md border border-white/15 bg-white/5 p-sm text-left hover:bg-white/10"
        >
          <span className="flex items-start justify-between gap-xs">
            <span className="min-w-0">
              <span className="block truncate text-label font-semibold text-white">
                {activeWorkspace.name}
              </span>
              <span className="mt-xs block truncate text-caption text-royal-muted">
                {activeProperty.name} • {locationLabel}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-xs">
              <span className="inline-flex items-center gap-xs rounded-full bg-white/10 px-xs py-[2px] text-[10px] font-semibold uppercase tracking-wide text-white">
                <span
                  className={`size-1.5 rounded-full ${
                    user ? 'bg-emerald-300' : 'bg-royal-muted'
                  }`}
                  aria-hidden="true"
                />
                {user ? (isSyncing ? 'Sync' : 'Live') : 'Demo'}
              </span>
              <ChevronDown
                className={`size-3.5 text-royal-muted transition-transform ${
                  portfolioOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </span>
          </span>
        </button>

        {portfolioOpen ? (
          <div
            id="desktop-portfolio-panel"
            className="royal-scrollbar mt-sm max-h-72 overflow-y-auto rounded-md border border-white/15 bg-royal-deep p-xs"
          >
            <p className="px-sm py-xs text-[10px] uppercase tracking-[0.14em] text-royal-muted">
              Workspaces
            </p>
            {workspaces.map((workspace) => {
              const isActive = workspace.id === activeWorkspace.id

              return (
                <button
                  key={workspace.id}
                  type="button"
                  onClick={() => selectWorkspace(workspace.id)}
                  className={`focus-ring flex w-full items-center gap-sm rounded-sm px-sm py-sm text-left text-label hover:bg-white/10 ${
                    isActive ? 'bg-white/10 text-white' : 'text-royal-muted'
                  }`}
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-white/15 text-[10px] font-semibold text-white">
                    {getInitials(workspace.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
                  {isActive ? <Check className="size-3.5 shrink-0" aria-hidden="true" /> : null}
                </button>
              )
            })}
            <p className="mt-xs border-t border-white/10 px-sm py-xs pt-sm text-[10px] uppercase tracking-[0.14em] text-royal-muted">
              Buildings
            </p>
            {activeWorkspace.properties.length > 0 ? (
              activeWorkspace.properties.map((property) => {
                const isActive = property.id === activeProperty.id

                return (
                  <button
                    key={property.id}
                    type="button"
                    onClick={() => {
                      selectProperty(property.id)
                      setPortfolioOpen(false)
                    }}
                    className={`focus-ring flex w-full items-center gap-sm rounded-sm px-sm py-sm text-left text-label hover:bg-white/10 ${
                      isActive ? 'bg-white/10 text-white' : 'text-royal-muted'
                    }`}
                  >
                    <Building2 className="size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{property.name}</span>
                    <span className="shrink-0 text-[10px] text-royal-muted">
                      {property.units.length}
                    </span>
                    {isActive ? <Check className="size-3.5 shrink-0" aria-hidden="true" /> : null}
                  </button>
                )
              })
            ) : (
              <p className="px-sm py-sm text-caption text-royal-muted">No buildings yet.</p>
            )}
          </div>
        ) : null}
      </div>

      <nav
        aria-label="Workspace sections"
        className="royal-scrollbar mt-md min-h-0 flex-1 overflow-y-auto px-md pb-md"
      >
        {navGroups.map((group) => (
          <div key={group.label} className="mb-md">
            <p className="px-sm pb-xs text-[10px] font-semibold uppercase tracking-[0.16em] text-royal-muted">
              {group.label}
            </p>
            <ul className="space-y-xs">
              {group.items.map((item) => {
                const Icon = item.icon

                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={item.onClick}
                      aria-current={item.active ? 'page' : undefined}
                      className={`focus-ring flex min-h-10 w-full items-center gap-sm rounded-md px-sm text-left text-label transition-colors ${
                        item.active
                          ? 'bg-white/15 font-semibold text-white'
                          : 'text-royal-muted hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                      {item.active ? (
                        <span
                          className="ml-auto h-4 w-0.5 rounded-full bg-white"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-md">
        <div className="flex items-center gap-sm rounded-md px-xs py-xs">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-caption font-semibold text-white">
            {getInitials(ownerDisplayName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-label text-white">{ownerDisplayName}</p>
            <p className="truncate text-caption text-royal-muted">Owner account</p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('settings')}
            aria-label="Workspace settings"
            className="focus-ring rounded-sm p-xs text-royal-muted hover:bg-white/10 hover:text-white"
          >
            <Settings className="size-4" aria-hidden="true" />
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => {
                void signOut()
              }}
              aria-label="Sign out"
              className="focus-ring rounded-sm p-xs text-royal-muted hover:bg-white/10 hover:text-white"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              aria-label="Owner sign in"
              className="focus-ring rounded-sm p-xs text-royal-muted hover:bg-white/10 hover:text-white"
            >
              <UserRound className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}

function CollectionRecoveryCard({ className = '' }: { className?: string }) {
  const { activeProperty, activePropertyMetrics, payments } = useKodi()
  const metrics = activePropertyMetrics
  const percent =
    metrics.grossExpected > 0
      ? Math.round((metrics.totalCollected / metrics.grossExpected) * 100)
      : 0
  const collectedShare = Math.min(100, Math.max(0, percent))
  const uncollectedShare = 100 - collectedShare
  const uncollected = Math.max(0, metrics.grossExpected - metrics.totalCollected)
  const weekly = useMemo(
    () => buildWeeklyCollection(activeProperty, payments),
    [activeProperty, payments],
  )
  const weeklyTotal = weekly.reduce((sum, point) => sum + point.amount, 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const dash = (collectedShare / 100) * circumference
  const tone: BadgeTone =
    collectedShare >= 80 ? 'success' : collectedShare >= 50 ? 'warning' : 'danger'

  return (
    <article
      className={`pulse-box flex flex-col rounded-lg border border-border bg-surface p-lg shadow-card ${className}`}
    >
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 className="text-section text-primary">Collection Recovery</h2>
          <p className="mt-xs text-label text-text-muted">
            Collected against gross expected for the active period.
          </p>
        </div>
        <StatusBadge tone={tone}>{collectedShare}% recovered</StatusBadge>
      </div>

      <div className="mt-md flex flex-col gap-lg sm:flex-row sm:items-center">
        <div className="relative mx-auto flex size-36 shrink-0 items-center justify-center sm:mx-0">
          <svg
            viewBox="0 0 120 120"
            className="size-36 -rotate-90"
            role="img"
            aria-label={`${collectedShare}% of gross expected collected`}
          >
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="var(--color-surface-subtle)"
              strokeWidth="12"
            />
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="var(--color-success)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference - dash}`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-2xl font-bold tabular-nums text-text">
              {collectedShare}%
            </span>
            <span className="text-caption text-text-muted">recovered</span>
          </div>
        </div>

        <dl className="min-w-0 flex-1 space-y-sm">
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="flex items-center gap-xs text-caption text-text-muted">
              <span className="size-2 rounded-full bg-success" aria-hidden="true" />
              Paid / Collected
            </dt>
            <dd className="mt-xs font-mono text-amount tabular-nums text-text">
              {collectedShare}% • {formatKes(metrics.totalCollected)}
            </dd>
          </div>
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="flex items-center gap-xs text-caption text-text-muted">
              <span className="size-2 rounded-full bg-danger" aria-hidden="true" />
              Uncollected
            </dt>
            <dd className="mt-xs font-mono text-amount tabular-nums text-text">
              {uncollectedShare}% • {formatKes(uncollected)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-lg border-t border-border pt-md">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <p className="text-label text-text">Weekly collection trend</p>
          <span className="text-caption text-text-muted">
            {billingPeriodLabel(activeProperty)}
          </span>
        </div>
        {weeklyTotal > 0 ? (
          <>
            <WeeklyCollectionChart data={weekly} />
            <p className="mt-xs text-caption text-text-muted">
              Total collected this period ·{' '}
              <span className="font-mono tabular-nums">{formatKes(weeklyTotal)}</span>
            </p>
          </>
        ) : (
          <p className="mt-sm rounded-md border border-dashed border-border bg-background p-sm text-caption text-text-muted">
            No collections recorded in this period yet. Payments appear here as they are
            reconciled.
          </p>
        )}
      </div>
    </article>
  )
}

function ArrearsPriorityCard({
  className = '',
  onRemind,
}: {
  className?: string
  onRemind: () => void
}) {
  const { activeUnitBillings } = useKodi()
  const overdue = activeUnitBillings
    .filter((billing) => billing.unit.status === 'occupied' && billing.balanceDue > 0)
    .sort((a, b) => b.balanceDue - a.balanceDue)
  const top = overdue.slice(0, 5)
  const total = overdue.reduce((sum, billing) => sum + billing.balanceDue, 0)

  return (
    <article
      className={`pulse-box flex flex-col rounded-lg border border-border bg-surface p-lg shadow-card ${className}`}
    >
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 className="text-section text-primary">Arrears Priority</h2>
          <p className="mt-xs text-label text-text-muted">
            {formatKes(total)} outstanding across {overdue.length}{' '}
            {overdue.length === 1 ? 'unit' : 'units'}.
          </p>
        </div>
        <StatusBadge tone={overdue.length > 0 ? 'danger' : 'success'}>
          {overdue.length} overdue
        </StatusBadge>
      </div>

      <ul className="mt-md flex-1 divide-y divide-border overflow-hidden rounded-md border border-border">
        {top.length > 0 ? (
          top.map((billing) => {
            const status = unitStatusMeta(billing)

            return (
              <li
                key={billing.unit.id}
                className="flex items-center justify-between gap-sm px-sm py-sm"
              >
                <div className="min-w-0">
                  <p className="truncate text-label text-text">
                    Unit {billing.unit.unitNumber}
                  </p>
                  <p className="truncate text-caption text-text-muted">
                    {billing.unit.tenantName ?? 'No tenant'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-xs">
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  <span className="font-mono text-amount tabular-nums text-danger">
                    {formatKes(billing.balanceDue)}
                  </span>
                </div>
              </li>
            )
          })
        ) : (
          <li className="px-sm py-md text-center text-caption text-text-muted">
            Every unit is settled.
          </li>
        )}
      </ul>

      <button
        type="button"
        onClick={onRemind}
        className="focus-ring mt-md inline-flex min-h-11 w-full items-center justify-center gap-xs rounded-md bg-electric px-md py-sm text-label font-semibold text-white shadow-card transition-colors hover:bg-electric-deep"
      >
        <Plus className="size-4" aria-hidden="true" />
        Send Arrears Reminders (SMS/WhatsApp)
      </button>
    </article>
  )
}

function UtilitySubMetersCard({ className = '' }: { className?: string }) {
  const { activeProperty, activeUnitBillings } = useKodi()
  const directToken = activeProperty.electricityBillingMode === 'direct_token'
  let waterCubicMeters = 0
  let waterBilled = 0
  let electricityKwh = 0
  let electricityBilled = 0
  const anomalies: string[] = []

  for (const billing of activeUnitBillings) {
    const unit = billing.unit
    waterBilled += lineAmount(billing, 'water')
    electricityBilled += lineAmount(billing, 'electricity')
    waterCubicMeters += Math.max(0, unit.waterMeterCurrent - unit.waterMeterPrevious)
    electricityKwh += Math.max(
      0,
      unit.electricityMeterCurrent - unit.electricityMeterPrevious,
    )

    if (unit.waterMeterCurrent < unit.waterMeterPrevious) {
      anomalies.push(`Unit ${unit.unitNumber}: water meter reading decreased`)
    }

    if (unit.electricityMeterCurrent < unit.electricityMeterPrevious) {
      anomalies.push(`Unit ${unit.unitNumber}: KPLC meter reading decreased`)
    }
  }

  return (
    <article
      className={`pulse-box flex flex-col rounded-lg border border-border bg-surface p-lg shadow-card ${className}`}
    >
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 className="text-section text-primary">Utility Sub-Meters</h2>
          <p className="mt-xs text-label text-text-muted">
            Aggregated readings across {activeUnitBillings.length} units.
          </p>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-warning/10 text-warning">
          <Zap className="size-4" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-md grid gap-sm sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div className="rounded-md border border-border bg-background p-md">
          <div className="flex items-center justify-between gap-xs">
            <span className="inline-flex items-center gap-xs text-caption text-text-muted">
              <Droplets className="size-3.5 text-accent" aria-hidden="true" />
              Water
            </span>
            <span className="font-mono text-caption tabular-nums text-text">
              {waterCubicMeters.toFixed(1)} m³
            </span>
          </div>
          <p className="mt-sm font-mono text-kpi tabular-nums text-text">
            {formatKes(waterBilled)}
          </p>
          <p className="mt-xs text-caption text-text-muted">Sub-metered consumption billed</p>
        </div>

        <div className="rounded-md border border-border bg-background p-md">
          <div className="flex items-center justify-between gap-xs">
            <span className="inline-flex items-center gap-xs text-caption text-text-muted">
              <PlugZap className="size-3.5 text-warning" aria-hidden="true" />
              KPLC
            </span>
            <span className="font-mono text-caption tabular-nums text-text">
              {electricityKwh.toFixed(0)} kWh
            </span>
          </div>
          <p className="mt-sm font-mono text-kpi tabular-nums text-text">
            {formatKes(electricityBilled)}
          </p>
          <p className="mt-xs text-caption text-text-muted">
            {directToken
              ? 'Direct KPLC tokens · tenants pay KPLC'
              : 'Sub-metered electricity billed'}
          </p>
        </div>
      </div>

      <div className="mt-md rounded-md border border-border bg-background p-sm">
        <p className="text-caption uppercase tracking-wide text-text-muted">Meter status</p>
        {anomalies.length > 0 ? (
          <ul className="mt-xs space-y-xs text-caption text-danger">
            {anomalies.slice(0, 4).map((anomaly) => (
              <li key={anomaly} className="flex items-start gap-xs">
                <AlertTriangle className="mt-[1px] size-3 shrink-0" aria-hidden="true" />
                {anomaly}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-xs flex items-center gap-xs text-caption text-success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            All meter readings are consistent.
          </p>
        )}
      </div>
    </article>
  )
}

function TableIconButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="focus-ring inline-flex size-8 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:border-accent/60 hover:bg-surface-subtle hover:text-text"
    >
      {children}
    </button>
  )
}

interface CompactUnitStatusCardProps {
  className?: string
  units: UnitBilling[]
  counts: Record<DesktopUnitFilter, number>
  filter: DesktopUnitFilter
  onFilterChange: (filter: DesktopUnitFilter) => void
  onOpenUnit: (billing: UnitBilling) => void
  onFollowUp: (billing: UnitBilling) => void
  onSendReminder: (billing: UnitBilling) => void
  onViewReceipt: (billing: UnitBilling) => void
  onTenancy: (billing: UnitBilling) => void
  onShareVacancies: () => void
  onOpenApplications: () => void
  pendingApplications: number
  onAddUnit: () => void
  onBulkAdd: () => void
  onOpenLedger: () => void
  onExportPdf: () => void
}

function CompactUnitStatusCard({
  className = '',
  units,
  counts,
  filter,
  onFilterChange,
  onOpenUnit,
  onFollowUp,
  onSendReminder,
  onViewReceipt,
  onTenancy,
  onShareVacancies,
  onOpenApplications,
  pendingApplications,
  onAddUnit,
  onBulkAdd,
  onOpenLedger,
  onExportPdf,
}: CompactUnitStatusCardProps) {
  const { activeProperty, getUnitPhotos } = useKodi()
  const directToken = activeProperty.electricityBillingMode === 'direct_token'

  return (
    <article
      className={`pulse-box rounded-lg border border-border bg-surface shadow-card ${className}`}
    >
      <div className="flex flex-col gap-sm border-b border-border p-lg">
        <div className="flex flex-wrap items-start justify-between gap-sm">
          <div>
            <h2 className="text-section text-primary">Unit Status</h2>
            <p className="mt-xs text-label text-text-muted">
              Rent, utilities and balances for {activeProperty.name}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-xs">
            <button
              type="button"
              onClick={onShareVacancies}
              className="focus-ring inline-flex min-h-9 items-center gap-xs rounded-sm border border-royal/40 bg-royal/5 px-sm py-xs text-caption text-royal hover:border-royal hover:bg-royal/10"
            >
              <Share2 className="size-3.5" aria-hidden="true" />
              Share Vacant Link
            </button>
            <button
              type="button"
              onClick={onOpenApplications}
              className="focus-ring relative inline-flex min-h-9 items-center gap-xs rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text hover:border-royal/60 hover:bg-surface-subtle"
            >
              <Inbox className="size-3.5" aria-hidden="true" />
              Applications
              {pendingApplications > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-electric px-xs text-[10px] font-semibold text-white">
                  {pendingApplications}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={onAddUnit}
              className="focus-ring inline-flex min-h-9 items-center gap-xs rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text hover:border-accent/60 hover:bg-surface-subtle"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add Unit
            </button>
            <button
              type="button"
              onClick={onBulkAdd}
              className="focus-ring inline-flex min-h-9 items-center gap-xs rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text hover:border-accent/60 hover:bg-surface-subtle"
            >
              <Layers className="size-3.5" aria-hidden="true" />
              Bulk
            </button>
            <button
              type="button"
              onClick={onOpenLedger}
              className="focus-ring inline-flex min-h-9 items-center gap-xs rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text hover:border-accent/60 hover:bg-surface-subtle"
            >
              <ScrollText className="size-3.5" aria-hidden="true" />
              Ledger
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              className="focus-ring inline-flex min-h-9 items-center gap-xs rounded-sm bg-electric px-sm py-xs text-caption font-semibold text-white hover:bg-electric-deep"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Export PDF
            </button>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-xs"
          role="group"
          aria-label="Filter units"
        >
          {desktopUnitFilters.map((option) => {
            const isActive = filter === option.value

            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => onFilterChange(option.value)}
                className={`focus-ring min-h-8 rounded-full border px-sm py-xs text-caption ${
                  isActive
                    ? 'border-electric bg-electric text-white'
                    : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                }`}
              >
                {option.label} · {counts[option.value]}
              </button>
            )
          })}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] border-collapse text-left">
          <thead>
            <tr className="bg-surface-subtle">
              {[
                'Unit',
                'Tenant Name',
                'Status',
                'Rent Due',
                'Water / KPLC',
                'Total Owed',
                'Action',
              ].map((heading) => (
                <th
                  key={heading}
                  className="px-md py-sm text-caption uppercase tracking-wide text-text-muted"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {units.length > 0 ? (
              units.map((billing) => {
                const status = unitStatusMeta(billing)
                const photoCount = getUnitPhotos(billing.unit.id).length
                const electricityLine = billing.lineItems.find(
                  (item) => item.type === 'electricity',
                )
                const kwh = Math.max(
                  0,
                  billing.unit.electricityMeterCurrent -
                    billing.unit.electricityMeterPrevious,
                )

                return (
                  <tr
                    key={billing.unit.id}
                    className="border-t border-border hover:bg-surface-subtle"
                  >
                    <td className="px-md py-sm">
                      <button
                        type="button"
                        onClick={() => onOpenUnit(billing)}
                        className="focus-ring rounded-sm text-left"
                      >
                        <span className="block text-label text-text">
                          {billing.unit.unitNumber}
                        </span>
                        <span className="block text-caption text-text-muted">
                          {billing.unit.type} · {floorDisplayLabel(billing.unit.floor)}
                        </span>
                        {billing.unit.status === 'vacant' ? (
                          <span className="mt-xs inline-flex rounded-full border border-border bg-background px-sm py-0.5 text-caption text-text-muted">
                            {photoCount > 0 ? `${photoCount} photos` : 'Add photos'}
                          </span>
                        ) : null}
                      </button>
                    </td>
                    <td className="px-md py-sm">
                      <span className="block max-w-[10rem] truncate text-label text-text">
                        {billing.unit.tenantName ?? 'Vacant'}
                      </span>
                      <span className="block text-caption text-text-muted">
                        {billing.unit.tenantPhone ?? 'No phone'}
                      </span>
                    </td>
                    <td className="px-md py-sm">
                      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                    </td>
                    <td className="px-md py-sm font-mono text-amount tabular-nums text-text">
                      {formatKes(lineAmount(billing, 'rent'))}
                    </td>
                    <td className="px-md py-sm">
                      <span className="block font-mono text-amount tabular-nums text-text">
                        W {formatKes(lineAmount(billing, 'water'))}
                      </span>
                      <span className="block text-caption text-text-muted">
                        {directToken
                          ? 'KPLC prepaid'
                          : `K ${formatKes(electricityLine?.amount ?? 0)} · ${kwh} kWh`}
                      </span>
                    </td>
                    <td
                      className={`px-md py-sm font-mono text-amount tabular-nums ${
                        billing.balanceDue > 0 ? 'text-danger' : 'text-success'
                      }`}
                    >
                      {formatKes(billing.balanceDue)}
                    </td>
                    <td className="px-md py-sm">
                      <div className="flex items-center gap-xs">
                        <TableIconButton
                          label={`View receipt for unit ${billing.unit.unitNumber}`}
                          onClick={() => onViewReceipt(billing)}
                        >
                          <Receipt className="size-3.5" aria-hidden="true" />
                        </TableIconButton>
                        <TableIconButton
                          label={`Send reminder to unit ${billing.unit.unitNumber}`}
                          onClick={() => onSendReminder(billing)}
                        >
                          <Send className="size-3.5" aria-hidden="true" />
                        </TableIconButton>
                        <TableIconButton
                          label={`Tenancy & checklist for unit ${billing.unit.unitNumber}`}
                          onClick={() => onTenancy(billing)}
                        >
                          <FilePenLine className="size-3.5" aria-hidden="true" />
                        </TableIconButton>
                        <TableIconButton
                          label={`Follow up on unit ${billing.unit.unitNumber}`}
                          onClick={() => onFollowUp(billing)}
                        >
                          <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        </TableIconButton>
                      </div>
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr className="border-t border-border">
                <td
                  colSpan={7}
                  className="px-md py-xl text-center text-label text-text-muted"
                >
                  No units match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </article>
  )
}

export function LandlordDashboard() {
  const {
    activeWorkspace,
    ownerDisplayName,
    activeProperty,
    activePropertyMetrics,
    activeUnitBillings,
    payments,
    expenses,
    maintenanceTickets,
    rentalApplications,
    getUnitPhotos,
    deleteExpense,
    deleteUnit,
    inspectUnitId,
    inspectUnit,
    clearInspectUnit,
    selectProperty,
    selectWorkspace,
    workspaces,
    user,
    isSyncing,
    syncError,
    activeBuildingId,
    lockToCaretakerMode,
    dashboardSection,
    setDashboardSection,
    dashboardUnitsFocus,
    dashboardUnitsFocusToken,
    focusDashboardUnits,
    openReceipt,
    openTenantPortal,
    openPublicListing,
    setActivePage,
    setActiveRole,
  } = useKodi()
  const section = dashboardSection
  const [filter, setFilter] = useState<UnitFilter>('all')
  const [desktopFilter, setDesktopFilter] = useState<DesktopUnitFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false)
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null)
  const [drawerFocusSection, setDrawerFocusSection] = useState<'photos' | null>(null)
  const [ledgerOpen, setLedgerOpen] = useState(false)
  const [expenseModalOpen, setExpenseModalOpen] = useState(false)
  const [addBuildingOpen, setAddBuildingOpen] = useState(false)
  const [editBuildingOpen, setEditBuildingOpen] = useState(false)
  const [bulkUnitsOpen, setBulkUnitsOpen] = useState(false)
  const [pinModalOpen, setPinModalOpen] = useState(false)
  const [resetWorkspaceOpen, setResetWorkspaceOpen] = useState(false)
  const [smsReconcilerOpen, setSmsReconcilerOpen] = useState(false)
  const [setupWizardOpen, setSetupWizardOpen] = useState(false)
  const [remindersOpen, setRemindersOpen] = useState(false)
  const [kraTaxOpen, setKraTaxOpen] = useState(false)
  const [repairsOpen, setRepairsOpen] = useState(false)
  const [rapidMeterOpen, setRapidMeterOpen] = useState(false)
  const [auditOpen, setAuditOpen] = useState(false)
  const [caretakerTeamOpen, setCaretakerTeamOpen] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [unitModal, setUnitModal] = useState<{ open: boolean; unitId: string | null }>({
    open: false,
    unitId: null,
  })
  const [tenancyUnitId, setTenancyUnitId] = useState<string | null>(null)
  const [vacantShareOpen, setVacantShareOpen] = useState(false)
  const [applicationsOpen, setApplicationsOpen] = useState(false)
  const [applicationPrefill, setApplicationPrefill] = useState<{
    tenantName: string
    tenantPhone: string
  } | null>(null)
  const [billingCycleOpen, setBillingCycleOpen] = useState(false)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [statementPrintOpen, setStatementPrintOpen] = useState(false)
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const actionsMenuRef = useRef<HTMLDivElement>(null)
  const workspaceMenuRef = useRef<HTMLDivElement>(null)
  const unitsSectionRef = useRef<HTMLElement>(null)
  const desktopUnitsRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLDivElement>(null)
  const platformAdminUserIdRef = useRef<string | null>(null)

  const closeStatementPrint = useCallback(() => setStatementPrintOpen(false), [])

  useEffect(() => {
    if (!workspaceMenuOpen) {
      return
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        workspaceMenuRef.current &&
        !workspaceMenuRef.current.contains(event.target as Node)
      ) {
        setWorkspaceMenuOpen(false)
      }
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setWorkspaceMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [workspaceMenuOpen])

  useEffect(() => {
    if (!dashboardUnitsFocus || section !== 'overview') {
      return
    }

    unitsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [dashboardUnitsFocus, dashboardUnitsFocusToken, section])

  useEffect(() => {
    if (!actionsOpen) {
      return
    }

    function handlePointerDown(event: PointerEvent) {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(event.target as Node)) {
        setActionsOpen(false)
      }
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setActionsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [actionsOpen])

  // Platform admin access is checked once per authenticated user id. A missing
  // migration fails silently to false, so regular landlords never see the link.
  useEffect(() => {
    if (!supabase || !user) {
      platformAdminUserIdRef.current = null
      setIsPlatformAdmin(false)
      return
    }

    if (platformAdminUserIdRef.current === user.id) {
      return
    }

    platformAdminUserIdRef.current = user.id
    const client = supabase
    const currentUserId = user.id
    let active = true

    void (async () => {
      try {
        const { data, error } = await client.rpc('is_platform_admin')

        if (!active || platformAdminUserIdRef.current !== currentUserId) {
          return
        }

        setIsPlatformAdmin(!error && data === true)
      } catch {
        if (active) {
          setIsPlatformAdmin(false)
        }
      }
    })()

    return () => {
      active = false
    }
  }, [user])

  const drawerUnitId = selectedUnitId ?? inspectUnitId

  function closeInvoiceDrawer() {
    setSelectedUnitId(null)
    setDrawerFocusSection(null)
    clearInspectUnit()
  }

  function openUnitDetails(unitId: string, focusSection: 'photos' | null = null) {
    setDrawerFocusSection(focusSection)
    setSelectedUnitId(unitId)
  }

  // Mirror the open drawer into the shared context so the screen snapshot can
  // restore it after Android discards the tab.
  useEffect(() => {
    if (drawerUnitId) {
      inspectUnit(drawerUnitId)
    } else {
      clearInspectUnit()
    }
  }, [clearInspectUnit, drawerUnitId, inspectUnit])

  const metrics = activePropertyMetrics
  const collectedPercent =
    metrics.grossExpected > 0
      ? Math.round((metrics.totalCollected / metrics.grossExpected) * 100)
      : 0
  const priorArrears = activeUnitBillings.reduce(
    (sum, billing) =>
      sum +
      billing.lineItems
        .filter((item) => item.type === 'arrears')
        .reduce((lineSum, item) => lineSum + item.amount, 0),
    0,
  )
  const currentMonthUnpaid = activeUnitBillings.reduce((sum, billing) => {
    const carried = billing.lineItems
      .filter((item) => item.type === 'arrears')
      .reduce((lineSum, item) => lineSum + item.amount, 0)
    return sum + Math.max(0, billing.balanceDue - carried)
  }, 0)
  const tenantCredits = activeUnitBillings.reduce((sum, billing) => {
    const openingCredit = Math.max(0, -(billing.unit.openingBalance ?? 0))
    return sum + Math.max(0, billing.totalPaid + openingCredit - billing.totalBilled)
  }, 0)
  const propertyExpenses = expenses
    .filter((expense) => expense.propertyId === activeProperty.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  const liveTrends = useMemo(
    () => buildLiveTrends(activeProperty, payments, expenses),
    [activeProperty, payments, expenses],
  )

  const counts = {
    all: activeUnitBillings.length,
    occupied: activeUnitBillings.filter((billing) => billing.unit.status === 'occupied')
      .length,
    vacant: activeUnitBillings.filter((billing) => billing.unit.status !== 'occupied')
      .length,
    arrears: activeUnitBillings.filter((billing) => billing.balanceDue > 0).length,
  }
  const activeRepairCount = maintenanceTickets.filter(
    (ticket) => ticket.buildingId === activeProperty.id && ticket.status !== 'resolved',
  ).length

  const filteredUnits = activeUnitBillings.filter((billing) => {
    if (filter === 'occupied') {
      return billing.unit.status === 'occupied'
    }

    if (filter === 'vacant') {
      return billing.unit.status !== 'occupied'
    }

    if (filter === 'arrears') {
      return billing.balanceDue > 0
    }

    return true
  })

  function openUnit(billing: UnitBilling) {
    setUnitModal({ open: true, unitId: billing.unit.id })
  }

  const pendingApplications = rentalApplications.filter(
    (application) =>
      application.status === 'pending' &&
      activeProperty.units.some((unit) => unit.id === application.unitId),
  ).length

  function handleApproveApplication(application: RentalApplication) {
    setApplicationsOpen(false)
    setApplicationPrefill({
      tenantName: application.applicantName,
      tenantPhone: application.applicantPhone,
    })
    setUnitModal({ open: true, unitId: application.unitId })
  }

  const hasCarriedArrears = (billing: UnitBilling) =>
    billing.lineItems.some((item) => item.type === 'arrears')
  const desktopUnitCounts: Record<DesktopUnitFilter, number> = {
    all: activeUnitBillings.length,
    paid: activeUnitBillings.filter((billing) => billing.balanceDue <= 0).length,
    arrears: activeUnitBillings.filter(
      (billing) => billing.balanceDue > 0 && hasCarriedArrears(billing),
    ).length,
    unpaid: activeUnitBillings.filter(
      (billing) => billing.balanceDue > 0 && !hasCarriedArrears(billing),
    ).length,
  }
  const desktopUnits = activeUnitBillings.filter((billing) => {
    const matchesFilter =
      desktopFilter === 'paid'
        ? billing.balanceDue <= 0
        : desktopFilter === 'arrears'
          ? billing.balanceDue > 0 && hasCarriedArrears(billing)
          : desktopFilter === 'unpaid'
            ? billing.balanceDue > 0 && !hasCarriedArrears(billing)
            : true

    if (!matchesFilter) {
      return false
    }

    const needle = searchQuery.trim().toLowerCase()

    if (!needle) {
      return true
    }

    return (
      billing.unit.unitNumber.toLowerCase().includes(needle) ||
      (billing.unit.tenantName ?? '').toLowerCase().includes(needle) ||
      billing.status.toLowerCase().includes(needle)
    )
  })

  function handleOpenOverview() {
    setFilter('all')
    setDashboardSection('overview')
    resetDesktopMainScroll()
  }

  function handleOpenUnits() {
    setDashboardSection('overview')
    focusDashboardUnits()
    desktopUnitsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function handleOpenTenants() {
    setFilter('occupied')
    setDashboardSection('overview')
    focusDashboardUnits()
    desktopUnitsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // On desktop the workspace scrolls inside the main panel, not the document,
  // so tab changes reset that panel. Mobile keeps normal document scrolling.
  function resetDesktopMainScroll() {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1024px)').matches
    ) {
      mainRef.current?.scrollTo({ top: 0 })
    }
  }

  function handleFollowUp(billing: UnitBilling) {
    setSelectedUnitId(billing.unit.id)
  }

  function handleViewReceipt(billing: UnitBilling) {
    if (billing.lastPayment) {
      openReceipt(billing.lastPayment.id)
      return
    }

    handleFollowUp(billing)
  }

  async function handleExportUnitsPdf() {
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const rows = desktopUnits

    doc.setFontSize(16)
    doc.text('KodiFlow Unit Status Report', 14, 16)
    doc.setFontSize(9)
    doc.text(
      `${activeProperty.name} · ${propertyLocationLine(activeProperty, activeWorkspace.location)}`,
      14,
      22,
    )
    doc.text(
      `Generated ${new Date().toLocaleString('en-KE')} · ${rows.length} units · ${formatKes(
        metrics.grossExpected,
      )} gross expected`,
      14,
      27,
    )

    const headers = ['Unit', 'Tenant', 'Status', 'Rent Due', 'Water', 'KPLC', 'Total Owed']
    const columnX = [14, 42, 96, 122, 152, 182, 218]
    let y = 38

    doc.setFontSize(8)
    headers.forEach((header, index) => doc.text(header, columnX[index], y))
    y += 2
    doc.line(14, y, 283, y)
    y += 6

    rows.forEach((billing) => {
      if (y > 196) {
        doc.addPage()
        y = 20
      }

      const values = [
        billing.unit.unitNumber,
        billing.unit.tenantName ?? 'Vacant',
        billing.status,
        formatKes(lineAmount(billing, 'rent')),
        formatKes(lineAmount(billing, 'water')),
        formatKes(lineAmount(billing, 'electricity')),
        formatKes(billing.balanceDue),
      ]

      values.forEach((value, index) => {
        doc.text(String(value).slice(0, 30), columnX[index], y)
      })
      y += 6
    })

    const outstanding = rows.reduce((sum, billing) => sum + billing.balanceDue, 0)
    doc.setFontSize(9)
    doc.text(`Outstanding across exported units: ${formatKes(outstanding)}`, 14, y + 4)
    doc.save(
      `kodiflow-unit-status-${reportFileSlug(activeProperty.name)}-${new Date()
        .toISOString()
        .slice(0, 10)}.pdf`,
    )
  }

  function handleExportOwnerCsv() {
    setActionsOpen(false)
    const generatedAt = new Date()
    const stamp = generatedAt.toISOString().slice(0, 10)
    const rows: string[][] = [
      ['KodiFlow Owner Payout Report'],
      ['Owner', activeWorkspace.ownerName],
      ['Building', activeProperty.name],
      ['Location', activeProperty.address || activeProperty.location],
      ['Billing Period', billingPeriodLabel(activeProperty)],
      ['Generated', generatedAt.toLocaleString('en-KE')],
      [],
      [
        'Unit',
        'Floor',
        'Type',
        'Tenant',
        'Base Rent',
        'Water',
        'Electricity',
        'Garbage',
        'Total Billed',
        'Paid',
        'Balance Due',
      ],
      ...activeUnitBillings.map((billing) => [
        billing.unit.unitNumber,
        String(billing.unit.floor),
        billing.unit.type,
        billing.unit.tenantName ?? 'Vacant',
        String(Math.round(lineAmount(billing, 'rent'))),
        String(Math.round(lineAmount(billing, 'water'))),
        String(Math.round(lineAmount(billing, 'electricity'))),
        String(Math.round(lineAmount(billing, 'garbage'))),
        String(Math.round(billing.totalBilled)),
        String(Math.round(billing.totalPaid)),
        String(Math.round(billing.balanceDue)),
      ]),
      [],
      ['Summary'],
      ['Gross Collections', String(Math.round(metrics.totalCollected))],
      ['Total Operating Expenses', String(Math.round(metrics.totalExpenses))],
      ['Net Owner Payout', String(Math.round(metrics.netOperatingIncome))],
    ]
    const csv = rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')

    anchor.href = url
    anchor.download = `kodiflow-owner-report-${reportFileSlug(activeProperty.name)}-${stamp}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  function handlePrintOwnerStatement() {
    setActionsOpen(false)
    setStatementPrintOpen(true)
  }

  const noiTone =
    metrics.netOperatingIncome > 0
      ? 'success'
      : metrics.netOperatingIncome < 0
        ? 'danger'
        : 'primary'

  return (
    <div data-workspace-scroll className="lg:flex lg:h-screen lg:overflow-hidden">
      <DesktopSidebar
        section={section}
        filter={filter}
        unitsFocused={dashboardUnitsFocus}
        onOverview={handleOpenOverview}
        onUnits={handleOpenUnits}
        onTenants={handleOpenTenants}
        onSelectSection={(next) => {
          setDashboardSection(next)
          resetDesktopMainScroll()
        }}
      />
      <div
        ref={mainRef}
        className="lg:h-full lg:min-h-0 lg:min-w-0 lg:flex-1 lg:overflow-y-auto"
      >
      <div className="mx-auto max-w-page px-md py-xl lg:px-lg lg:py-2xl">
      <header className="border-b border-border pb-lg lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-md">
        <div className="flex flex-col gap-md sm:flex-row sm:items-start sm:justify-between lg:min-w-[16rem] lg:flex-1">
          <div className="hidden min-w-0 flex-1 items-center gap-md lg:flex">
            <div className="min-w-0">
              <h1 className="flex min-w-0 items-center gap-xs text-section text-text">
                <span className="truncate">{activeProperty.name}</span>
                <span aria-hidden="true" className="text-text-muted">
                  •
                </span>
                <span className="truncate text-text-muted">
                  {propertyLocationLine(activeProperty, activeWorkspace.location)}
                </span>
              </h1>
              <p className="mt-xs text-caption text-text-muted">
                Owner workspace · {activeWorkspace.name}
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-xs rounded-full border px-sm py-xs text-caption ${
                user
                  ? 'border-success/30 bg-success-soft text-success'
                  : 'border-border bg-surface text-text-muted'
              }`}
            >
              <span
                className={`size-2 rounded-full ${user ? 'bg-success' : 'bg-text-muted'}`}
                aria-hidden="true"
              />
              {user ? (isSyncing ? 'Syncing…' : 'Live Workspace') : 'Demo Mode'}
            </span>
          </div>

          <div ref={workspaceMenuRef} className="relative min-w-0 lg:hidden">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={workspaceMenuOpen}
              onClick={() => setWorkspaceMenuOpen((open) => !open)}
              className="focus-ring flex max-w-full items-center gap-sm rounded-md border border-transparent p-xs text-left hover:border-border hover:bg-surface-subtle"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-label text-primary-contrast shadow-card">
                {getInitials(ownerDisplayName)}
              </span>
              <span className="min-w-0">
                <h1 className="truncate text-section text-text">{ownerDisplayName}</h1>
                <span className="mt-xs flex items-center gap-xs truncate text-caption text-text-muted">
                  <MapPin className="size-3 shrink-0" aria-hidden="true" />
                  {activeProperty.name} •{' '}
                  {propertyLocationLine(activeProperty, activeWorkspace.location)}
                </span>
              </span>
              <ChevronDown className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {workspaceMenuOpen ? (
                <motion.div
                  key="workspace-menu"
                  role="menu"
                  aria-label="Owner workspaces and buildings"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="absolute left-0 top-full z-50 mt-sm max-h-[70vh] w-72 max-w-[calc(100vw-2rem)] origin-top-left overflow-y-auto rounded-md border border-border bg-surface p-xs text-text shadow-elevated"
                >
                  <p className="px-sm py-xs text-caption uppercase tracking-wide text-text-muted">
                    Owner workspaces
                  </p>
                  {workspaces.map((workspace) => {
                    const isActive = workspace.id === activeWorkspace.id
                    const unitCount = workspace.properties.reduce(
                      (sum, property) => sum + property.units.length,
                      0,
                    )

                    return (
                      <button
                        key={workspace.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onClick={() => {
                          selectWorkspace(workspace.id)
                          setWorkspaceMenuOpen(false)
                          closeInvoiceDrawer()
                        }}
                        className={`focus-ring flex w-full items-center gap-sm rounded-sm px-sm py-sm text-left hover:bg-surface-subtle ${
                          isActive ? 'bg-surface-subtle' : ''
                        }`}
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-primary text-caption text-primary-contrast">
                          {getInitials(workspace.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-label text-text">
                            {workspace.name}
                          </span>
                          <span className="block text-caption font-normal text-text-muted">
                            {workspace.properties.length}{' '}
                            {workspace.properties.length === 1 ? 'building' : 'buildings'} ·{' '}
                            {unitCount} units
                          </span>
                        </span>
                        {isActive ? (
                          <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />
                        ) : null}
                      </button>
                    )
                  })}
                  <p className="mt-xs border-t border-border px-sm py-xs pt-sm text-caption uppercase tracking-wide text-text-muted">
                    Buildings
                  </p>
                  {activeWorkspace.properties.map((property) => {
                    const isActive = property.id === activeProperty.id

                    return (
                      <button
                        key={property.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onClick={() => {
                          selectProperty(property.id)
                          closeInvoiceDrawer()
                          setWorkspaceMenuOpen(false)
                        }}
                        className={`focus-ring flex w-full items-center gap-sm rounded-sm px-sm py-sm text-left hover:bg-surface-subtle ${
                          isActive ? 'bg-surface-subtle' : ''
                        }`}
                      >
                        <Building2 className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-label text-text">
                            {property.name}
                          </span>
                          <span className="block text-caption font-normal text-text-muted">
                            {property.units.length} units · {property.location || 'No location'}
                          </span>
                        </span>
                        {isActive ? (
                          <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />
                        ) : null}
                      </button>
                    )
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-xs self-start rounded-full border px-sm py-xs text-caption lg:hidden ${
              user
                ? 'border-success/30 bg-success-soft text-success'
                : 'border-border bg-surface text-text-muted'
            }`}
          >
            {user ? (
              <span className="size-2 rounded-full bg-success" aria-hidden="true" />
            ) : (
              <CloudOff className="size-3" aria-hidden="true" />
            )}
            {user ? (isSyncing ? 'Syncing…' : 'Live Workspace') : 'Demo Mode'}
          </span>
        </div>

        <div className="mt-md flex flex-wrap items-center gap-sm lg:ml-auto lg:mt-0 lg:flex-nowrap">
            <div className="relative hidden min-w-0 flex-1 lg:block lg:max-w-[14rem] xl:max-w-xs">
              <Search
                className="pointer-events-none absolute left-sm top-1/2 size-4 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search units or tenants…"
                aria-label="Search workspace"
                className="focus-ring h-11 w-full rounded-md border border-border bg-surface pl-8 pr-sm text-label text-text placeholder:text-text-muted"
              />
            </div>
            <Button
              onClick={() => setSmsReconcilerOpen(true)}
              className="min-h-11 lg:shrink-0 lg:bg-electric lg:hover:bg-electric-deep"
            >
              <Plus className="size-4" aria-hidden="true" />
              Record Payment / SMS
            </Button>
            <div ref={actionsMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={actionsOpen}
                onClick={() => setActionsOpen((open) => !open)}
                className="focus-ring inline-flex min-h-11 items-center gap-xs rounded-md border border-border bg-surface px-md py-sm text-label text-text hover:border-accent/60 hover:bg-surface-subtle"
              >
                Actions
                <ChevronDown
                  className={`size-4 transition-transform duration-150 ${
                    actionsOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {actionsOpen ? (
                  <motion.div
                    key="dashboard-actions"
                    role="menu"
                    aria-label="Dashboard actions"
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="fixed left-sm right-sm top-[calc(var(--nav-height)+var(--space-sm))] z-50 max-h-[70vh] origin-top-right overflow-y-auto rounded-md border border-border bg-surface p-xs text-text shadow-elevated sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-sm sm:w-72"
                  >
                    <p className="px-sm py-xs text-caption uppercase tracking-wide text-text-muted">
                      Operations
                    </p>
                    <ActionMenuItem
                      icon={Gauge}
                      label="Rapid Meter Sheet"
                      hint="Capture water and KPLC readings in bulk"
                      onSelect={() => {
                        setActionsOpen(false)
                        setRapidMeterOpen(true)
                      }}
                    />
                    <ActionMenuItem
                      icon={CalendarDays}
                      label="Close Month & Roll Over"
                      hint="Roll balances into the next billing period"
                      onSelect={() => {
                        setActionsOpen(false)
                        setBillingCycleOpen(true)
                      }}
                    />
                    <ActionMenuItem
                      icon={Wrench}
                      label="Open Repairs"
                      hint={`${activeRepairCount} open ${
                        activeRepairCount === 1 ? 'ticket' : 'tickets'
                      }`}
                      onSelect={() => {
                        setActionsOpen(false)
                        setRepairsOpen(true)
                      }}
                    />
                    <ActionMenuItem
                      icon={Bell}
                      label="Send Reminders"
                      hint="Staged WhatsApp or copy reminders"
                      onSelect={() => {
                        setActionsOpen(false)
                        setRemindersOpen(true)
                      }}
                    />

                    <p className="mt-xs border-t border-border px-sm py-xs pt-sm text-caption uppercase tracking-wide text-text-muted">
                      Reports & building
                    </p>
                    <ActionMenuItem
                      icon={Landmark}
                      label="KRA Tax & Levy"
                      hint="7.5% MRI and 1.5% Housing Levy"
                      onSelect={() => {
                        setActionsOpen(false)
                        setKraTaxOpen(true)
                      }}
                    />
                    <ActionMenuItem
                      icon={Download}
                      label="Download Owner CSV"
                      hint="Unit-by-unit breakdown plus payout summary"
                      onSelect={handleExportOwnerCsv}
                    />
                    <ActionMenuItem
                      icon={Printer}
                      label="Print Owner Statement"
                      hint="Clean statement ready to share"
                      onSelect={handlePrintOwnerStatement}
                    />
                    <ActionMenuItem
                      icon={Plus}
                      label="Add Property"
                      hint="Register a new building in this workspace"
                      onSelect={() => {
                        setActionsOpen(false)
                        setSetupWizardOpen(true)
                      }}
                    />
                    {activeProperty.id ? (
                      <ActionMenuItem
                        icon={Pencil}
                        label="Building Settings"
                        hint={`Rates, charges and details for ${activeProperty.name}`}
                        onSelect={() => {
                          setActionsOpen(false)
                          setEditBuildingOpen(true)
                        }}
                      />
                    ) : null}

                    <p className="mt-xs border-t border-border px-sm py-xs pt-sm text-caption uppercase tracking-wide text-text-muted">
                      Team & access
                    </p>
                    <ActionMenuItem
                      icon={Users}
                      label="Caretaker Team"
                      hint="Staff list and PIN resets"
                      onSelect={() => {
                        setActionsOpen(false)
                        setCaretakerTeamOpen(true)
                      }}
                    />
                    <ActionMenuItem
                      icon={ScrollText}
                      label="Audit Log"
                      hint="Every owner and caretaker action"
                      onSelect={() => {
                        setActionsOpen(false)
                        setAuditOpen(true)
                      }}
                    />
                    <ActionMenuItem
                      icon={KeyRound}
                      label="Landlord PIN"
                      hint="4-digit unlock code for caretakers"
                      onSelect={() => {
                        setActionsOpen(false)
                        setPinModalOpen(true)
                      }}
                    />
                    <ActionMenuItem
                      icon={linkCopied ? Check : Copy}
                      label={linkCopied ? 'Caretaker Link Copied' : 'Copy Caretaker Link'}
                      hint="Share field access for this building"
                      onSelect={() => {
                        setActionsOpen(false)
                        void copyText(caretakerUrl(activeBuildingId)).then(() => {
                          setLinkCopied(true)
                          window.setTimeout(() => setLinkCopied(false), 2000)
                        })
                      }}
                    />
                    <ActionMenuItem
                      icon={Lock}
                      label="Lock to Caretaker Mode"
                      hint="Hand the device over in field mode"
                      onSelect={() => {
                        setActionsOpen(false)
                        lockToCaretakerMode()
                      }}
                    />

                    <p className="mt-xs border-t border-border px-sm py-xs pt-sm text-caption uppercase tracking-wide text-text-muted">
                      Danger zone
                    </p>
                    <ActionMenuItem
                      icon={ShieldAlert}
                      label="Reset Workspace Data"
                      hint="Clears units, payments and expenses"
                      tone="danger"
                      onSelect={() => {
                        setActionsOpen(false)
                        setResetWorkspaceOpen(true)
                      }}
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="hidden items-center gap-sm lg:flex">
              <button
                type="button"
                onClick={() => setDashboardSection('arrears')}
                aria-label="Open arrears alerts"
                className="focus-ring relative inline-flex size-11 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-accent/60 hover:bg-surface-subtle hover:text-text"
              >
                <Bell className="size-4" aria-hidden="true" />
                {counts.arrears > 0 ? (
                  <span
                    className="absolute right-2 top-2 size-2 rounded-full bg-danger"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
              <span
                title={ownerDisplayName}
                aria-label={`Signed in as ${ownerDisplayName}`}
                className="inline-flex size-11 items-center justify-center rounded-full bg-electric-deep text-label font-semibold uppercase text-white"
              >
                {getInitials(ownerDisplayName)}
              </span>
            </div>
          </div>

        {activeWorkspace.properties.length > 0 ? (
        <nav aria-label="Dashboard sections" className="mt-lg border-b border-border lg:hidden">
          <div role="tablist" aria-label="Dashboard sections" className="grid grid-cols-5">
            {dashboardSections.map((option) => {
              const Icon = option.icon
              const isActive = section === option.value

              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setDashboardSection(option.value)}
                  className={`focus-ring relative flex min-h-12 flex-col items-center justify-center gap-xs px-xs py-sm text-caption transition-colors ${
                    isActive
                      ? 'text-primary'
                      : 'text-text-muted hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  <Icon className="size-4" strokeWidth={1.5} aria-hidden="true" />
                  <span className="text-center leading-tight">{option.label}</span>
                  {isActive ? (
                    <motion.span
                      layoutId="dashboard-section-underline"
                      transition={pillSpring}
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary"
                    />
                  ) : null}
                </button>
              )
            })}
          </div>
        </nav>
        ) : null}

        {syncError ? (
          <p
            role="alert"
            className="mt-sm rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger lg:basis-full"
          >
            {syncError}
          </p>
        ) : null}
      </header>

      {activeWorkspace.properties.length === 0 && section !== 'settings' ? (
        <section
          aria-label="Welcome to your workspace"
          className="mt-lg rounded-lg border border-dashed border-accent/50 bg-accent-soft p-xl text-center"
        >
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary text-title text-primary-contrast shadow-card">
            {getInitials(ownerDisplayName)}
          </span>
          <h2 className="mt-md text-title text-primary">Welcome, {ownerDisplayName}</h2>
          <p className="mx-auto mt-sm max-w-copy text-body text-text-muted">
            Register your first property to start tracking units, rent, and KRA tax.
          </p>
          <Button onClick={() => setSetupWizardOpen(true)} className="mt-lg">
            <Plus className="size-4" aria-hidden="true" />
            Add Your First Property
          </Button>
        </section>
      ) : (
        <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={section}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
      {section === 'overview' ? (
        <>
      <section
        aria-label="Key performance indicators"
        className="mt-lg grid grid-cols-2 gap-sm sm:gap-md xl:grid-cols-4 max-sm:[&>*:last-child]:col-span-2 lg:hidden"
      >
        <KpiCard
          label="Gross Expected (Rent + Utilities)"
          value={metrics.grossExpected}
          hint={`${metrics.occupiedUnits} occupied units in ${activeProperty.name}`}
          icon={Wallet}
          tone="primary"
        />
        <KpiCard
          label="Collected This Month"
          value={metrics.totalCollected}
          hint={`${collectedPercent}% of gross expected recovered`}
          icon={CircleDollarSign}
          tone="success"
          badge={
            <StatusBadge tone={collectedPercent >= 80 ? 'success' : 'warning'}>
              {collectedPercent}%
            </StatusBadge>
          }
          progress={collectedPercent}
        />
        <KpiCard
          label="Prior Arrears"
          value={priorArrears}
          hint="Carried-forward balances from earlier billing periods"
          icon={Clock}
          tone="warning"
          valueClassName={priorArrears > 0 ? 'text-warning' : 'text-text'}
        />
        <KpiCard
          label="Current Month Unpaid"
          value={currentMonthUnpaid}
          hint="This period's rent and utilities still outstanding"
          icon={CircleDollarSign}
          tone="danger"
          valueClassName={currentMonthUnpaid > 0 ? 'text-danger' : 'text-success'}
        />
        <KpiCard
          label="Tenant Credits / Overpayments"
          value={tenantCredits}
          hint="Opening credits and payments above billed amounts"
          icon={Coins}
          tone="accent"
          valueClassName="text-success"
        />
        <KpiCard
          label="Total Operating Expenses"
          value={metrics.totalExpenses}
          hint={`${propertyExpenses.length} logged building and unit expenses`}
          icon={Receipt}
          tone="warning"
        />
        <KpiCard
          label="Net Operating Income (NOI)"
          value={metrics.netOperatingIncome}
          hint="Collected payments minus operating expenses"
          icon={TrendingUp}
          tone={noiTone}
          valueClassName={
            metrics.netOperatingIncome >= 0 ? 'text-success' : 'text-danger'
          }
        />
      </section>

      <section
        aria-label="Desktop key performance indicators"
        className="mt-lg hidden gap-md lg:grid lg:grid-cols-4"
      >
        <KpiCard
          label="Gross Expected"
          value={metrics.grossExpected}
          hint={`${metrics.occupiedUnits} occupied units · rent + utilities`}
          icon={Wallet}
          tone="primary"
        />
        <KpiCard
          label="Collected This Month"
          value={metrics.totalCollected}
          hint={`${collectedPercent}% of gross expected recovered`}
          icon={CircleDollarSign}
          tone="success"
          badge={
            <StatusBadge tone={collectedPercent >= 80 ? 'success' : 'warning'}>
              {collectedPercent}% recovered
            </StatusBadge>
          }
          progress={collectedPercent}
        />
        <KpiCard
          label="Prior Arrears"
          value={priorArrears}
          hint="Carried forward from earlier periods"
          icon={Clock}
          tone="warning"
          valueClassName={priorArrears > 0 ? 'text-warning' : 'text-text'}
        />
        <KpiCard
          label="Current Month Unpaid"
          value={currentMonthUnpaid}
          hint="This period's rent and utilities outstanding"
          icon={CircleDollarSign}
          tone="danger"
          valueClassName={currentMonthUnpaid > 0 ? 'text-danger' : 'text-success'}
        />
      </section>

      <section
        aria-label="Live ledger charts"
        className="mt-lg grid gap-md lg:hidden lg:grid-cols-12"
      >
        <ChartCard
          trends={liveTrends}
          className="lg:col-span-12"
          onLogExpense={() => setExpenseModalOpen(true)}
        />
      </section>

      <section
        aria-label="Desktop workspace overview"
        className="mt-lg hidden gap-md lg:grid lg:grid-cols-12"
      >
        <CollectionRecoveryCard className="lg:col-span-7" />
        <ArrearsPriorityCard
          className="lg:col-span-5"
          onRemind={() => setRemindersOpen(true)}
        />
        <div ref={desktopUnitsRef} className="scroll-mt-24 lg:col-span-8">
          <CompactUnitStatusCard
            className="h-full"
            units={desktopUnits}
            counts={desktopUnitCounts}
            filter={desktopFilter}
            onFilterChange={setDesktopFilter}
            onOpenUnit={openUnit}
            onFollowUp={handleFollowUp}
            onSendReminder={() => setRemindersOpen(true)}
            onViewReceipt={handleViewReceipt}
            onTenancy={(billing) => setTenancyUnitId(billing.unit.id)}
            onShareVacancies={() => setVacantShareOpen(true)}
            onOpenApplications={() => setApplicationsOpen(true)}
            pendingApplications={pendingApplications}
            onAddUnit={() => setUnitModal({ open: true, unitId: null })}
            onBulkAdd={() => setBulkUnitsOpen(true)}
            onOpenLedger={() => setLedgerOpen(true)}
            onExportPdf={() => void handleExportUnitsPdf()}
          />
        </div>
        <UtilitySubMetersCard className="lg:col-span-4" />
      </section>
        </>
      ) : null}

      {section === 'arrears' ? (
        <div className="mt-lg space-y-lg">
          <ArrearsBreakdownCard onInspectUnit={setSelectedUnitId} />
          <div className="grid gap-md md:grid-cols-2">
            <SectionActionCard
              icon={Bell}
              title="Send payment reminders"
              description="Work the staged reminder ladder: copy a message or open WhatsApp for each tenant."
              actionLabel="Open reminder ladder"
              onAction={() => setRemindersOpen(true)}
            />
            <article className="pulse-box flex h-full flex-col rounded-md border border-border bg-surface p-lg shadow-card">
              <span className="flex size-9 items-center justify-center rounded-md bg-danger/10 text-danger">
                <Clock className="size-4" aria-hidden="true" />
              </span>
              <h3 className="mt-sm text-label text-text">Outstanding snapshot</h3>
              <dl className="mt-sm space-y-xs text-label">
                <div className="flex items-center justify-between gap-sm">
                  <dt className="text-text-muted">Prior arrears</dt>
                  <dd className="text-amount text-warning">{formatKes(priorArrears)}</dd>
                </div>
                <div className="flex items-center justify-between gap-sm">
                  <dt className="text-text-muted">Current month unpaid</dt>
                  <dd className="text-amount text-danger">{formatKes(currentMonthUnpaid)}</dd>
                </div>
                <div className="flex items-center justify-between gap-sm border-t border-border pt-xs">
                  <dt className="text-text-muted">Total outstanding</dt>
                  <dd className="text-amount text-text">{formatKes(metrics.totalArrears)}</dd>
                </div>
              </dl>
            </article>
          </div>
        </div>
      ) : null}

      {section === 'kra' ? (
        <div className="mt-lg space-y-lg">
          <ComplianceAlertStrip
            onOpenKra={() => setKraTaxOpen(true)}
            onOpenRepairs={() => setRepairsOpen(true)}
            onReviewKyc={() => {
              setFilter('occupied')
              setDashboardSection('overview')
            }}
          />
          <div className="grid gap-md md:grid-cols-3">
            <SectionActionCard
              icon={Landmark}
              title="KRA Tax & Levy Center"
              description="7.5% MRI and 1.5% Housing Levy schedules with CSV and PDF exports."
              actionLabel="Open KRA center"
              onAction={() => setKraTaxOpen(true)}
            />
            <SectionActionCard
              icon={Download}
              title="Owner payout CSV"
              description="Unit-by-unit breakdown plus a payout summary for the active building."
              actionLabel="Download CSV"
              onAction={handleExportOwnerCsv}
            />
            <SectionActionCard
              icon={Printer}
              title="Owner statement"
              description="A clean printable statement ready to share with the owner."
              actionLabel="Print statement"
              onAction={handlePrintOwnerStatement}
            />
          </div>
          <PropertyExpensesSection />
        </div>
      ) : null}

      {section === 'utilities' ? (
        <div className="mt-lg space-y-lg">
          {activeProperty.id ? (
            <div className="flex flex-wrap items-center gap-md rounded-md border border-border bg-surface px-md py-sm font-mono text-caption tabular-nums text-text-muted shadow-card">
              <span className="inline-flex items-center gap-xs">
                <Droplets className="size-3.5 text-accent" aria-hidden="true" />
                Water {formatKes(activeProperty.waterRatePerCubicMeter)}/m³
              </span>
              <span className="inline-flex items-center gap-xs">
                <Zap className="size-3.5 text-warning" aria-hidden="true" />
                {electricityRuleLabel(
                  activeProperty.electricityBillingMode,
                  activeProperty.electricityRatePerKwh,
                  activeProperty.fixedElectricityFee,
                )}
              </span>
              <span className="inline-flex items-center gap-xs">
                <Receipt className="size-3.5 text-text-muted" aria-hidden="true" />
                Garbage {formatKes(activeProperty.garbageFeeMonthly)}/month
              </span>
            </div>
          ) : null}
          <div className="grid gap-md lg:grid-cols-12">
            <KplcAuditCard
              className="lg:col-span-8"
              onLogExpense={() => setExpenseModalOpen(true)}
            />
            <div className="lg:col-span-4">
              <SectionActionCard
                icon={Gauge}
                title="Rapid meter sheet"
                description="Capture water and KPLC readings floor by floor with high-usage flags."
                actionLabel="Open meter sheet"
                onAction={() => setRapidMeterOpen(true)}
              />
            </div>
          </div>
        </div>
      ) : null}

      {section === 'settings' ? (
        <div className="mt-lg space-y-lg">
          <section aria-label="Workspace settings">
            <h2 className="text-section text-primary">Workspace settings</h2>
            <p className="mt-xs text-label text-text-muted">
              {activeWorkspace.name} · {activeWorkspace.properties.length}{' '}
              {activeWorkspace.properties.length === 1 ? 'building' : 'buildings'} ·{' '}
              {activeWorkspace.properties.reduce(
                (sum, property) => sum + property.units.length,
                0,
              )}{' '}
              units
            </p>
            <div className="mt-md grid gap-md md:grid-cols-2 xl:grid-cols-3">
              <SectionActionCard
                icon={Building2}
                title="Building settings"
                description={
                  activeProperty.id
                    ? `Rates, charges and details for ${activeProperty.name}.`
                    : 'Register your first building to manage its settings.'
                }
                actionLabel={activeProperty.id ? 'Edit building' : 'Add building'}
                onAction={() => {
                  if (activeProperty.id) {
                    setEditBuildingOpen(true)
                  } else {
                    setSetupWizardOpen(true)
                  }
                }}
              />
              <SectionActionCard
                icon={Plus}
                title="Add property"
                description="Register a new building and its units in this workspace."
                actionLabel="Run setup wizard"
                onAction={() => setSetupWizardOpen(true)}
              />
              <SectionActionCard
                icon={KeyRound}
                title="Landlord PIN"
                description="The 4-digit code that unlocks the dashboard from field mode."
                actionLabel="Set PIN"
                onAction={() => setPinModalOpen(true)}
              />
            </div>
          </section>

          {isPlatformAdmin ? (
            <section
              aria-label="Platform admin console"
              className="rounded-lg border border-royal/30 bg-surface p-md shadow-card"
            >
              <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-sm">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-royal/10 text-royal">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-label font-semibold text-text">
                      Platform administrator access
                    </p>
                    <p className="text-caption text-text-muted">
                      Manage landlord plans, account status and the audit trail.
                    </p>
                  </div>
                </div>
                <a
                  href="/?admin=1"
                  className="focus-ring inline-flex shrink-0 items-center justify-center gap-xs whitespace-nowrap rounded-md bg-royal px-sm py-xs text-label font-semibold text-primary-contrast hover:bg-royal-deep"
                >
                  Platform Admin Console
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
              </div>
            </section>
          ) : null}

          <DataBackupCard />

          <PlatformSupportCard />

          <section aria-label="Team and audit">
            <h2 className="text-section text-primary">Team &amp; audit</h2>
            <p className="mt-xs text-label text-text-muted">
              Staff access, audit history, and device handover for this workspace.
            </p>
            <div className="mt-md grid gap-md md:grid-cols-2 xl:grid-cols-3">
              <SectionActionCard
                icon={Users}
                title="Caretaker team"
                description="Add staff, reset PINs, and review who has field access."
                actionLabel="Manage team"
                onAction={() => setCaretakerTeamOpen(true)}
              />
              <SectionActionCard
                icon={ScrollText}
                title="Audit log"
                description="Every owner and caretaker action across this building."
                actionLabel="Open audit log"
                onAction={() => setAuditOpen(true)}
              />
              <SectionActionCard
                icon={linkCopied ? Check : Copy}
                title="Caretaker link"
                description="Share a direct field-access link for the active building."
                actionLabel={linkCopied ? 'Link copied' : 'Copy link'}
                onAction={() => {
                  void copyText(caretakerUrl(activeBuildingId)).then(() => {
                    setLinkCopied(true)
                    window.setTimeout(() => setLinkCopied(false), 2000)
                  })
                }}
              />
              <SectionActionCard
                icon={Lock}
                title="Caretaker mode"
                description="Lock this device to field mode for a handover."
                actionLabel="Lock device"
                onAction={lockToCaretakerMode}
              />
              <SectionActionCard
                icon={ShieldAlert}
                title="Reset workspace data"
                description="Clear units, payments, and expenses for this workspace. This cannot be undone."
                actionLabel="Reset data"
                tone="danger"
                onAction={() => setResetWorkspaceOpen(true)}
              />
            </div>
          </section>

          <section aria-label="Quick links">
            <h2 className="text-section text-primary">Quick links</h2>
            <p className="mt-xs text-label text-text-muted">
              Jump to the other KodiFlow surfaces.
            </p>
            <div className="mt-md grid gap-md md:grid-cols-2 xl:grid-cols-3">
              <SectionActionCard
                icon={LayoutGrid}
                title="Product Showcase"
                description="See the marketing tour of the KodiFlow workspace."
                actionLabel="Open showcase"
                onAction={() => setActivePage('showcase')}
              />
              <SectionActionCard
                icon={KeyRound}
                title="Caretaker Mode"
                description="Preview the field view as a caretaker."
                actionLabel="Switch to caretaker"
                onAction={() => setActiveRole('caretaker')}
              />
              <SectionActionCard
                icon={UserRound}
                title="Tenant Portal"
                description="Open the tenant statement, payment, and repair portal."
                actionLabel="Open tenant portal"
                onAction={() => openTenantPortal()}
              />
              <SectionActionCard
                icon={Share2}
                title="Vacant Listings"
                description="Preview the public vacant-unit page with room photos."
                actionLabel="Open listings page"
                onAction={() => openPublicListing({ ownerId: user?.id })}
              />
            </div>
          </section>
        </div>
      ) : null}

      {section === 'billing' ? (
        <div className="mt-lg space-y-lg">
          <div className="grid gap-md md:grid-cols-3">
            <SectionActionCard
              icon={MessageSquare}
              title="Record payments"
              description="Paste an M-Pesa or bank SMS and reconcile it against units."
              actionLabel="Record Payment / SMS"
              onAction={() => setSmsReconcilerOpen(true)}
            />
            <SectionActionCard
              icon={ScrollText}
              title="Portfolio ledger"
              description="Every payment and expense in one searchable ledger."
              actionLabel="Inspect full ledger"
              onAction={() => setLedgerOpen(true)}
            />
            <SectionActionCard
              icon={CalendarDays}
              title="Close the month"
              description="Roll balances forward and start the next billing period."
              actionLabel="Close month & roll over"
              onAction={() => setBillingCycleOpen(true)}
            />
          </div>
          <BulkMeterReadingsSection />
          <MonthEndRolloverCard />
          <UtilityReconciliationCard
            key={`utility-reconciliation-${activeProperty.id}-${activeProperty.currentBillingPeriod}`}
          />
        </div>
      ) : null}

      {section === 'overview' || section === 'billing' ? (
      <motion.section
        ref={unitsSectionRef}
        id="units-billing"
        className={`pulse-box mt-lg scroll-mt-24 rounded-lg border border-border bg-surface shadow-card ${
          section === 'overview' ? 'lg:hidden' : ''
        }`}
      >
        {section === 'overview' ? (
          <div>
            <div className="flex flex-col gap-md border-b border-border p-lg md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-section text-primary">Units & Billing</h2>
                <p className="mt-xs text-label text-text-muted">
                  Metered utilities, rent balances, and collection status for {activeProperty.name}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-md">
                <div className="flex flex-wrap gap-xs" role="group" aria-label="Filter units">
                  {unitFilters.map((option) => {
                    const isActive = filter === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setFilter(option.value)}
                        className={`focus-ring relative min-h-11 rounded-full border px-sm py-xs text-caption ${
                          isActive
                            ? 'border-primary text-primary-contrast'
                            : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                        }`}
                      >
                        {isActive ? (
                          <motion.span
                            layoutId="unit-filter-pill"
                            transition={pillSpring}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full bg-primary"
                          />
                        ) : null}
                        <span className="relative z-10">
                          {option.label} · {counts[option.value]}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <Button
                  variant="secondary"
                  onClick={() => setVacantShareOpen(true)}
                  className="shrink-0"
                >
                  <Share2 className="size-4" aria-hidden="true" />
                  Share Vacant Link
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setApplicationsOpen(true)}
                  className="shrink-0"
                >
                  <Inbox className="size-4" aria-hidden="true" />
                  Applications{pendingApplications > 0 ? ` (${pendingApplications})` : ''}
                </Button>
                <Button
                  onClick={() => setUnitModal({ open: true, unitId: null })}
                  className="shrink-0"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Add Unit
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setBulkUnitsOpen(true)}
                  className="shrink-0"
                >
                  <Layers className="size-4" aria-hidden="true" />
                  Bulk Add Units
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setLedgerOpen(true)}
                  className="shrink-0"
                >
                  <ScrollText className="size-4" aria-hidden="true" />
                  Full Ledger
                </Button>
              </div>
            </div>

            <div className="mt-md grid gap-sm md:hidden">
              {filteredUnits.length > 0 ? (
                filteredUnits.map((billing) => {
                  const { unit } = billing
                  const waterLine = billing.lineItems.find((item) => item.type === 'water')
                  const electricityLine = billing.lineItems.find(
                    (item) => item.type === 'electricity',
                  )
                  const status = unitStatusMeta(billing)
                  const photoCount = getUnitPhotos(unit.id).length

                  return (
                    <div
                      key={unit.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openUnitDetails(unit.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          openUnitDetails(unit.id)
                        }
                      }}
                      aria-label={`Open unit ${unit.unitNumber} details`}
                      className="focus-ring w-full min-w-0 cursor-pointer rounded-md border border-border bg-surface p-md text-left shadow-card transition-colors active:bg-surface-subtle"
                    >
                      <div className="flex items-start justify-between gap-sm">
                        <div className="min-w-0">
                          <p className="truncate text-label text-text">
                            Unit {unit.unitNumber}
                          </p>
                          <p className="truncate text-caption text-text-muted">
                            {unit.tenantName ?? 'Vacant'} · {unit.type} ·{' '}
                            {floorDisplayLabel(unit.floor)}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-xs">
                          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                          {unit.status === 'vacant' ? (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                openUnitDetails(unit.id, 'photos')
                              }}
                              aria-label={`Open room photos for unit ${unit.unitNumber}`}
                              className="focus-ring rounded-full border border-border bg-background px-sm py-xs text-caption text-text-muted hover:border-royal/50 hover:text-royal"
                            >
                              {photoCount > 0 ? `${photoCount} photos` : 'No photos'}
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <dl className="mt-sm grid grid-cols-2 gap-x-sm gap-y-xs text-caption">
                        <div className="flex min-w-0 items-center justify-between gap-xs">
                          <dt className="text-text-muted">Rent</dt>
                          <dd className="truncate text-amount text-text">
                            {formatKes(unit.rentAmount)}
                          </dd>
                        </div>
                        <div className="flex min-w-0 items-center justify-between gap-xs">
                          <dt className="text-text-muted">Water</dt>
                          <dd className="truncate text-amount text-text">
                            {formatKes(waterLine?.amount ?? 0)}
                          </dd>
                        </div>
                        <div className="flex min-w-0 items-center justify-between gap-xs">
                          <dt className="text-text-muted">Electricity</dt>
                          <dd className="truncate text-amount text-text">
                            {activeProperty.electricityBillingMode === 'direct_token'
                              ? 'Prepaid'
                              : formatKes(electricityLine?.amount ?? 0)}
                          </dd>
                        </div>
                        <div className="flex min-w-0 items-center justify-between gap-xs">
                          <dt className="text-text-muted">Billed</dt>
                          <dd className="truncate text-amount text-text">
                            {formatKes(billing.totalBilled)}
                          </dd>
                        </div>
                      </dl>
                      <div className="mt-sm flex items-center justify-between gap-sm border-t border-border pt-sm">
                        <span className="text-caption text-text-muted">Balance due</span>
                        <span
                          className={`text-amount ${
                            billing.balanceDue > 0 ? 'text-danger' : 'text-success'
                          }`}
                        >
                          {formatKes(billing.balanceDue)}
                        </span>
                      </div>
                    </div>
                  )
                })
              ) : (
                <p className="rounded-md border border-dashed border-border p-md text-center text-label text-text-muted">
                  No units match this filter.
                </p>
              )}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[72rem] border-collapse text-left">
                <thead>
                  <tr className="bg-surface-subtle">
                    {[
                      'Unit #',
                      'Tenant',
                      'Rent',
                      'Water (m³)',
                      'Electricity',
                      'Garbage',
                      'Total Billed',
                      'Balance Due',
                      'Status',
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-lg py-sm text-caption uppercase tracking-wide text-text-muted"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredUnits.length > 0 ? (
                    filteredUnits.map((billing) => {
                      const { unit } = billing
                      const waterLine = billing.lineItems.find(
                        (item) => item.type === 'water',
                      )
                      const electricityLine = billing.lineItems.find(
                        (item) => item.type === 'electricity',
                      )
                      const garbageLine = billing.lineItems.find(
                        (item) => item.type === 'garbage',
                      )
                      const status = unitStatusMeta(billing)
                      const isOccupied = unit.status === 'occupied'
                      const electricityConsumption = Math.max(
                        0,
                        unit.electricityMeterCurrent - unit.electricityMeterPrevious,
                      )

                      return (
                        <tr
                          key={unit.id}
                          {...clickableRowProps(
                            () => openUnit(billing),
                            `Edit unit ${unit.unitNumber}`,
                          )}
                          className="focus-ring cursor-pointer border-t border-border transition-colors hover:bg-surface-subtle"
                        >
                          <td className="px-lg py-md">
                            <p className="text-label text-text">{unit.unitNumber}</p>
                            <p className="text-caption text-text-muted">
                              {unit.type} · {floorDisplayLabel(unit.floor)}
                            </p>
                          </td>
                          <td className="px-lg py-md">
                            <p className="text-label text-text">
                              {unit.tenantName ?? 'Vacant'}
                            </p>
                            <p className="text-caption text-text-muted">
                              {unit.tenantPhone ?? 'No tenant'}
                            </p>
                          </td>
                          <td className="px-lg py-md">
                            <span className="text-amount text-text">
                              {formatKes(unit.rentAmount)}
                            </span>
                          </td>
                          <td className="px-lg py-md">
                            <span className="text-amount text-text">
                              {waterLine?.quantity ?? 0} m³
                            </span>
                            <span className="ml-xs text-caption text-text-muted">
                              {formatKes(waterLine?.amount ?? 0)}
                            </span>
                          </td>
                          <td className="px-lg py-md">
                            <span className="text-amount text-text">
                              {activeProperty.electricityBillingMode === 'direct_token'
                                ? 'Prepaid'
                                : formatKes(electricityLine?.amount ?? 0)}
                            </span>
                            {activeProperty.electricityBillingMode === 'metered' ? (
                              <span className="ml-xs text-caption text-text-muted">
                                {electricityConsumption} kWh
                              </span>
                            ) : null}
                          </td>
                          <td className="px-lg py-md">
                            <span className="text-amount text-text">
                              {formatKes(garbageLine?.amount ?? 0)}
                            </span>
                          </td>
                          <td className="px-lg py-md">
                            <span className="text-amount text-text">
                              {formatKes(billing.totalBilled)}
                            </span>
                          </td>
                          <td className="px-lg py-md">
                            <span
                              className={`text-amount ${
                                billing.balanceDue > 0 ? 'text-danger' : 'text-success'
                              }`}
                            >
                              {formatKes(billing.balanceDue)}
                            </span>
                          </td>
                          <td className="px-lg py-md">
                            <div className="flex flex-wrap items-center gap-xs">
                              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                              <span onClick={(event) => event.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => openUnit(billing)}
                                  className="focus-ring inline-flex items-center gap-xs rounded-full border border-accent/50 bg-accent-soft px-sm py-xs text-caption text-accent-text hover:border-accent hover:bg-accent-soft/70"
                                >
                                  <Pencil className="size-3.5" aria-hidden="true" />
                                  {isOccupied || unit.tenantName ? 'Edit' : 'Assign Tenant'}
                                </button>
                              </span>
                              <span onClick={(event) => event.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setTenancyUnitId(unit.id)}
                                  className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:bg-surface-subtle hover:text-text"
                                >
                                  <FilePenLine className="size-3.5" aria-hidden="true" />
                                  Tenancy
                                </button>
                              </span>
                              {isOccupied ? null : (
                                <span onClick={(event) => event.stopPropagation()}>
                                  <ConfirmDeleteButton
                                    onConfirm={() => deleteUnit(unit.id)}
                                    label="Delete"
                                    confirmLabel="Confirm?"
                                    ariaLabel={`Delete unit ${unit.unitNumber}`}
                                  />
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr className="border-t border-border">
                      <td
                        colSpan={9}
                        className="px-lg py-xl text-center text-label text-text-muted"
                      >
                        No units match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex flex-col gap-md border-b border-border p-lg md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-section text-primary">Expense Ledger</h2>
                <p className="mt-xs text-label text-text-muted">
                  Building and unit costs for {activeProperty.name}.
                </p>
              </div>
              <Button onClick={() => setExpenseModalOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Log Expense
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[64rem] border-collapse text-left">
                <thead>
                  <tr className="bg-surface-subtle">
                    {[
                      'Date',
                      'Category',
                      'Scope',
                      'Description & Vendor',
                      'Receipt',
                      'Amount',
                      '',
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-lg py-sm text-caption uppercase tracking-wide text-text-muted"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {propertyExpenses.length > 0 ? (
                    propertyExpenses.map((expense) => (
                      <tr
                        key={expense.id}
                        className="border-t border-border hover:bg-surface-subtle"
                      >
                        <td className="px-lg py-md text-label text-text">
                          {formatDate(expense.date)}
                        </td>
                        <td className="px-lg py-md">
                          <StatusBadge tone={expenseCategoryTones[expense.category]}>
                            {expenseCategoryLabels[expense.category]}
                          </StatusBadge>
                        </td>
                        <td className="px-lg py-md text-label text-text">
                          {expense.unitNumber ? `Unit ${expense.unitNumber}` : 'Whole Building'}
                        </td>
                        <td className="px-lg py-md">
                          <p className="text-label text-text">{expense.description}</p>
                          <p className="text-caption text-text-muted">
                            {expense.vendor ?? 'No vendor'}
                          </p>
                        </td>
                        <td className="px-lg py-md">
                          <StatusBadge
                            tone={expense.receiptAttached ? 'success' : 'warning'}
                          >
                            {expense.receiptAttached ? 'Attached' : 'Missing'}
                          </StatusBadge>
                        </td>
                        <td className="px-lg py-md">
                          <span className="text-amount text-text">
                            {formatKes(expense.amount)}
                          </span>
                        </td>
                        <td className="px-lg py-md text-right">
                          <ConfirmDeleteButton
                            onConfirm={() => deleteExpense(expense.id)}
                            label="Delete"
                            confirmLabel="Confirm?"
                            ariaLabel={`Delete expense ${expense.description}`}
                          />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-t border-border">
                      <td
                        colSpan={7}
                        className="px-lg py-xl text-center text-label text-text-muted"
                      >
                        No expenses logged for this building yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </motion.section>
      ) : null}
        </motion.div>
      </AnimatePresence>

      <div className="mt-lg flex flex-wrap items-center justify-between gap-sm text-caption text-text-muted">
        <span className="inline-flex items-center gap-xs">
          <Gauge className="size-3.5" aria-hidden="true" />
          Readings and balances refresh live from the owner workspace.
          <Breathing>
            <span className="size-2 rounded-full bg-success" aria-hidden="true" />
          </Breathing>
        </span>
        <span className="inline-flex items-center gap-xs">
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
          Select a building tab to switch the full ledger.
        </span>
      </div>
        </>
      )}

      <InvoiceDrawer
        unitId={drawerUnitId}
        focusSection={drawerFocusSection}
        onClose={closeInvoiceDrawer}
      />
      <AnimatePresence>
        {expenseModalOpen ? (
          <ExpenseFormModal
            key="expense-form-modal"
            onClose={() => setExpenseModalOpen(false)}
          />
        ) : null}
        {ledgerOpen ? (
          <PortfolioLedgerModal
            key="portfolio-ledger-modal"
            onClose={() => setLedgerOpen(false)}
          />
        ) : null}
        {addBuildingOpen ? (
          <AddPropertyModal
            key="add-building-modal"
            onClose={() => setAddBuildingOpen(false)}
          />
        ) : null}
        {editBuildingOpen ? (
          <AddPropertyModal
            key={`edit-building-modal-${activeProperty.id}`}
            propertyId={activeProperty.id}
            onClose={() => setEditBuildingOpen(false)}
          />
        ) : null}
        {unitModal.open ? (
          <UnitFormModal
            key={`unit-form-modal-${unitModal.unitId ?? 'new'}-${applicationPrefill?.tenantName ?? ''}`}
            unitId={unitModal.unitId}
            prefill={applicationPrefill ?? undefined}
            onClose={() => {
              setUnitModal({ open: false, unitId: null })
              setApplicationPrefill(null)
            }}
          />
        ) : null}
        {tenancyUnitId ? (
          <TenancyAgreementModal
            key={`tenancy-modal-${tenancyUnitId}`}
            unitId={tenancyUnitId}
            onClose={() => setTenancyUnitId(null)}
          />
        ) : null}
        {vacantShareOpen ? (
          <VacantListingShareModal
            key="vacant-listing-share-modal"
            onClose={() => setVacantShareOpen(false)}
          />
        ) : null}
        {applicationsOpen ? (
          <RentalApplicationsModal
            key="rental-applications-modal"
            onClose={() => setApplicationsOpen(false)}
            onApprove={handleApproveApplication}
          />
        ) : null}
        {billingCycleOpen ? (
          <BillingCycleModal
            key="billing-cycle-modal"
            onClose={() => setBillingCycleOpen(false)}
          />
        ) : null}
        {bulkUnitsOpen ? (
          <BulkAddUnitsModal key="bulk-units-modal" onClose={() => setBulkUnitsOpen(false)} />
        ) : null}
        {pinModalOpen ? (
          <CaretakerPinModal key="caretaker-pin-modal" onClose={() => setPinModalOpen(false)} />
        ) : null}
        {resetWorkspaceOpen ? (
          <ResetWorkspaceModal
            key="reset-workspace-modal"
            onClose={() => setResetWorkspaceOpen(false)}
          />
        ) : null}
        {smsReconcilerOpen ? (
          <SmsReconcilerModal
            key="sms-reconciler-modal"
            onClose={() => setSmsReconcilerOpen(false)}
          />
        ) : null}
        {setupWizardOpen ? (
          <PropertySetupWizard
            key="property-setup-wizard"
            onClose={() => setSetupWizardOpen(false)}
          />
        ) : null}
        {remindersOpen ? (
          <SendRemindersModal
            key="send-reminders-modal"
            onClose={() => setRemindersOpen(false)}
          />
        ) : null}
        {kraTaxOpen ? (
          <KraTaxReportModal key="kra-tax-modal" onClose={() => setKraTaxOpen(false)} />
        ) : null}
        {repairsOpen ? (
          <RepairsDrawer key="repairs-drawer" onClose={() => setRepairsOpen(false)} />
        ) : null}
        {rapidMeterOpen ? (
          <RapidMeterSheetModal
            key="rapid-meter-modal"
            onClose={() => setRapidMeterOpen(false)}
          />
        ) : null}
        {auditOpen ? (
          <AuditTrailModal key="audit-trail-modal" onClose={() => setAuditOpen(false)} />
        ) : null}
        {caretakerTeamOpen ? (
          <CaretakerTeamModal
            key="caretaker-team-modal"
            onClose={() => setCaretakerTeamOpen(false)}
          />
        ) : null}
      </AnimatePresence>

      {statementPrintOpen ? (
        <OwnerStatementPrintDocument onDone={closeStatementPrint} />
      ) : null}
      </div>
      </div>
    </div>
  )
}
