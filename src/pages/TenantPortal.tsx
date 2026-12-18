import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Download,
  Droplets,
  Eye,
  EyeOff,
  FilePenLine,
  HelpCircle,
  KeyRound,
  ListChecks,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Phone,
  Receipt,
  Send,
  ShieldCheck,
  Smartphone,
  UserPlus,
  UserRound,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '../components/Button'
import { MoveOutStatementCard } from '../components/MoveOutStatementCard'
import { TenantMeterProofCard } from '../components/TenantMeterProofCard'
import { ReceiptDocument } from '../components/ReceiptPrintModal'
import { StatusBadge } from '../components/StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import {
  downloadReceipt,
  receiptFileName,
  type ReceiptExportFormat,
} from '../lib/receiptExport'
import {
  TENANT_PORTAL_AGREEMENT_COLUMNS,
  buildTenancyDraft,
  downloadTenancyAgreementPdf,
  tenancyAgreementFromRow,
  type TenancyAgreementRow,
} from '../lib/tenancyAgreement'
import { supabase } from '../lib/supabase'
import {
  checkRateLimit,
  clearRateLimit,
  isValidKenyanPhone,
  isValidPositiveAmount,
  rateLimitMessage,
  sanitizeText,
} from '../lib/security'
import {
  normalizeKenyanPhone,
  sanitizeAmountInput,
  sanitizePhoneInput,
  validateIdNumber,
} from '../lib/validation'
import {
  MAINTENANCE_CATEGORY_LABELS,
  MOVE_IN_CONDITION_LABELS,
  formatBuildingPhysicalAddress,
  type MaintenanceCategory,
  type MaintenanceStatus,
  type MaintenanceTicket,
  type MoveInConditionStatus,
  type Property,
  type TenancyAgreement,
  type TenantAccountSession,
  type Unit,
  type UnitBilling,
  type Workspace,
} from '../types/kodi'

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

interface TenantUnitMatch {
  unit: Unit
  property: Property
  workspace: Workspace
}

const floorLabels = [
  'Ground Floor',
  'First Floor',
  'Second Floor',
  'Third Floor',
  'Fourth Floor',
  'Fifth Floor',
  'Rooftop',
]

const maintenanceCategories: MaintenanceCategory[] = [
  'plumbing',
  'electrical',
  'door_lock',
  'other',
]

function floorLabel(floor: number): string {
  return floorLabels[floor] ?? `Floor ${floor}`
}

function findUnitsByPhone(
  workspaces: Workspace[],
  phone: string | null,
): TenantUnitMatch[] {
  const normalizedPhone = normalizeKenyanPhone(phone)

  if (!normalizedPhone) {
    return []
  }

  const matches: TenantUnitMatch[] = []

  for (const workspace of workspaces) {
    for (const property of workspace.properties) {
      for (const unit of property.units) {
        if (unit.status !== 'occupied') {
          continue
        }

        // Units may store the tenant number with spaces, dashes, a leading
        // "+254", "254…" or "07…": compare the normalized form every time.
        const registered = [unit.tenantPhone ?? '', ...unit.secondaryPhones]

        if (registered.some((entry) => normalizeKenyanPhone(entry) === normalizedPhone)) {
          matches.push({ unit, property, workspace })
        }
      }
    }
  }

  return matches
}

function findUnitMatch(
  workspaces: Workspace[],
  unitId: string | null,
): TenantUnitMatch | null {
  if (!unitId) {
    return null
  }

  for (const workspace of workspaces) {
    for (const property of workspace.properties) {
      const unit = property.units.find((candidate) => candidate.id === unitId)

      if (unit) {
        return { unit, property, workspace }
      }
    }
  }

  return null
}

function formatPhone(phone: string | null | undefined): string {
  const normalized = normalizeKenyanPhone(phone)

  if (!normalized) {
    return phone?.trim() || 'No phone on file'
  }

  const local = normalized.slice(3)
  return `+254 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`
}

const periodFormatter = new Intl.DateTimeFormat('en-KE', {
  month: 'long',
  year: 'numeric',
})

function billingPeriodLabel(property: Property): string {
  const [year, month] = (property.currentBillingPeriod || '').split('-').map(Number)

  if (year && month) {
    return periodFormatter.format(new Date(year, month - 1, 1))
  }

  return property.billingCycleStartedAt
    ? `Since ${formatDate(property.billingCycleStartedAt)}`
    : 'Current billing period'
}

function settlementDetails(
  property: Property,
  unit: Unit,
): { label: string; value: string }[] {
  if (property.settlementType === 'till') {
    return [
      { label: 'M-Pesa Till', value: property.accountOrShortcode || 'Ask your caretaker' },
      { label: 'Account Ref', value: unit.unitNumber },
    ]
  }

  if (property.settlementType === 'bank') {
    return [
      { label: 'Bank', value: property.payingBank || 'Bank transfer' },
      {
        label: 'Account No.',
        value: property.accountOrShortcode || 'Ask your caretaker',
      },
      { label: 'Payment Ref', value: unit.unitNumber },
    ]
  }

  return [
    {
      label: 'M-Pesa Paybill',
      value: property.accountOrShortcode || 'Ask your caretaker',
    },
    { label: 'Account No.', value: unit.unitNumber },
  ]
}

function categoryIcon(category: MaintenanceCategory): LucideIcon {
  if (category === 'plumbing') {
    return Droplets
  }

  if (category === 'electrical') {
    return Zap
  }

  if (category === 'door_lock') {
    return Lock
  }

  return HelpCircle
}

function CategoryGlyph({
  category,
  className,
}: {
  category: MaintenanceCategory
  className?: string
}) {
  if (category === 'plumbing') {
    return <Droplets className={className} aria-hidden="true" />
  }

  if (category === 'electrical') {
    return <Zap className={className} aria-hidden="true" />
  }

  if (category === 'door_lock') {
    return <Lock className={className} aria-hidden="true" />
  }

  return <HelpCircle className={className} aria-hidden="true" />
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-KE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormatter.format(date)
}

function seenByLabel(acknowledgedBy: string): string {
  if (acknowledgedBy === 'Landlord' || acknowledgedBy.startsWith('Caretaker')) {
    return acknowledgedBy
  }

  return `Caretaker ${acknowledgedBy}`
}

const repairStatusRank: Record<MaintenanceStatus, number> = {
  open: 0,
  in_progress: 1,
  resolved: 2,
}

const repairSteps: { status: MaintenanceStatus; label: string }[] = [
  { status: 'open', label: 'Submitted' },
  { status: 'in_progress', label: 'Seen' },
  { status: 'resolved', label: 'Resolved' },
]

function generateMpesaReceipt(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'
  let suffix = ''

  for (let index = 0; index < 8; index += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)]
  }

  return `QH${suffix}`
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function inputClass(hasError = false): string {
  return `focus-ring w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-secondary/40'
  }`
}

const TENANT_SESSION_STORAGE_KEY = 'kodiflow_tenant_session'

type TenantAuthTab = 'signin' | 'signup' | 'pay'

const authPillSpring = { type: 'spring', stiffness: 420, damping: 34 } as const

// Only the phone number is remembered, to prefill sign-in. The PIN/password
// stays in memory for the tab's lifetime and is never written to storage.
function readStoredTenantPhone(): string {
  if (typeof window === 'undefined') {
    return ''
  }

  try {
    const raw = window.localStorage.getItem(TENANT_SESSION_STORAGE_KEY)

    if (!raw) {
      return ''
    }

    const parsed: unknown = JSON.parse(raw)

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return ''
    }

    const phone = (parsed as Record<string, unknown>).phone
    return typeof phone === 'string' ? normalizeKenyanPhone(phone) ?? '' : ''
  } catch {
    return ''
  }
}

function persistTenantPhone(phone: string | null): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    if (phone) {
      window.localStorage.setItem(TENANT_SESSION_STORAGE_KEY, JSON.stringify({ phone }))
    } else {
      window.localStorage.removeItem(TENANT_SESSION_STORAGE_KEY)
    }
  } catch {
    // The session stays in memory when storage is unavailable.
  }
}

function sessionFromRpc(phone: string, data: unknown): TenantAccountSession {
  const payload = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}

  return {
    phone,
    signedInAt:
      typeof payload.signedInAt === 'string' ? payload.signedInAt : new Date().toISOString(),
  }
}

/* ------------------------------------------------------------------ */
/* Tenant portal page                                                  */
/* ------------------------------------------------------------------ */

export function TenantPortal() {
  const {
    workspaces,
    tenantPortal,
    closeTenantPortal,
    getUnitBillingFor,
    openTenantPortal,
    loadVerifiedTenantPortal,
    verifiedTenantPhone,
    clearVerifiedTenantPortal,
    syncError,
  } = useKodi()
  const [tenantSession, setTenantSession] = useState<TenantAccountSession | null>(null)
  const [tenantSecret, setTenantSecret] = useState('')
  const [prefillPhone] = useState(readStoredTenantPhone)
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null)
  const [receiptExport, setReceiptExport] = useState<{
    paymentId: string
    format: ReceiptExportFormat
  } | null>(null)
  const [receiptExportError, setReceiptExportError] = useState('')
  const [portalDataError, setPortalDataError] = useState('')
  const [ticketRefreshKey, setTicketRefreshKey] = useState(0)

  const matches = useMemo(() => {
    if (!tenantSession) {
      return []
    }

    // Once the server has verified this phone, every unit in the workspace
    // already belongs to the tenant.
    if (verifiedTenantPhone && verifiedTenantPhone === tenantSession.phone) {
      return workspaces.flatMap((workspace) =>
        workspace.properties.flatMap((property) =>
          property.units.map((unit) => ({ unit, property, workspace })),
        ),
      )
    }

    return findUnitsByPhone(workspaces, tenantSession.phone)
  }, [tenantSession, verifiedTenantPhone, workspaces])
  const requestedUnitId = tenantPortal?.unitId ?? null
  const requestedUnitMatch =
    requestedUnitId && matches.some((match) => match.unit.id === requestedUnitId)
      ? requestedUnitId
      : null
  const effectiveUnitId =
    selectedUnitId && matches.some((match) => match.unit.id === selectedUnitId)
      ? selectedUnitId
      : requestedUnitMatch ?? (matches.length === 1 ? matches[0].unit.id : null)
  const selectedMatch = findUnitMatch(workspaces, effectiveUnitId)
  const resolvedUnitId = selectedMatch?.unit.id ?? null
  const billing = selectedMatch ? getUnitBillingFor(selectedMatch.unit.id) : undefined

  // A displayed unit always wins over a stale lookup warning: the banner is
  // only for the case where no unit could be resolved at all (live or demo).
  // It also clears an error that arrives after the unit has already rendered.
  useEffect(() => {
    if (resolvedUnitId && portalDataError) {
      setPortalDataError('')
    }
  }, [resolvedUnitId, portalDataError])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  // Load the tenant's unit, building, payments, and tickets through the
  // server-scoped RPC whenever a verified session (or the repair refresh
  // key) changes. The secret is held in memory only.
  useEffect(() => {
    if (!tenantSession || !tenantSecret) {
      return
    }

    let active = true

    void loadVerifiedTenantPortal(tenantSession.phone, tenantSecret)
      .then(() => {
        if (active) {
          setPortalDataError('')
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setPortalDataError(
            error instanceof Error
              ? error.message
              : 'Could not load your unit details. Try signing in again.',
          )
        }
      })

    return () => {
      active = false
    }
  }, [tenantSession, tenantSecret, ticketRefreshKey, loadVerifiedTenantPortal])

  function handleSignedIn(nextSession: TenantAccountSession, secret: string) {
    const signedInMatches = findUnitsByPhone(workspaces, nextSession.phone)
    const requestedUnit =
      tenantPortal?.unitId &&
      signedInMatches.some((match) => match.unit.id === tenantPortal.unitId)
        ? tenantPortal.unitId
        : null

    setTenantSession(nextSession)
    setTenantSecret(secret)
    persistTenantPhone(nextSession.phone)
    setSelectedUnitId(requestedUnit)
    openTenantPortal(requestedUnit ? { unitId: requestedUnit } : {})
  }

  function handleSignOut() {
    setTenantSession(null)
    setTenantSecret('')
    persistTenantPhone(null)
    setSelectedUnitId(null)
    setPortalDataError('')
    clearVerifiedTenantPortal()
    openTenantPortal({})
  }

  function handleDownloadReceipt(paymentId: string) {
    setReceiptExportError('')
    setReceiptExport({ paymentId, format: 'pdf' })
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-text">
      <header className="navbar-glass sticky top-0 z-30 border-b border-border">
        <div className="mx-auto flex h-[var(--nav-height)] max-w-page items-center justify-between gap-md px-md lg:px-lg">
          <button
            type="button"
            onClick={closeTenantPortal}
            className="focus-ring flex items-center gap-sm rounded-md p-xs text-left hover:bg-surface-subtle"
            aria-label="Back to the KodiFlow homepage"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-contrast shadow-card">
              <Building2 className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-section leading-tight">
                Kodi<span className="text-accent">Flow</span>
              </span>
              <span className="block text-caption font-normal text-text-muted">
                Tenant self-service
              </span>
            </span>
          </button>

          <div className="flex items-center gap-sm">
            <StatusBadge tone="success" className="hidden sm:inline-flex">
              <ShieldCheck className="size-3" aria-hidden="true" />
              PIN protected · private
            </StatusBadge>
            <button
              type="button"
              onClick={closeTenantPortal}
              className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
            >
              <ArrowLeft className="size-3" aria-hidden="true" />
              Back to site
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-page flex-1 px-md py-xl lg:px-lg">
        {syncError ? (
          <p
            role="alert"
            className="mb-md rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
          >
            {syncError}
          </p>
        ) : null}
        {portalDataError ? (
          <p
            role="alert"
            className="mb-md rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
          >
            {portalDataError}
          </p>
        ) : null}
        {tenantSession && matches.length > 1 ? (
          <UnitSwitcher
            matches={matches}
            activeUnitId={effectiveUnitId}
            onSelect={setSelectedUnitId}
          />
        ) : null}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tenantSession ? 'portal' : 'auth'}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
        {tenantSession && selectedMatch && billing ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <p className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-text-muted">
                <Building2 className="size-3.5 text-accent" aria-hidden="true" />
                {selectedMatch.property.name} · Unit {selectedMatch.unit.unitNumber}
              </p>
              <div className="flex flex-wrap items-center gap-sm">
                <span className="inline-flex items-center gap-xs text-caption text-text-muted">
                  <ShieldCheck className="size-3 text-success" aria-hidden="true" />
                  Signed in as {formatPhone(tenantSession.phone)}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-danger/50 hover:text-danger"
                >
                  <LogOut className="size-3" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            </div>

            {receiptExportError ? (
              <p
                role="alert"
                className="mt-md rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
              >
                {receiptExportError}
              </p>
            ) : null}

            <div className="mt-lg grid gap-lg lg:grid-cols-12">
              <div className="space-y-lg lg:col-span-7">
                <UnitSummaryCard match={selectedMatch} billing={billing} />
                <TenancyAgreementCard
                  key={`tenancy-${selectedMatch.unit.id}`}
                  match={selectedMatch}
                />
                <StatementCard billing={billing} />
                <TenantMeterProofCard
                  key={`meter-proof-${selectedMatch.unit.id}`}
                  unitId={selectedMatch.unit.id}
                  tenantPhone={tenantSession.phone}
                  tenantSecret={tenantSecret}
                />
                <MoveOutStatementCard
                  key={`move-out-${selectedMatch.unit.id}`}
                  unitId={selectedMatch.unit.id}
                  tenantPhone={tenantSession.phone}
                  propertyAddress={formatBuildingPhysicalAddress(selectedMatch.property)}
                  ownerName={selectedMatch.workspace.ownerName}
                />
                <ReceiptHistory
                  unitId={selectedMatch.unit.id}
                  onDownloadReceipt={handleDownloadReceipt}
                />
              </div>
              <div className="space-y-lg lg:col-span-5">
                <MpesaPayCard
                  key={selectedMatch.unit.id}
                  match={selectedMatch}
                  billing={billing}
                  onDownloadReceipt={handleDownloadReceipt}
                />
                <MaintenanceCard
                  key={`repairs-${selectedMatch.unit.id}`}
                  match={selectedMatch}
                  onRefresh={() => setTicketRefreshKey((key) => key + 1)}
                />
              </div>
            </div>

            {receiptExport ? (
              <ReceiptExport
                key={`${receiptExport.paymentId}-${receiptExport.format}`}
                property={selectedMatch.property}
                workspace={selectedMatch.workspace}
                unitId={selectedMatch.unit.id}
                paymentId={receiptExport.paymentId}
                format={receiptExport.format}
                onDone={(error) => {
                  setReceiptExport(null)

                  if (error) {
                    setReceiptExportError(error)
                  }
                }}
              />
            ) : null}
          </>
        ) : tenantSession ? (
          <TenantEmptyState
            phone={tenantSession.phone}
            matchCount={matches.length}
            onSignOut={handleSignOut}
          />
        ) : (
          <div className="mx-auto max-w-copy">
            <TenantAuthCard
              initialPhone={tenantPortal?.phone || prefillPhone}
              onSignedIn={handleSignedIn}
            />

            <section className="mt-lg grid gap-md sm:grid-cols-3">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Private by default',
                  copy: 'Your PIN unlocks your balance, receipts, and repair desk — never your phone alone.',
                },
                {
                  icon: Receipt,
                  title: 'Itemized & receipted',
                  copy: 'See rent, water, KPLC, garbage, arrears and every receipt.',
                },
                {
                  icon: Wrench,
                  title: 'Report repairs',
                  copy: 'Send a maintenance ticket straight to the landlord queue.',
                },
              ].map((feature) => {
                const Icon = feature.icon
                return (
                  <article
                    key={feature.title}
                    className="rounded-md border border-border bg-surface p-md shadow-card"
                  >
                    <span className="flex size-9 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <h2 className="mt-sm text-label text-primary">{feature.title}</h2>
                    <p className="mt-xs text-caption font-normal text-text-muted">
                      {feature.copy}
                    </p>
                  </article>
                )
              })}
            </section>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-page flex-col gap-xs px-md py-lg text-caption font-normal text-text-muted sm:flex-row sm:items-center sm:justify-between lg:px-lg">
          <span>KodiFlow · Tenant portal · Private, PIN-protected self-service.</span>
          <span>Payments are credited to your unit account code automatically.</span>
        </div>
      </footer>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tenant account access                                               */
/* ------------------------------------------------------------------ */

function UnitSwitcher({
  matches,
  activeUnitId,
  onSelect,
}: {
  matches: TenantUnitMatch[]
  activeUnitId: string | null
  onSelect: (unitId: string) => void
}) {
  return (
    <div
      role="group"
      aria-label="Switch between your units"
      className="mb-md flex flex-wrap items-center gap-xs rounded-full border border-border bg-surface p-xs shadow-card"
    >
      <span className="px-sm text-caption uppercase tracking-wide text-text-muted">
        Your units
      </span>
      {matches.map((match) => {
        const isActive = match.unit.id === activeUnitId

        return (
          <button
            key={match.unit.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelect(match.unit.id)}
            className={`focus-ring relative rounded-full px-sm py-xs text-caption ${
              isActive
                ? 'text-primary-contrast'
                : 'text-text-muted hover:bg-surface-subtle hover:text-text'
            }`}
          >
            {isActive ? (
              <motion.span
                layoutId="tenant-unit-switch-pill"
                transition={authPillSpring}
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-primary"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-xs">
              <Building2 className="size-3" aria-hidden="true" />
              {match.property.name} · {match.unit.unitNumber}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function TenantEmptyState({
  phone,
  matchCount,
  onSignOut,
}: {
  phone: string
  matchCount: number
  onSignOut: () => void
}) {
  const hasMatches = matchCount > 0

  return (
    <div className="mx-auto max-w-copy">
      <section className="rounded-lg border border-border bg-surface p-lg shadow-card">
        <div className="flex items-center gap-sm">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-warning/10 text-warning">
            {hasMatches ? (
              <Building2 className="size-5" aria-hidden="true" />
            ) : (
              <AlertCircle className="size-5" aria-hidden="true" />
            )}
          </span>
          <div>
            <p className="text-caption uppercase tracking-wide text-accent">Tenant portal</p>
            <h1 className="text-title text-primary">
              {hasMatches ? 'Choose your unit' : 'No unit linked yet'}
            </h1>
          </div>
        </div>

        <p className="mt-md text-body text-text-muted">
          {hasMatches
            ? `Your number ${formatPhone(phone)} is linked to more than one unit. Pick the unit you want to view from the switcher above.`
            : `We could not find an occupied unit for ${formatPhone(phone)} right now.`}
        </p>

        {hasMatches ? null : (
          <p className="mt-sm text-caption font-normal text-text-muted">
            If you just moved in, ask your caretaker to add this number to your tenancy. If your
            tenancy was recently updated, refresh this page in a moment.
          </p>
        )}

        <div className="mt-md flex flex-wrap gap-sm">
          <button
            type="button"
            onClick={onSignOut}
            className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-danger/50 hover:text-danger"
          >
            <LogOut className="size-3" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </section>
    </div>
  )
}

function TenantAuthCard({
  initialPhone,
  onSignedIn,
}: {
  initialPhone: string
  onSignedIn: (session: TenantAccountSession, secret: string) => void
}) {
  const [tab, setTab] = useState<TenantAuthTab>('signin')
  const [phone, setPhone] = useState(initialPhone)
  const [secret, setSecret] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  const [confirmSecret, setConfirmSecret] = useState('')
  const [showConfirmSecret, setShowConfirmSecret] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetPhone, setResetPhone] = useState(initialPhone)
  const [resetUnitCode, setResetUnitCode] = useState('')
  const [resetIdProof, setResetIdProof] = useState('')
  const [resetSecret, setResetSecret] = useState('')
  const [showResetSecret, setShowResetSecret] = useState(false)
  const [resetConfirmSecret, setResetConfirmSecret] = useState('')
  const [showResetConfirmSecret, setShowResetConfirmSecret] = useState(false)
  const [resetError, setResetError] = useState('')
  const [resetBusy, setResetBusy] = useState(false)
  const tabs: { value: TenantAuthTab; label: string; icon: LucideIcon }[] = [
    { value: 'signin', label: 'Sign In', icon: KeyRound },
    { value: 'signup', label: 'Create Account', icon: UserPlus },
    { value: 'pay', label: 'Pay for Someone Else', icon: CreditCard },
  ]

  function switchTab(nextTab: TenantAuthTab) {
    setTab(nextTab)
    setError('')
    setSecret('')
    setShowSecret(false)
    setConfirmSecret('')
    setShowConfirmSecret(false)
    setResetOpen(false)
    setResetError('')
    setResetSecret('')
    setShowResetSecret(false)
    setResetConfirmSecret('')
    setShowResetConfirmSecret(false)
    setResetIdProof('')
    setResetUnitCode('')
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const normalized = normalizeKenyanPhone(phone)

    if (!normalized || !isValidKenyanPhone(normalized)) {
      setError('Enter a valid Kenyan phone number: 07…, 01…, or +254…')
      return
    }

    if (secret.length < 4) {
      setError('Your PIN or password must be at least 4 characters.')
      return
    }

    if (tab === 'signup' && secret !== confirmSecret) {
      setError('PIN / passwords do not match')
      return
    }

    if (!supabase) {
      // Demo Mode has no cloud tenant accounts: any 4+ character PIN opens the
      // local sample portfolio for the phone entered, so demo move-out
      // statements can be reviewed and acknowledged.
      setSecret('')
      setConfirmSecret('')
      setShowSecret(false)
      setShowConfirmSecret(false)
      onSignedIn({ phone: normalized, signedInAt: new Date().toISOString() }, secret)
      return
    }

    const rateKey = `tenant-auth:${normalized}`
    const limit = checkRateLimit(rateKey, 5, 60_000)

    if (!limit.allowed) {
      setError(rateLimitMessage(limit))
      return
    }

    setBusy(true)

    try {
      const { data, error: rpcError } = await supabase.rpc(
        tab === 'signup' ? 'register_tenant_account' : 'login_tenant_account',
        { p_phone: normalized, p_secret: secret },
      )

      if (rpcError) {
        // Show the exact Supabase message: phone not on a unit, account
        // already exists, wrong PIN, and so on.
        setError(rpcError.message)
        return
      }

      clearRateLimit(rateKey)
      setSecret('')
      setConfirmSecret('')
      setShowSecret(false)
      setShowConfirmSecret(false)
      onSignedIn(sessionFromRpc(normalized, data), secret)
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : 'Could not reach the tenant account service. Try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResetError('')
    const normalized = normalizeKenyanPhone(resetPhone)

    if (!normalized || !isValidKenyanPhone(normalized)) {
      setResetError('Enter the phone number registered on your tenancy: 07…, 01…, or +254…')
      return
    }

    const unitCodeValue = sanitizeText(resetUnitCode.toUpperCase(), 20)

    if (!unitCodeValue) {
      setResetError('Enter your unit code, e.g. A2.')
      return
    }

    const idProof = resetIdProof.replace(/\D/g, '')

    if (idProof.length < 4) {
      setResetError('Enter your National ID number, or at least its last 4 digits.')
      return
    }

    if (resetSecret.length < 4) {
      setResetError('Your new PIN or password must be at least 4 characters.')
      return
    }

    if (resetSecret !== resetConfirmSecret) {
      setResetError('PIN / passwords do not match')
      return
    }

    if (!supabase) {
      setResetError('Cloud sign-in is not configured. Add Supabase environment variables.')
      return
    }

    const rateKey = `tenant-reset:${normalized}`
    const limit = checkRateLimit(rateKey, 5, 60_000)

    if (!limit.allowed) {
      setResetError(rateLimitMessage(limit))
      return
    }

    setResetBusy(true)

    try {
      const { data, error: rpcError } = await supabase.rpc('reset_tenant_account_with_id', {
        p_phone: normalized,
        p_unit_code: unitCodeValue,
        p_id_proof: idProof,
        p_new_secret: resetSecret,
      })

      if (rpcError) {
        setResetError(rpcError.message)
        return
      }

      const nextSecret = resetSecret
      clearRateLimit(rateKey)
      setResetOpen(false)
      setResetSecret('')
      setShowResetSecret(false)
      setResetConfirmSecret('')
      setShowResetConfirmSecret(false)
      setResetIdProof('')
      setResetUnitCode('')
      onSignedIn(sessionFromRpc(normalized, data), nextSecret)
    } catch (resetFailure) {
      setResetError(
        resetFailure instanceof Error
          ? resetFailure.message
          : 'Could not reset your access. Try again.',
      )
    } finally {
      setResetBusy(false)
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-lg shadow-card">
      <div className="flex items-center gap-sm">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <Smartphone className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-caption uppercase tracking-wide text-accent">Tenant portal</p>
          <h1 className="text-title text-primary">Your unit, protected by your PIN</h1>
        </div>
      </div>

      <p className="mt-sm text-body text-text-muted">
        Sign in with the phone number on your tenancy and your PIN or password. Your balance,
        receipts, and repair history never open from a phone number alone.
      </p>

      <div
        role="tablist"
        aria-label="Tenant portal access"
        className="mt-md flex flex-wrap gap-xs rounded-full border border-border bg-surface-subtle p-xs"
      >
        {tabs.map((option) => {
          const Icon = option.icon
          const isActive = tab === option.value

          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => switchTab(option.value)}
              className={`focus-ring relative min-w-0 flex-1 rounded-full px-sm py-xs text-caption ${
                isActive ? 'text-primary-contrast' : 'text-text-muted hover:text-text'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="tenant-auth-tab-pill"
                  transition={authPillSpring}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-primary"
                />
              ) : null}
              <span className="relative z-10 inline-flex items-center justify-center gap-xs whitespace-nowrap">
                <Icon className="size-3.5" aria-hidden="true" />
                {option.label}
              </span>
            </button>
          )
        })}
      </div>

      {tab === 'pay' ? (
        <BlindPayCard />
      ) : (
        <form
          onSubmit={(event) => {
            if (tab === 'signin' && resetOpen) {
              void handleResetSubmit(event)
            } else {
              void handleAuthSubmit(event)
            }
          }}
          className="mt-md space-y-md"
        >
          {tab === 'signin' && resetOpen ? (
            <>
              <div>
                <label htmlFor="tenant-reset-phone" className="text-caption text-text-muted">
                  Registered Phone Number
                </label>
                <input
                  id="tenant-reset-phone"
                  value={resetPhone}
                  onChange={(event) => {
                    setResetPhone(sanitizePhoneInput(event.target.value))
                    setResetError('')
                  }}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0712 345 678"
                  autoFocus
                  className={`${inputClass(Boolean(resetError))} mt-xs`}
                />
              </div>

              <div>
                <label htmlFor="tenant-reset-unit" className="text-caption text-text-muted">
                  Unit Code
                </label>
                <input
                  id="tenant-reset-unit"
                  value={resetUnitCode}
                  onChange={(event) => {
                    setResetUnitCode(event.target.value.toUpperCase())
                    setResetError('')
                  }}
                  placeholder="e.g. A2"
                  maxLength={20}
                  className={`${inputClass(Boolean(resetError))} mt-xs font-mono uppercase`}
                />
              </div>

              <div>
                <label htmlFor="tenant-reset-id" className="text-caption text-text-muted">
                  National ID Number (or last 4 digits)
                </label>
                <input
                  id="tenant-reset-id"
                  value={resetIdProof}
                  onChange={(event) => {
                    setResetIdProof(event.target.value.replace(/\D/g, '').slice(0, 9))
                    setResetError('')
                  }}
                  inputMode="numeric"
                  placeholder="e.g. 12345678 or 5678"
                  className={`${inputClass(Boolean(resetError))} mt-xs font-mono tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="tenant-reset-secret" className="text-caption text-text-muted">
                  New PIN / Password
                </label>
                <div className="relative">
                  <input
                    id="tenant-reset-secret"
                    type={showResetSecret ? 'text' : 'password'}
                    value={resetSecret}
                    onChange={(event) => {
                      setResetSecret(event.target.value)
                      setResetError('')
                    }}
                    autoComplete="new-password"
                    maxLength={128}
                    placeholder="At least 4 characters"
                    className={`${inputClass(Boolean(resetError))} mt-xs pr-2xl`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetSecret((current) => !current)}
                    aria-label={showResetSecret ? 'Hide PIN / password' : 'Show PIN / password'}
                    className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted before:absolute before:-inset-2 before:content-[''] hover:bg-surface-subtle hover:text-text"
                  >
                    {showResetSecret ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="tenant-reset-secret-confirm"
                  className="text-caption text-text-muted"
                >
                  Confirm New PIN / Password
                </label>
                <div className="relative">
                  <input
                    id="tenant-reset-secret-confirm"
                    type={showResetConfirmSecret ? 'text' : 'password'}
                    value={resetConfirmSecret}
                    onChange={(event) => {
                      setResetConfirmSecret(event.target.value)
                      setResetError('')
                    }}
                    autoComplete="new-password"
                    maxLength={128}
                    placeholder="Repeat it exactly"
                    className={`${inputClass(
                      Boolean(resetError) &&
                        Boolean(resetConfirmSecret) &&
                        resetSecret !== resetConfirmSecret,
                    )} mt-xs pr-2xl`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetConfirmSecret((current) => !current)}
                    aria-label={
                      showResetConfirmSecret
                        ? 'Hide confirm PIN / password'
                        : 'Show confirm PIN / password'
                    }
                    className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted before:absolute before:-inset-2 before:content-[''] hover:bg-surface-subtle hover:text-text"
                  >
                    {showResetConfirmSecret ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {resetConfirmSecret && resetSecret !== resetConfirmSecret ? (
                  <p className="mt-xs text-caption text-danger">PIN / passwords do not match</p>
                ) : null}
              </div>

              <p className="rounded-sm border border-accent/40 bg-accent-soft px-sm py-xs text-caption font-normal text-accent-text">
                Didn't provide a National ID at move-in? Ask your caretaker or landlord to
                reset your portal access.
              </p>

              {resetError ? (
                <p
                  role="alert"
                  className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption font-normal text-danger"
                >
                  {resetError}
                </p>
              ) : null}

              <Button
                type="submit"
                disabled={resetBusy || resetSecret !== resetConfirmSecret}
                className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
              >
                {resetBusy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="size-4" aria-hidden="true" />
                )}
                {resetBusy ? 'Please wait…' : 'Reset My Access'}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setResetOpen(false)
                  setResetError('')
                  setResetSecret('')
                  setShowResetSecret(false)
                  setResetConfirmSecret('')
                  setShowResetConfirmSecret(false)
                }}
                className="focus-ring inline-flex w-full items-center justify-center gap-xs rounded-sm text-caption text-text-muted hover:text-text"
              >
                <ArrowLeft className="size-3" aria-hidden="true" />
                Back to sign in
              </button>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="tenant-account-phone" className="text-caption text-text-muted">
                  Phone Number
                </label>
                <input
                  id="tenant-account-phone"
                  value={phone}
                  onChange={(event) => {
                    setPhone(sanitizePhoneInput(event.target.value))
                    setError('')
                  }}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0712 345 678"
                  autoFocus
                  className={`${inputClass(Boolean(error))} mt-xs`}
                />
                <p className="mt-xs text-caption font-normal text-text-muted">
                  Accepted formats: 07…, 01…, or +254…
                </p>
              </div>

              <div>
                <label htmlFor="tenant-account-secret" className="text-caption text-text-muted">
                  {tab === 'signup' ? 'Create PIN / Password' : 'PIN / Password'}
                </label>
                <div className="relative">
                  <input
                    id="tenant-account-secret"
                    type={showSecret ? 'text' : 'password'}
                    value={secret}
                    onChange={(event) => {
                      setSecret(event.target.value)
                      setError('')
                    }}
                    autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                    maxLength={128}
                    placeholder="At least 4 characters"
                    className={`${inputClass(Boolean(error))} mt-xs pr-2xl`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((current) => !current)}
                    aria-label={showSecret ? 'Hide PIN / password' : 'Show PIN / password'}
                    className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted before:absolute before:-inset-2 before:content-[''] hover:bg-surface-subtle hover:text-text"
                  >
                    {showSecret ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {tab === 'signin' ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setResetOpen(true)
                      setResetPhone(phone || initialPhone)
                      setResetError('')
                    }}
                    className="focus-ring rounded-sm text-caption font-semibold text-accent hover:text-accent-hover"
                  >
                    Forgot PIN / Password?
                  </button>
                </div>
              ) : null}

              {tab === 'signup' ? (
                <div>
                  <label htmlFor="tenant-account-confirm" className="text-caption text-text-muted">
                    Confirm PIN / Password
                  </label>
                  <div className="relative">
                    <input
                      id="tenant-account-confirm"
                      type={showConfirmSecret ? 'text' : 'password'}
                      value={confirmSecret}
                      onChange={(event) => {
                        setConfirmSecret(event.target.value)
                        setError('')
                      }}
                      autoComplete="new-password"
                      maxLength={128}
                      placeholder="Repeat it exactly"
                      className={`${inputClass(
                        Boolean(error) && Boolean(confirmSecret) && secret !== confirmSecret,
                      )} mt-xs pr-2xl`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmSecret((current) => !current)}
                      aria-label={
                        showConfirmSecret
                          ? 'Hide confirm PIN / password'
                          : 'Show confirm PIN / password'
                      }
                      className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted before:absolute before:-inset-2 before:content-[''] hover:bg-surface-subtle hover:text-text"
                    >
                      {showConfirmSecret ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {confirmSecret && secret !== confirmSecret ? (
                    <p className="mt-xs text-caption text-danger">
                      PIN / passwords do not match
                    </p>
                  ) : null}
                </div>
              ) : null}

              {error ? (
                <p
                  role="alert"
                  className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption font-normal text-danger"
                >
                  {error}
                </p>
              ) : null}

              <Button
                type="submit"
                disabled={busy || (tab === 'signup' && secret !== confirmSecret)}
                className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : tab === 'signup' ? (
                  <UserPlus className="size-4" aria-hidden="true" />
                ) : (
                  <KeyRound className="size-4" aria-hidden="true" />
                )}
                {busy ? 'Please wait…' : tab === 'signup' ? 'Create My Account' : 'Sign In'}
              </Button>

              <p className="text-caption font-normal text-text-muted">
                {tab === 'signup'
                  ? 'Use the phone number your landlord has on your tenancy (primary or secondary).'
                  : 'Forgot your PIN? Use "Forgot PIN / Password?" above, or ask your landlord or caretaker to reset your tenant account.'}
              </p>
            </>
          )}
        </form>
      )}
    </section>
  )
}

type BlindPayStage =
  | 'idle'
  | 'sending'
  | 'prompt'
  | 'processing'
  | 'pending'
  | 'success'
  | 'error'

interface BlindPayReceipt {
  reference: string
  amount: number
  unitCode: string
  buildingName: string
}

interface BlindPayPending {
  unitId: string
  unitCode: string
  buildingName: string
  amount: number
  phone: string
}

function BlindPayCard() {
  const { workspaces, recordPayment } = useKodi()
  const buildings = useMemo(
    () => workspaces.flatMap((workspace) => workspace.properties),
    [workspaces],
  )
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? '')
  const [unitCode, setUnitCode] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [payerPhone, setPayerPhone] = useState('')
  const [stage, setStage] = useState<BlindPayStage>('idle')
  const [message, setMessage] = useState('')
  const [pin, setPin] = useState('')
  const [receipt, setReceipt] = useState<BlindPayReceipt | null>(null)
  const [pending, setPending] = useState<BlindPayPending | null>(null)
  const submittingRef = useRef(false)
  const activeBuildingId = buildings.some((candidate) => candidate.id === buildingId)
    ? buildingId
    : buildings[0]?.id ?? ''
  const building =
    buildings.find((candidate) => candidate.id === activeBuildingId) ?? null
  const amount = Number(amountInput)
  const busy = stage === 'sending' || stage === 'processing'

  function resolveUnit(): Unit | null {
    if (!building) {
      return null
    }

    const code = sanitizeText(unitCode, 12).toUpperCase()
    return (
      building.units.find((unit) => unit.unitNumber.trim().toUpperCase() === code) ?? null
    )
  }

  async function startPush() {
    setReceipt(null)
    setMessage('')
    const phone = normalizeKenyanPhone(payerPhone)

    if (!building) {
      setStage('error')
      setMessage('Select the building you are paying for.')
      return
    }

    if (!unitCode.trim()) {
      setStage('error')
      setMessage('Enter the unit code, e.g. A2.')
      return
    }

    const unit = resolveUnit()

    if (!unit) {
      setStage('error')
      setMessage(
        `No unit "${unitCode.trim()}" was found in ${building.name}. Confirm the unit code with the tenant.`,
      )
      return
    }

    if (!phone) {
      setStage('error')
      setMessage('Enter a valid Kenyan M-Pesa number: 07…, 01…, or +254…')
      return
    }

    if (!isValidPositiveAmount(amount) || amount < 1) {
      setStage('error')
      setMessage('Enter an amount of at least KES 1.')
      return
    }

    const limit = checkRateLimit(`mpesa-stk:${phone}`, 3, 60_000)

    if (!limit.allowed) {
      setStage('error')
      setMessage(rateLimitMessage(limit))
      return
    }

    setStage('sending')
    setMessage(`Requesting STK push to ${formatPhone(phone)}…`)

    const request: BlindPayPending = {
      unitId: unit.id,
      unitCode: unit.unitNumber,
      buildingName: building.name,
      amount,
      phone,
    }
    setPending(request)

    if (!supabase) {
      await sleep(900)
      setPin('')
      setStage('prompt')
      setMessage(
        `Sandbox STK prompt sent to ${formatPhone(phone)}. Enter your PIN to authorize ${formatKes(
          request.amount,
        )} for Unit ${request.unitCode}.`,
      )
      return
    }

    try {
      const { data, error } = await supabase.functions.invoke('mpesa-stk-push', {
        body: {
          unitId: request.unitId,
          unitCode: request.unitCode,
          amount: request.amount,
          phone: request.phone,
          payerName: null,
        },
      })

      if (error) {
        throw error
      }

      const payload = (data ?? {}) as { CheckoutRequestID?: unknown }

      if (typeof payload.CheckoutRequestID !== 'string' || !payload.CheckoutRequestID) {
        throw new Error('No CheckoutRequestID returned.')
      }

      setStage('pending')
      setMessage(
        'STK push sent. Enter your M-Pesa PIN on your phone; the unit is credited automatically when Safaricom confirms.',
      )
    } catch (pushError) {
      await sleep(900)
      setPin('')
      setStage('prompt')
      setMessage(
        `Live STK push is unavailable (${
          pushError instanceof Error ? pushError.message : 'unknown error'
        }). Running a sandbox prompt instead: enter your PIN to authorize ${formatKes(
          request.amount,
        )} for Unit ${request.unitCode}.`,
      )
    }
  }

  async function confirmSandboxPin() {
    if (submittingRef.current) {
      return
    }

    if (!pending) {
      setStage('error')
      setMessage('Send the STK prompt again.')
      return
    }

    if (!/^\d{4}$/.test(pin)) {
      setMessage('Enter your 4-digit M-Pesa PIN.')
      return
    }

    submittingRef.current = true
    setStage('processing')
    setMessage('Confirming with Safaricom Daraja…')
    await sleep(1200)

    try {
      const reference = generateMpesaReceipt()
      const payment = recordPayment({
        unitId: pending.unitId,
        amount: pending.amount,
        reference,
        method: 'M-Pesa',
        recordedBy: `M-Pesa STK · ${formatPhone(pending.phone)}`,
      })

      await payment.saved

      setReceipt({
        reference,
        amount: pending.amount,
        unitCode: pending.unitCode,
        buildingName: pending.buildingName,
      })
      setStage('success')
      setMessage('Payment received.')
      setPin('')
      setPending(null)
      setAmountInput('')
    } catch (payError) {
      setStage('error')
      setMessage(
        payError instanceof Error ? payError.message : 'The payment could not be posted.',
      )
    } finally {
      submittingRef.current = false
    }
  }

  return (
    <div className="mt-md space-y-md">
      <p className="rounded-sm border border-accent/40 bg-accent-soft px-sm py-xs text-caption font-normal text-accent-text">
        Paying for a parent, spouse, or employee? This sends an M-Pesa STK push to the unit
        account without showing their balance, bill, receipts, or repair history.
      </p>

      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="blind-pay-building" className="text-caption text-text-muted">
            Building
          </label>
          <select
            id="blind-pay-building"
            value={activeBuildingId}
            onChange={(event) => {
              setBuildingId(event.target.value)
              setStage('idle')
              setMessage('')
            }}
            className={`${inputClass()} mt-xs`}
          >
            {buildings.length === 0 ? <option value="">No buildings available</option> : null}
            {buildings.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="blind-pay-unit" className="text-caption text-text-muted">
            Unit Code
          </label>
          <input
            id="blind-pay-unit"
            value={unitCode}
            onChange={(event) => {
              setUnitCode(sanitizeText(event.target.value.toUpperCase(), 12))
              setStage('idle')
              setMessage('')
            }}
            placeholder="e.g. A2"
            className={`${inputClass()} mt-xs font-mono uppercase`}
          />
        </div>

        <div>
          <label htmlFor="blind-pay-amount" className="text-caption text-text-muted">
            Amount (KES)
          </label>
          <input
            id="blind-pay-amount"
            value={amountInput}
            onChange={(event) => {
              setAmountInput(sanitizeAmountInput(event.target.value))
              setStage('idle')
              setMessage('')
            }}
            inputMode="decimal"
            placeholder="e.g. 5000"
            className={`${inputClass()} mt-xs font-mono text-amount tabular-nums`}
          />
        </div>

        <div>
          <label htmlFor="blind-pay-phone" className="text-caption text-text-muted">
            Your M-Pesa Number
          </label>
          <input
            id="blind-pay-phone"
            value={payerPhone}
            onChange={(event) => {
              setPayerPhone(sanitizePhoneInput(event.target.value))
              setStage('idle')
              setMessage('')
            }}
            inputMode="tel"
            autoComplete="tel"
            placeholder="0712 345 678"
            className={`${inputClass()} mt-xs`}
          />
        </div>
      </div>

      {stage !== 'prompt' && stage !== 'success' ? (
        <Button
          onClick={() => {
            void startPush()
          }}
          disabled={busy}
          className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Smartphone className="size-4" aria-hidden="true" />
          )}
          {busy
            ? 'Sending STK Push…'
            : `Send STK Push${
                Number.isFinite(amount) && amount > 0 ? ` · ${formatKes(amount)}` : ''
              }`}
        </Button>
      ) : null}

      {stage === 'prompt' ? (
        <div className="rounded-md border border-accent/40 bg-accent-soft p-md">
          <p className="text-caption uppercase tracking-wide text-accent-text">
            M-PESA · simulated prompt
          </p>
          <p className="mt-xs text-label text-accent-text">
            Pay {formatKes(pending?.amount ?? amount)} for Unit{' '}
            {(pending?.unitCode ?? unitCode.trim().toUpperCase()) || 'your unit'}?
          </p>
          <input
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
            type="password"
            inputMode="numeric"
            maxLength={4}
            placeholder="••••"
            aria-label="Simulated M-Pesa PIN"
            className="focus-ring mt-sm w-full rounded-sm border border-accent/40 bg-surface px-sm py-sm text-center font-mono text-kpi tracking-[0.5em] text-text"
          />
          <div className="mt-sm flex flex-col gap-xs sm:flex-row">
            <Button
              onClick={() => {
                void confirmSandboxPin()
              }}
              className="flex-1"
            >
              Confirm Payment
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setStage('idle')
                setMessage('STK prompt cancelled.')
                setPin('')
                setPending(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {stage === 'pending' ? (
        <div className="rounded-md border border-warning/40 bg-warning/10 p-md">
          <p className="flex items-center gap-sm text-label text-warning">
            <Loader2 className="size-4 animate-pulse" aria-hidden="true" />
            Waiting for M-Pesa confirmation…
          </p>
        </div>
      ) : null}

      {stage === 'success' && receipt ? (
        <div className="rounded-md border border-success/30 bg-success/10 p-md">
          <p className="flex items-center gap-sm text-label text-success">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Payment received · {formatKes(receipt.amount)}
          </p>
          <p className="mt-xs text-caption font-normal text-text-muted">
            {receipt.buildingName} · Unit {receipt.unitCode} · M-Pesa ref{' '}
            <span className="font-mono text-text">{receipt.reference}</span>.
          </p>
          <p className="mt-xs text-caption font-normal text-text-muted">
            The unit account is credited automatically. No tenant details were shown to the
            payer.
          </p>
        </div>
      ) : null}

      {message && stage !== 'success' ? (
        <p
          role="status"
          className={`rounded-sm border px-sm py-xs text-caption font-normal ${
            stage === 'error'
              ? 'border-danger/30 bg-danger/10 text-danger'
              : 'border-border bg-background text-text-muted'
          }`}
        >
          {message}
        </p>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Summary + status banner                                             */
/* ------------------------------------------------------------------ */

function UnitSummaryCard({
  match,
  billing,
}: {
  match: TenantUnitMatch
  billing: UnitBilling
}) {
  const { unit, property, workspace } = match
  const openingCredit = Math.max(0, -(unit.openingBalance ?? 0))
  const creditBalance = Math.max(0, billing.totalPaid + openingCredit - billing.totalBilled)
  const physicalAddress =
    formatBuildingPhysicalAddress(property) || property.location || workspace.location || 'Kenya'
  const settlement = settlementDetails(property, unit)

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <div className="border-b border-border p-lg">
        <div className="flex flex-wrap items-start justify-between gap-sm">
          <div className="min-w-0">
            <p className="text-caption uppercase tracking-wide text-accent">Your tenancy</p>
            <h1 className="mt-xs text-title text-primary">{property.name}</h1>
            <p className="mt-xs flex items-start gap-xs text-label text-text-muted">
              <MapPin className="mt-xs size-3.5 shrink-0" aria-hidden="true" />
              {physicalAddress}
            </p>
          </div>
          <StatusBadge tone="accent">Unit {unit.unitNumber}</StatusBadge>
        </div>

        <dl className="mt-md grid gap-sm sm:grid-cols-2">
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="text-caption uppercase tracking-wide text-text-muted">Unit & floor</dt>
            <dd className="mt-xs text-label text-text">
              {unit.unitNumber} · {unit.type} · {floorLabel(unit.floor)}
            </dd>
          </div>
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="text-caption uppercase tracking-wide text-text-muted">Tenant</dt>
            <dd className="mt-xs flex items-center gap-xs text-label text-text">
              <UserRound className="size-3.5 text-text-muted" aria-hidden="true" />
              {unit.tenantName ?? 'Tenant'}
            </dd>
          </div>
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="text-caption uppercase tracking-wide text-text-muted">
              Billing period
            </dt>
            <dd className="mt-xs flex items-center gap-xs text-label text-text">
              <CalendarDays className="size-3.5 text-text-muted" aria-hidden="true" />
              {billingPeriodLabel(property)}
            </dd>
          </div>
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="text-caption uppercase tracking-wide text-text-muted">
              Phone on file
            </dt>
            <dd className="mt-xs flex items-center gap-xs text-label text-text">
              <Phone className="size-3.5 text-text-muted" aria-hidden="true" />
              {formatPhone(unit.tenantPhone)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="p-lg">
        {unit.status !== 'occupied' ? (
          <p className="mb-md rounded-sm border border-warning/30 bg-warning/10 px-sm py-xs text-caption font-normal text-warning">
            This unit is currently marked vacant. If you have just moved in, ask your caretaker
            to update the tenancy details.
          </p>
        ) : null}
        {billing.balanceDue > 0 ? (
          <div className="rounded-md border border-danger/30 bg-danger/5 p-md">
            <div className="flex flex-wrap items-start justify-between gap-sm">
              <div>
                <p className="flex items-center gap-sm text-label text-danger">
                  <AlertCircle className="size-4" aria-hidden="true" />
                  Balance Due
                </p>
                <p className="mt-xs font-mono text-kpi tabular-nums text-danger">
                  {formatKes(billing.balanceDue)}
                </p>
              </div>
              <StatusBadge tone="danger">{billing.status}</StatusBadge>
            </div>
            <p className="mt-sm text-caption font-normal text-text-muted">
              Settle using the building collection details below, or pay instantly with M-Pesa.
            </p>
            <dl className="mt-sm grid gap-xs sm:grid-cols-2">
              {settlement.map((detail) => (
                <div
                  key={detail.label}
                  className="flex items-center justify-between gap-sm rounded-sm border border-border bg-surface px-sm py-xs"
                >
                  <dt className="text-caption text-text-muted">{detail.label}</dt>
                  <dd className="font-mono text-caption tabular-nums text-text">
                    {detail.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : creditBalance > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-accent/40 bg-accent-soft p-md">
            <p className="flex items-center gap-sm text-label text-accent-text">
              <BadgeCheck className="size-5" aria-hidden="true" />
              Credit Balance: <span className="font-mono tabular-nums">{formatKes(creditBalance)}</span>
            </p>
            <StatusBadge tone="accent">Overpaid · carried forward</StatusBadge>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-success/30 bg-success/10 p-md">
            <p className="flex items-center gap-sm text-label text-success">
              <CheckCircle2 className="size-5" aria-hidden="true" />
              Cleared · Paid in Full (KES 0)
            </p>
            <StatusBadge tone="success">All settled</StatusBadge>
          </div>
        )}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Itemized statement                                                  */
/* ------------------------------------------------------------------ */

function StatementCard({ billing }: { billing: UnitBilling }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-sm border-b border-border p-lg">
        <div>
          <h2 className="text-section text-primary">Itemized statement</h2>
          <p className="mt-xs text-caption font-normal text-text-muted">
            Every charge this period, line by line.
          </p>
        </div>
        <StatusBadge tone={billing.balanceDue > 0 ? 'warning' : 'success'}>
          {billing.status}
        </StatusBadge>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-0 border-collapse text-left">
          <thead>
            <tr className="bg-surface-subtle text-caption uppercase tracking-wide text-text-muted">
              <th className="px-sm sm:px-lg py-sm font-semibold">Charge</th>
              <th className="px-sm sm:px-lg py-sm text-right font-semibold">Qty</th>
              <th className="px-sm sm:px-lg py-sm text-right font-semibold">Rate</th>
              <th className="px-sm sm:px-lg py-sm text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {billing.lineItems.length > 0 ? (
              billing.lineItems.map((item) => (
                <tr key={item.id} className="border-t border-border">
                  <td className="px-sm sm:px-lg py-sm text-label text-text">{item.description}</td>
                  <td className="px-sm sm:px-lg py-sm text-right font-mono text-caption tabular-nums text-text-muted">
                    {item.quantity === null
                      ? '—'
                      : `${formatNumber(item.quantity)}${
                          item.type === 'water'
                            ? ' m³'
                            : item.type === 'electricity'
                              ? ' kWh'
                              : ''
                        }`}
                  </td>
                  <td className="px-sm sm:px-lg py-sm text-right font-mono text-caption tabular-nums text-text-muted">
                    {item.rate === null ? '—' : formatKes(item.rate)}
                  </td>
                  <td className="px-sm sm:px-lg py-sm text-right font-mono text-amount tabular-nums text-text">
                    {formatKes(item.amount)}
                  </td>
                </tr>
              ))
            ) : (
              <tr className="border-t border-border">
                <td colSpan={4} className="px-sm sm:px-lg py-md text-center text-caption text-text-muted">
                  No billable items for this unit.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-border bg-background">
              <td colSpan={3} className="px-sm sm:px-lg py-sm text-label text-text-muted">
                Total billed
              </td>
              <td className="px-sm sm:px-lg py-sm text-right font-mono text-amount tabular-nums text-text">
                {formatKes(billing.totalBilled)}
              </td>
            </tr>
            <tr className="border-t border-border bg-background">
              <td colSpan={3} className="px-sm sm:px-lg py-sm text-label text-success">
                Less payments received
              </td>
              <td className="px-sm sm:px-lg py-sm text-right font-mono text-amount tabular-nums text-success">
                -{formatKes(billing.totalPaid)}
              </td>
            </tr>
            <tr className="border-t-2 border-primary bg-surface">
              <td colSpan={3} className="px-sm sm:px-lg py-md text-label text-primary">
                Balance due
              </td>
              <td
                className={`px-sm sm:px-lg py-md text-right font-mono text-kpi tabular-nums ${
                  billing.balanceDue > 0 ? 'text-danger' : 'text-success'
                }`}
              >
                {formatKes(billing.balanceDue)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Receipt history                                                     */
/* ------------------------------------------------------------------ */

function ReceiptHistory({
  unitId,
  onDownloadReceipt,
}: {
  unitId: string
  onDownloadReceipt: (paymentId: string) => void
}) {
  const { payments, openReceipt } = useKodi()
  const unitPayments = payments
    .filter((payment) => payment.unitId === unitId)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-sm border-b border-border p-lg">
        <div>
          <h2 className="text-section text-primary">Receipt history</h2>
          <p className="mt-xs text-caption font-normal text-text-muted">
            Official digital receipts for every payment on this unit.
          </p>
        </div>
        <StatusBadge tone="neutral">
          {unitPayments.length} {unitPayments.length === 1 ? 'receipt' : 'receipts'}
        </StatusBadge>
      </header>

      {unitPayments.length === 0 ? (
        <p className="p-lg text-caption font-normal text-text-muted">
          No payments recorded yet. Receipts appear here the moment a payment lands.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {unitPayments.map((payment) => (
            <li
              key={payment.id}
              className="flex flex-wrap items-center justify-between gap-sm px-lg py-sm"
            >
              <div className="min-w-0">
                <p className="text-label text-text">
                  {formatKes(payment.amount)} · {payment.method}
                </p>
                <p className="truncate text-caption font-normal text-text-muted">
                  {formatDate(payment.date)} · Ref {payment.reference}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-xs">
                <button
                  type="button"
                  onClick={() => openReceipt(payment.id)}
                  className="focus-ring inline-flex shrink-0 items-center gap-xs rounded-full border border-accent/50 bg-accent-soft px-sm py-xs text-caption text-accent-text hover:border-accent hover:bg-accent-soft/70"
                >
                  <Receipt className="size-3.5" aria-hidden="true" />
                  View Receipt
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadReceipt(payment.id)}
                  className="focus-ring inline-flex shrink-0 items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Download PDF
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* M-Pesa STK Push                                                     */
/* ------------------------------------------------------------------ */

type PayerMode = 'self' | 'other'
type StkStage = 'idle' | 'sending' | 'prompt' | 'processing' | 'pending' | 'success' | 'error'

interface StkReceipt {
  reference: string
  paymentId: string
  amount: number
  phone: string
}

function MpesaPayCard({
  match,
  billing,
  onDownloadReceipt,
}: {
  match: TenantUnitMatch
  billing: UnitBilling
  onDownloadReceipt: (paymentId: string) => void
}) {
  const { recordPayment, openReceipt } = useKodi()
  const { unit, property } = match
  const defaultAmount = Math.max(0, Math.round(billing.balanceDue))
  const [amountInput, setAmountInput] = useState(defaultAmount > 0 ? String(defaultAmount) : '')
  const [payerMode, setPayerMode] = useState<PayerMode>('self')
  const [selfPhone, setSelfPhone] = useState(unit.tenantPhone ?? '')
  const [otherPhone, setOtherPhone] = useState('')
  const [sandboxMode, setSandboxMode] = useState(!supabase)
  const [stage, setStage] = useState<StkStage>('idle')
  const [message, setMessage] = useState('')
  const [pin, setPin] = useState('')
  const [receipt, setReceipt] = useState<StkReceipt | null>(null)
  const [checkoutId, setCheckoutId] = useState<string | null>(null)
  const submittingRef = useRef(false)

  const amount = amountInput.trim() === '' ? defaultAmount : Number(amountInput)
  const minimum = sandboxMode ? 1 : 100
  const payerPhone = payerMode === 'self' ? selfPhone : otherPhone
  const busy = stage === 'sending' || stage === 'processing'

  async function runSandboxPrompt(nextAmount: number, phone: string, notice?: string) {
    setStage('sending')
    setMessage(notice ?? `Sending STK push to ${formatPhone(phone)}…`)
    setReceipt(null)
    setCheckoutId(null)
    await sleep(1100)
    setPin('')
    setStage('prompt')
    setMessage(
      `${notice ? `${notice} ` : ''}An M-Pesa prompt is waiting on ${formatPhone(
        phone,
      )}. Enter your PIN to authorize ${formatKes(nextAmount)}.`,
    )
  }

  async function startLivePush(nextAmount: number, phone: string) {
    setStage('sending')
    setMessage(`Requesting STK push to ${formatPhone(phone)}…`)
    setReceipt(null)
    setCheckoutId(null)

    if (!supabase) {
      await runSandboxPrompt(
        nextAmount,
        phone,
        'Cloud functions are not configured in this build, so a sandbox STK push is running instead.',
      )
      return
    }

    try {
      const { data, error } = await supabase.functions.invoke('mpesa-stk-push', {
        body: {
          unitId: unit.id,
          unitCode: unit.unitNumber,
          amount: nextAmount,
          phone,
          payerName: payerMode === 'self' ? unit.tenantName : null,
        },
      })

      if (error) {
        throw error
      }

      const payload = (data ?? {}) as { CheckoutRequestID?: unknown }
      const checkout =
        typeof payload.CheckoutRequestID === 'string' ? payload.CheckoutRequestID : ''

      if (!checkout) {
        throw new Error('No CheckoutRequestID returned.')
      }

      setCheckoutId(checkout)
      setStage('pending')
      setMessage(
        'STK push sent. Enter your M-Pesa PIN on your phone; this unit is credited automatically when Safaricom confirms.',
      )
    } catch {
      await runSandboxPrompt(
        nextAmount,
        phone,
        'Daraja / IntaSend keys are not configured yet, so a realistic sandbox STK push is running instead.',
      )
    }
  }

  function handleSend() {
    const phone = normalizeKenyanPhone(payerPhone)

    if (!phone || !isValidKenyanPhone(phone)) {
      setStage('error')
      setMessage('Enter a valid Kenyan M-Pesa number: 07…, 01…, or +254…')
      return
    }

    if (!isValidPositiveAmount(amount) || amount < minimum) {
      setStage('error')
      setMessage(
        `Minimum payment is ${formatKes(minimum)}${
          sandboxMode ? ' in sandbox mode' : ' for live M-Pesa'
        }.`,
      )
      return
    }

    const limit = checkRateLimit(`mpesa-stk:${phone}`, 3, 60_000)

    if (!limit.allowed) {
      setStage('error')
      setMessage(rateLimitMessage(limit))
      return
    }

    if (sandboxMode) {
      void runSandboxPrompt(amount, phone)
    } else {
      void startLivePush(amount, phone)
    }
  }

  async function confirmSandboxPin() {
    if (submittingRef.current) {
      return
    }

    if (!/^\d{4}$/.test(pin)) {
      setMessage('Enter your 4-digit M-Pesa PIN.')
      return
    }

    const phone = normalizeKenyanPhone(payerPhone)

    if (!phone) {
      setStage('error')
      setMessage('Enter a valid Kenyan M-Pesa number.')
      return
    }

    submittingRef.current = true
    setStage('processing')
    setMessage('Confirming with Safaricom Daraja…')
    await sleep(1400)

    try {
      const reference = generateMpesaReceipt()
      const payment = recordPayment({
        unitId: unit.id,
        amount,
        reference,
        method: 'M-Pesa',
        recordedBy:
          payerMode === 'self'
            ? `M-Pesa STK · ${unit.tenantName ?? 'Tenant'}`
            : `M-Pesa STK · ${formatPhone(phone)}`,
      })

      await payment.saved

      setReceipt({ reference, paymentId: payment.id, amount, phone })
      setStage('success')
      setMessage('Payment received. Your statement is updated.')
      setPin('')
      setAmountInput('')
    } catch (error) {
      setStage('error')
      setMessage(error instanceof Error ? error.message : 'The payment could not be posted.')
    } finally {
      submittingRef.current = false
    }
  }

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <header className="flex items-center justify-between gap-sm border-b border-border p-lg">
        <div>
          <h2 className="text-section text-primary">Pay Now via M-Pesa</h2>
          <p className="mt-xs text-caption font-normal text-text-muted">
            Credited to Unit {unit.unitNumber} · {property.name}
          </p>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-success/10 text-success">
          <Smartphone className="size-4" aria-hidden="true" />
        </span>
      </header>

      <div className="space-y-md p-lg">
        <div>
          <label htmlFor="stk-amount" className="text-caption text-text-muted">
            Amount to Pay (KES)
          </label>
          <input
            id="stk-amount"
            value={amountInput}
            onChange={(event) => {
              setAmountInput(sanitizeAmountInput(event.target.value))
              setStage('idle')
              setMessage('')
            }}
            inputMode="decimal"
            placeholder={String(defaultAmount)}
            className={`${inputClass()} mt-xs font-mono text-amount tabular-nums`}
          />
          <p className="mt-xs text-caption font-normal text-text-muted">
            Min {formatKes(minimum)} · {sandboxMode ? 'sandbox allows KES 1' : 'live tenant mode'}
            {defaultAmount > 0 ? ` · balance ${formatKes(defaultAmount)}` : ''}
          </p>
        </div>

        <fieldset>
          <legend className="text-caption text-text-muted">Who is paying?</legend>
          <div
            className="mt-xs grid grid-cols-2 gap-xs"
            role="group"
            aria-label="Who is paying"
          >
            {(
              [
                { value: 'self', label: 'I am paying (My Number)' },
                { value: 'other', label: 'Someone else is paying' },
              ] as const
            ).map((option) => {
              const isActive = payerMode === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setPayerMode(option.value)
                    setStage('idle')
                    setMessage('')
                  }}
                  className={`focus-ring rounded-md border px-sm py-xs text-caption ${
                    isActive
                      ? 'border-primary bg-primary text-primary-contrast'
                      : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="stk-phone" className="text-caption text-text-muted">
            {payerMode === 'self' ? 'Your M-Pesa number' : "Payer's M-Pesa number"}
          </label>
          <input
            id="stk-phone"
            value={payerPhone}
            onChange={(event) => {
              const next = sanitizePhoneInput(event.target.value)

              if (payerMode === 'self') {
                setSelfPhone(next)
              } else {
                setOtherPhone(next)
              }

              setStage('idle')
              setMessage('')
            }}
            inputMode="tel"
            autoComplete="tel"
            placeholder="0712 345 678"
            className={`${inputClass()} mt-xs`}
          />
          {payerMode === 'other' ? (
            <p className="mt-xs text-caption font-normal text-text-muted">
              A parent, spouse, or employer can pay from any M-Pesa number. The payment still
              credits Unit {unit.unitNumber}.
            </p>
          ) : null}
        </div>

        <label className="flex items-start justify-between gap-sm rounded-md border border-border bg-background p-sm">
          <span className="min-w-0">
            <span className="block text-label text-text">Sandbox / Demo mode</span>
            <span className="block text-caption font-normal text-text-muted">
              Simulates the STK prompt and posts a demo payment. Allows KES 1.
            </span>
          </span>
          <input
            type="checkbox"
            checked={sandboxMode}
            onChange={(event) => {
              setSandboxMode(event.target.checked)
              setStage('idle')
              setMessage('')
            }}
            className="mt-xs size-4 shrink-0 accent-accent"
            aria-label="Toggle sandbox demo mode"
          />
        </label>

        {stage !== 'prompt' && stage !== 'success' ? (
          <Button
            onClick={handleSend}
            disabled={busy}
            className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Smartphone className="size-4" aria-hidden="true" />
            )}
            {busy ? 'Sending STK Push…' : `Send STK Push · ${formatKes(Number.isFinite(amount) ? amount : 0)}`}
          </Button>
        ) : null}

        <AnimatePresence initial={false} mode="wait">
          {stage === 'prompt' ? (
            <motion.div
              key="stk-prompt"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="rounded-md border border-accent/40 bg-accent-soft p-md"
            >
              <p className="text-caption uppercase tracking-wide text-accent-text">
                M-PESA · simulated prompt
              </p>
              <p className="mt-xs text-label text-accent-text">
                Pay {formatKes(amount)} to {property.name}?
              </p>
              <p className="mt-xs text-caption font-normal text-accent-text">
                Enter your M-Pesa PIN to confirm.
              </p>
              <input
                value={pin}
                onChange={(event) =>
                  setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                }
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="••••"
                aria-label="Simulated M-Pesa PIN"
                className="focus-ring mt-sm w-full rounded-sm border border-accent/40 bg-surface px-sm py-sm text-center font-mono text-kpi tracking-[0.5em] text-text"
              />
              <div className="mt-sm flex flex-col gap-xs sm:flex-row">
                <Button onClick={() => void confirmSandboxPin()} className="flex-1">
                  Confirm Payment
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStage('idle')
                    setMessage('STK prompt cancelled.')
                    setPin('')
                  }}
                >
                  Cancel
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {stage === 'pending' ? (
          <div className="rounded-md border border-warning/40 bg-warning/10 p-md">
            <p className="flex items-center gap-sm text-label text-warning">
              <Loader2 className="size-4 animate-pulse" aria-hidden="true" />
              Waiting for M-Pesa confirmation…
            </p>
            {checkoutId ? (
              <p className="mt-xs break-all font-mono text-caption text-text-muted">
                CheckoutRequestID: {checkoutId}
              </p>
            ) : null}
          </div>
        ) : null}

        {stage === 'success' && receipt ? (
          <div className="rounded-md border border-success/30 bg-success/10 p-md">
            <p className="flex items-center gap-sm text-label text-success">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Payment received · {formatKes(receipt.amount)}
            </p>
            <p className="mt-xs text-caption font-normal text-text-muted">
              M-Pesa ref <span className="font-mono text-text">{receipt.reference}</span> from{' '}
              {formatPhone(receipt.phone)}.
            </p>
            <div className="mt-sm flex flex-wrap gap-sm">
              <Button variant="secondary" onClick={() => openReceipt(receipt.paymentId)}>
                <Receipt className="size-4" aria-hidden="true" />
                View Receipt
              </Button>
              <Button
                variant="secondary"
                onClick={() => onDownloadReceipt(receipt.paymentId)}
              >
                <Download className="size-4" aria-hidden="true" />
                Download PDF
              </Button>
            </div>
          </div>
        ) : null}

        {message && stage !== 'success' ? (
          <p
            role="status"
            className={`rounded-sm border px-sm py-xs text-caption font-normal ${
              stage === 'error'
                ? 'border-danger/30 bg-danger/10 text-danger'
                : 'border-border bg-background text-text-muted'
            }`}
          >
            {message}
          </p>
        ) : null}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Maintenance request                                                 */
/* ------------------------------------------------------------------ */

function MaintenanceCard({
  match,
  onRefresh,
}: {
  match: TenantUnitMatch
  onRefresh: () => void
}) {
  const { submitMaintenanceTicket, maintenanceTickets } = useKodi()
  const [category, setCategory] = useState<MaintenanceCategory>('plumbing')
  const [description, setDescription] = useState('')
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null)
  const [photoName, setPhotoName] = useState('')
  const [error, setError] = useState('')
  const [submittedId, setSubmittedId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const unitId = match.unit.id

  const unitTickets = useMemo(
    () =>
      maintenanceTickets
        .filter((ticket) => ticket.unitId === unitId)
        .sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [maintenanceTickets, unitId],
  )

  function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    if (file.size > 1_500_000) {
      setError('Photo must be under 1.5 MB so it can sync to your landlord.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result)
        setPhotoName(file.name)
        setError('')
      }
    }
    reader.readAsDataURL(file)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (!description.trim()) {
      setError('Tell us what needs fixing.')
      return
    }

    try {
      const ticket = submitMaintenanceTicket({
        buildingId: match.property.id,
        unitId: match.unit.id,
        unitCode: match.unit.unitNumber,
        tenantName: match.unit.tenantName ?? 'Tenant',
        category,
        description: description.trim(),
        photoUrl: photoDataUrl ?? undefined,
      })

      setSubmittedId(ticket.id)
      setDescription('')
      setPhotoDataUrl(null)
      setPhotoName('')

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }

      // Pull the live history right away and once more after the cloud insert
      // settles, so the new ticket survives a page refresh.
      onRefresh()
      window.setTimeout(onRefresh, 1200)
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not submit the repair request.',
      )
    }
  }

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <header className="flex items-center justify-between gap-sm border-b border-border p-lg">
        <div>
          <h2 className="text-section text-primary">Report a Repair / Issue</h2>
          <p className="mt-xs text-caption font-normal text-text-muted">
            Goes straight to your landlord & caretaker queue.
          </p>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-warning/10 text-warning">
          <Wrench className="size-4" aria-hidden="true" />
        </span>
      </header>

      <form onSubmit={handleSubmit} className="space-y-md p-lg">
        <fieldset>
          <legend className="text-caption text-text-muted">Category</legend>
          <div className="mt-xs grid grid-cols-2 gap-xs">
            {maintenanceCategories.map((option) => {
              const Icon = categoryIcon(option)
              const isActive = category === option
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setCategory(option)}
                  className={`focus-ring inline-flex items-center gap-xs rounded-md border px-sm py-xs text-left text-caption ${
                    isActive
                      ? 'border-primary bg-primary text-primary-contrast'
                      : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {MAINTENANCE_CATEGORY_LABELS[option]}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="repair-description" className="text-caption text-text-muted">
            What is the issue?
          </label>
          <textarea
            id="repair-description"
            value={description}
            onChange={(event) => {
              setDescription(sanitizeText(event.target.value, 1000))
              setError('')
              setSubmittedId(null)
            }}
            rows={3}
            maxLength={1000}
            placeholder="e.g. The kitchen tap is leaking and the floor stays wet."
            className={`${inputClass()} mt-xs resize-y`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <input
            ref={fileInputRef}
            id="repair-photo"
            type="file"
            accept="image/*"
            onChange={handlePhoto}
            className="sr-only"
          />
          <label
            htmlFor="repair-photo"
            className="focus-ring inline-flex cursor-pointer items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
          >
            <Camera className="size-3.5" aria-hidden="true" />
            {photoName || 'Attach photo (optional)'}
          </label>
          {photoDataUrl ? (
            <button
              type="button"
              onClick={() => {
                setPhotoDataUrl(null)
                setPhotoName('')

                if (fileInputRef.current) {
                  fileInputRef.current.value = ''
                }
              }}
              className="focus-ring inline-flex items-center gap-xs rounded-full border border-danger/40 bg-danger/5 px-sm py-xs text-caption text-danger hover:border-danger"
            >
              <X className="size-3" aria-hidden="true" />
              Remove
            </button>
          ) : null}
        </div>

        {photoDataUrl ? (
          <img
            src={photoDataUrl}
            alt="Repair photo preview"
            className="max-h-40 w-full rounded-md border border-border object-cover"
          />
        ) : null}

        {error ? <p className="text-caption font-normal text-danger">{error}</p> : null}
        {submittedId ? (
          <p className="rounded-sm border border-success/30 bg-success/10 px-sm py-xs text-caption font-normal text-success">
            Repair request sent to your landlord and caretaker · Ticket{' '}
            {submittedId.slice(-6).toUpperCase()}.
          </p>
        ) : null}

        <Button type="submit" className="w-full">
          <Send className="size-4" aria-hidden="true" />
          Submit Repair Request
        </Button>
      </form>

      <div className="border-t border-border">
        <header className="flex flex-wrap items-start justify-between gap-sm p-lg">
          <div>
            <h3 className="text-label text-primary">My Repair Requests</h3>
            <p className="mt-xs text-caption font-normal text-text-muted">
              Live status for Unit {match.unit.unitNumber} · updates when your caretaker
              responds.
            </p>
          </div>
          <span className="inline-flex items-center gap-xs rounded-full border border-border bg-background px-sm py-xs text-caption text-text-muted">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            {unitTickets.length} {unitTickets.length === 1 ? 'request' : 'requests'}
          </span>
        </header>

        {unitTickets.length === 0 ? (
          <p className="px-lg pb-lg text-caption font-normal text-text-muted">
            No repair requests yet for this unit. Anything you submit above appears here with
            caretaker acknowledgments and notes.
          </p>
        ) : (
          <ul className="divide-y divide-border border-t border-border">
            {unitTickets.map((ticket) => (
              <TenantRepairTicket key={ticket.id} ticket={ticket} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function RepairStatusBadge({ status }: { status: MaintenanceStatus }) {
  if (status === 'resolved') {
    return (
      <span className="inline-flex items-center gap-xs rounded-full border border-success/40 bg-success/10 px-sm py-xs text-caption text-success">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Resolved
      </span>
    )
  }

  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-xs rounded-full border border-info/40 bg-info/10 px-sm py-xs text-caption text-info">
        <Eye className="size-3" aria-hidden="true" />
        Seen & Action Scheduled
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-xs rounded-full border border-warning/40 bg-warning/10 px-sm py-xs text-caption text-warning">
      <Clock className="size-3" aria-hidden="true" />
      Submitted · Awaiting Caretaker Review
    </span>
  )
}

function RepairStatusTracker({ status }: { status: MaintenanceStatus }) {
  const activeIndex = repairStatusRank[status]

  return (
    <ol
      className="mt-md grid grid-cols-3 gap-xs"
      aria-label={`Repair progress: ${repairSteps[activeIndex].label}`}
    >
      {repairSteps.map((step, index) => {
        const isDone = index < activeIndex || status === 'resolved'
        const isCurrent = index === activeIndex && status !== 'resolved'
        const circleClass = isDone
          ? 'border-success bg-success text-primary-contrast'
          : isCurrent
            ? step.status === 'open'
              ? 'border-warning bg-warning/15 text-warning'
              : 'border-info bg-info/10 text-info'
            : 'border-border bg-surface text-text-muted'

        return (
          <li
            key={step.status}
            className="relative flex flex-col items-center gap-xs text-center"
          >
            {index > 0 ? (
              <span
                aria-hidden="true"
                className={`absolute left-[-50%] right-[50%] top-3 h-px ${
                  index <= activeIndex ? 'bg-success' : 'bg-border'
                }`}
              />
            ) : null}
            <span
              className={`relative z-10 flex size-6 items-center justify-center rounded-full border text-caption ${circleClass}`}
            >
              {isDone ? (
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={`text-caption ${
                isCurrent || isDone ? 'text-text' : 'text-text-muted'
              }`}
            >
              {step.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function TenantRepairTicket({ ticket }: { ticket: MaintenanceTicket }) {
  return (
    <li className="p-lg">
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <div className="flex min-w-0 items-start gap-sm">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
            <CategoryGlyph category={ticket.category} className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-label text-text">
              {MAINTENANCE_CATEGORY_LABELS[ticket.category]}
            </p>
            <p className="text-caption font-normal text-text-muted">
              Submitted {formatDateTime(ticket.createdAt)} · Ticket{' '}
              {ticket.id.slice(-6).toUpperCase()}
            </p>
          </div>
        </div>
        <RepairStatusBadge status={ticket.status} />
      </div>

      <p className="mt-sm text-body text-text">{ticket.description}</p>

      {ticket.photoUrl ? (
        <img
          src={ticket.photoUrl}
          alt={`Photo attached to the ${MAINTENANCE_CATEGORY_LABELS[ticket.category]} request`}
          className="mt-sm max-h-36 rounded-sm border border-border object-cover"
        />
      ) : null}

      <RepairStatusTracker status={ticket.status} />

      {ticket.status === 'in_progress' ? (
        <div className="mt-sm rounded-md border border-info/30 bg-info/5 p-sm">
          <p className="flex items-center gap-xs text-caption text-info">
            <Eye className="size-3.5" aria-hidden="true" />
            Seen by{' '}
            {ticket.acknowledgedBy ? seenByLabel(ticket.acknowledgedBy) : 'Caretaker'}
            {ticket.acknowledgedAt ? ` · ${formatDateTime(ticket.acknowledgedAt)}` : ''}
          </p>
          {ticket.staffNote ? (
            <p className="mt-xs text-caption text-text">
              <span className="text-text-muted">Caretaker note: </span>
              {ticket.staffNote}
            </p>
          ) : null}
        </div>
      ) : null}

      {ticket.status === 'resolved' ? (
        <div className="mt-sm rounded-md border border-success/30 bg-success/10 p-sm">
          <p className="flex items-center gap-xs text-caption text-success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            Resolved{ticket.resolvedAt ? ` on ${formatDateTime(ticket.resolvedAt)}` : ''}
          </p>
          {ticket.staffNote ? (
            <p className="mt-xs text-caption text-text">
              <span className="text-text-muted">Caretaker note: </span>
              {ticket.staffNote}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* One-tap receipt export (hidden render target)                       */
/* ------------------------------------------------------------------ */

const conditionTones: Record<
  MoveInConditionStatus,
  'success' | 'warning' | 'danger'
> = {
  good: 'success',
  minor_wear: 'warning',
  needs_repair: 'danger',
}

function TenancyAgreementCard({ match }: { match: TenantUnitMatch }) {
  const { unit, property, workspace } = match
  const preview = useMemo(
    () => buildTenancyDraft(unit, property, workspace),
    [unit, property, workspace],
  )
  const [agreement, setAgreement] = useState<TenancyAgreement | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [fetchNote, setFetchNote] = useState(() =>
    supabase
      ? ''
      : 'Demo Mode preview built from your unit record. Your landlord has not sent a live agreement yet.',
  )
  const [signatureName, setSignatureName] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [signing, setSigning] = useState(false)
  const [signError, setSignError] = useState('')
  const [signedNotice, setSignedNotice] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')

  useEffect(() => {
    let active = true

    async function fetchTenantAgreement() {
      if (!supabase) {
        if (active) {
          setAgreement(null)
          setFetchNote(
            'Demo Mode preview built from your unit record. Your landlord has not sent a live agreement yet.',
          )
          setLoading(false)
        }
        return
      }

      setLoading(true)
      setFetchNote('')

      const byUnit = await supabase
        .from('tenancy_agreements')
        .select(TENANT_PORTAL_AGREEMENT_COLUMNS)
        .eq('unit_id', unit.id)
        .order('updated_at', { ascending: false })
        .limit(1)

      if (!active) {
        return
      }

      let row = (byUnit.data?.[0] ?? null) as TenancyAgreementRow | null
      let queryError = byUnit.error?.message ?? null

      if (!row) {
        const phone = normalizeKenyanPhone(unit.tenantPhone)
        if (phone) {
          const byPhone = await supabase
            .from('tenancy_agreements')
            .select(TENANT_PORTAL_AGREEMENT_COLUMNS)
            .eq('tenant_phone', phone)
            .ilike('unit_label', unit.unitNumber)
            .order('updated_at', { ascending: false })
            .limit(1)

          if (!active) {
            return
          }

          if (!byPhone.error && byPhone.data?.[0]) {
            row = byPhone.data[0] as unknown as TenancyAgreementRow
            queryError = null
          }
        }
      }

      if (!active) {
        return
      }

      if (row) {
        setAgreement(tenancyAgreementFromRow(row))
        setFetchNote('')
      } else if (queryError) {
        setAgreement(null)
        setFetchNote(
          'The live agreement could not be loaded right now. Showing a preview of your current unit terms.',
        )
      } else {
        setAgreement(null)
        setFetchNote(
          'Your landlord has not sent a live agreement yet. This preview uses your current unit record.',
        )
      }

      setLoading(false)
    }

    void fetchTenantAgreement()

    return () => {
      active = false
    }
  }, [unit.id, unit.tenantPhone, unit.unitNumber])

  const active = agreement ?? preview
  const isLive = Boolean(agreement)
  const isSigned = active.status === 'signed'
  const liveIdNumberError = validateIdNumber(idNumber)

  async function handleSign() {
    if (!supabase || !agreement) {
      return
    }

    const name = signatureName.trim()

    if (name.length < 3) {
      setSignError('Type your full legal name exactly as it should appear on the agreement.')
      return
    }

    const idError = validateIdNumber(idNumber)

    if (idError) {
      setSignError(idError)
      return
    }

    setSigning(true)
    setSignError('')

    try {
      const { data, error } = await supabase.rpc('sign_tenancy_agreement', {
        p_agreement_id: agreement.id,
        p_unit_id: unit.id,
        p_signature_name: name,
        p_tenant_id_number: idNumber.trim() || null,
      })

      if (error) {
        setSignError(error.message)
        return
      }

      const result = (data ?? {}) as {
        signature_name?: string
        signed_at?: string
      }

      setAgreement({
        ...agreement,
        status: 'signed',
        signatureName: result.signature_name ?? name,
        signedAt: result.signed_at ?? new Date().toISOString(),
        tenantIdNumber: idNumber.trim() || agreement.tenantIdNumber,
      })
      setSignedNotice(
        'Agreement signed. Your landlord sees it immediately and you can download your copy below.',
      )
      setSignatureName('')
      setIdNumber('')
    } catch (error) {
      setSignError(
        error instanceof Error ? error.message : 'Could not sign the agreement. Try again.',
      )
    } finally {
      setSigning(false)
    }
  }

  async function handleDownload() {
    setPdfBusy(true)
    setPdfError('')

    try {
      await downloadTenancyAgreementPdf(active, formatBuildingPhysicalAddress(property))
    } catch (error) {
      setPdfError(
        error instanceof Error ? error.message : 'Could not generate the agreement PDF.',
      )
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <section
      aria-labelledby={`tenancy-card-${unit.id}`}
      className="pulse-box rounded-lg border border-border bg-surface p-lg shadow-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <div className="flex items-center gap-sm">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
            <FilePenLine className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-caption uppercase tracking-wide text-accent">Tenancy</p>
            <h2 id={`tenancy-card-${unit.id}`} className="text-label text-primary">
              Tenancy Agreement & Move-In Checklist
            </h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-xs">
          {loading ? (
            <span className="inline-flex items-center gap-xs text-caption text-text-muted">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Loading
            </span>
          ) : null}
          <StatusBadge tone={isSigned ? 'success' : isLive ? 'warning' : 'neutral'}>
            {isSigned ? (
              <>
                <BadgeCheck className="size-3" aria-hidden="true" />
                Signed
              </>
            ) : isLive ? (
              'Awaiting Signature'
            ) : (
              'Preview'
            )}
          </StatusBadge>
        </div>
      </div>

      {fetchNote ? (
        <p className="mt-sm rounded-sm border border-border bg-background px-sm py-xs text-caption font-normal text-text-muted">
          {fetchNote}
        </p>
      ) : null}

      <dl className="mt-md grid grid-cols-2 gap-sm rounded-md border border-border bg-background p-md text-caption">
        <div className="min-w-0">
          <dt className="text-text-muted">Monthly Rent</dt>
          <dd className="mt-xs text-amount text-text">{formatKes(active.monthlyRent)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-muted">Security Deposit</dt>
          <dd className="mt-xs text-amount text-text">{formatKes(active.securityDeposit)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-muted">Lease Start</dt>
          <dd className="mt-xs text-label text-text">{formatDate(active.leaseStartDate)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-muted">Notice Period</dt>
          <dd className="mt-xs text-label text-text">{active.noticePeriodDays} days</dd>
        </div>
      </dl>

      {signedNotice ? (
        <p className="mt-md inline-flex items-start gap-xs rounded-sm border border-success/30 bg-success-soft px-sm py-xs text-caption text-success">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {signedNotice}
        </p>
      ) : null}

      {isSigned ? (
        <div className="mt-md rounded-md border border-success/30 bg-success-soft p-md">
          <p className="inline-flex items-center gap-xs text-label text-success">
            <BadgeCheck className="size-4" aria-hidden="true" />
            Signed
          </p>
          <p className="mt-xs text-caption font-normal text-text">
            Signed by <span className="font-semibold">{active.signatureName}</span>
            {active.signedAt
              ? ` on ${formatDate(active.signedAt)} at ${new Date(
                  active.signedAt,
                ).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}`
              : ''}
          </p>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={pdfBusy}
            className="focus-ring mt-sm inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md bg-primary px-md py-sm text-label font-semibold text-primary-contrast shadow-card hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] sm:w-auto"
          >
            {pdfBusy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            Download Signed Agreement (PDF)
          </button>
        </div>
      ) : isLive ? (
        <div className="mt-md rounded-md border border-warning/40 bg-warning-soft p-md">
          <p className="text-label text-text">Acknowledge &amp; sign</p>
          <p className="mt-xs text-caption font-normal text-text-muted">
            Review the lease terms and move-in checklist above. Type your full legal
            name to sign; your National ID is optional.
          </p>
          <div className="mt-sm grid gap-sm sm:grid-cols-2">
            <div>
              <label htmlFor={`tenancy-signature-${unit.id}`} className="text-caption text-text-muted">
                Full Legal Name
              </label>
              <input
                id={`tenancy-signature-${unit.id}`}
                value={signatureName}
                onChange={(event) => {
                  setSignatureName(event.target.value)
                  setSignError('')
                }}
                maxLength={80}
                placeholder="e.g. Jane Wanjiku Kamau"
                aria-invalid={Boolean(signError)}
                className={`${inputClass(Boolean(signError))} mt-xs`}
              />
            </div>
            <div>
              <label htmlFor={`tenancy-id-${unit.id}`} className="text-caption text-text-muted">
                National ID (optional)
              </label>
              <input
                id={`tenancy-id-${unit.id}`}
                value={idNumber}
                onChange={(event) => {
                  setIdNumber(event.target.value)
                  setSignError('')
                }}
                inputMode="numeric"
                maxLength={10}
                autoComplete="off"
                placeholder="e.g. 12345678"
                aria-invalid={Boolean(liveIdNumberError)}
                aria-describedby={
                  liveIdNumberError ? `tenancy-id-error-${unit.id}` : undefined
                }
                className={`${inputClass(Boolean(liveIdNumberError))} mt-xs font-mono`}
              />
              {liveIdNumberError ? (
                <p
                  id={`tenancy-id-error-${unit.id}`}
                  className="mt-xs text-caption text-danger"
                >
                  {liveIdNumberError}
                </p>
              ) : null}
            </div>
          </div>
          {signError ? <p className="mt-xs text-caption text-danger">{signError}</p> : null}
          <button
            type="button"
            onClick={() => void handleSign()}
            disabled={signing}
            className="focus-ring mt-sm inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md bg-primary px-md py-sm text-label font-semibold text-primary-contrast shadow-card hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            {signing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            {signing ? 'Signing…' : 'Sign & Acknowledge Agreement'}
          </button>
        </div>
      ) : (
        <p className="mt-md rounded-md border border-dashed border-border bg-background px-md py-sm text-caption font-normal text-text-muted">
          This is a preview. The acknowledgment and signature box appears once your
          landlord sends the live agreement.
        </p>
      )}

      {!isSigned && isLive ? (
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={pdfBusy}
          className="focus-ring mt-sm inline-flex min-h-11 items-center justify-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-label text-text hover:border-accent hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
        >
          {pdfBusy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="size-4" aria-hidden="true" />
          )}
          Download Agreement (PDF)
        </button>
      ) : null}


      <details className="group mt-md rounded-md border border-border bg-background">
        <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm rounded-md px-md py-sm text-label text-text [&::-webkit-details-marker]:hidden">
          <span>Lease terms &amp; clauses ({active.clauses.length})</span>
          <ChevronDown
            className="size-4 shrink-0 text-text-muted transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="border-t border-border px-md py-sm">
          <dl className="space-y-xs text-caption">
            <div className="flex items-start justify-between gap-sm">
              <dt className="text-text-muted">Water</dt>
              <dd className="max-w-[70%] text-right text-text">{active.waterTerms || '—'}</dd>
            </div>
            <div className="flex items-start justify-between gap-sm">
              <dt className="text-text-muted">KPLC</dt>
              <dd className="max-w-[70%] text-right text-text">
                {active.electricityTerms || '—'}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-sm">
              <dt className="text-text-muted">Garbage</dt>
              <dd className="max-w-[70%] text-right text-text">{active.garbageTerms || '—'}</dd>
            </div>
          </dl>
          <ol className="mt-sm space-y-xs border-t border-border pt-sm">
            {active.clauses.map((clause, index) => (
              <li key={index} className="flex items-start gap-sm text-caption font-normal text-text">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-[0.6875rem] text-accent-text"
                >
                  {index + 1}
                </span>
                <span className="min-w-0">{clause}</span>
              </li>
            ))}
          </ol>
        </div>
      </details>

      <div className="mt-md">
        <p className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-text-muted">
          <ListChecks className="size-3.5" aria-hidden="true" />
          Move-in condition checklist
        </p>
        <ul className="mt-sm space-y-xs">
          {active.checklist.map((item) => (
            <li
              key={item.key}
              className="flex flex-wrap items-start justify-between gap-sm rounded-sm border border-border bg-background px-sm py-xs"
            >
              <div className="min-w-0">
                <p className="text-label text-text">{item.label}</p>
                {item.notes ? (
                  <p className="text-caption font-normal text-text-muted">{item.notes}</p>
                ) : null}
              </div>
              <StatusBadge tone={conditionTones[item.status]}>
                {MOVE_IN_CONDITION_LABELS[item.status]}
              </StatusBadge>
            </li>
          ))}
        </ul>
        <div className="mt-sm grid grid-cols-2 gap-sm rounded-sm border border-border bg-background p-sm">
          <div>
            <p className="text-caption text-text-muted">Opening Water Meter</p>
            <p className="text-amount text-text">{formatNumber(active.openingWaterReading)} m³</p>
          </div>
          <div>
            <p className="text-caption text-text-muted">Opening KPLC Meter</p>
            <p className="text-amount text-text">
              {formatNumber(active.openingElectricityReading)} kWh
            </p>
          </div>
        </div>
      </div>

      {pdfError ? <p className="mt-xs text-caption text-danger">{pdfError}</p> : null}
    </section>
  )
}

function ReceiptExport({
  property,
  workspace,
  unitId,
  paymentId,
  format,
  onDone,
}: {
  property: Property
  workspace: Workspace
  unitId: string
  paymentId: string
  format: ReceiptExportFormat
  onDone: (error?: string) => void
}) {
  const { payments, getUnitBillingFor } = useKodi()
  const cardRef = useRef<HTMLElement>(null)
  const startedRef = useRef(false)
  const [issuedAt] = useState(() => new Date().toISOString())

  useEffect(() => {
    if (startedRef.current) {
      return
    }

    startedRef.current = true
    const unitCode = getUnitBillingFor(unitId)?.unit.unitNumber ?? 'unit'
    const payment = payments.find((entry) => entry.id === paymentId)
    window.setTimeout(() => {
      void (async () => {
        try {
          if (!cardRef.current) {
            throw new Error('Receipt could not be prepared. Open the receipt and try again.')
          }

          await downloadReceipt(
            cardRef.current,
            receiptFileName(unitCode, payment?.reference ?? paymentId, format),
            format,
          )
          onDone()
        } catch (error) {
          onDone(
            error instanceof Error
              ? error.message
              : 'Could not generate the receipt. Try again.',
          )
        }
      })()
    }, 60)
  }, [format, getUnitBillingFor, onDone, paymentId, payments, unitId])

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: '-10000px',
        top: 0,
        width: '760px',
        background: '#FCFBF7',
        pointerEvents: 'none',
      }}
    >
      <ReceiptDocument
        ref={cardRef}
        unitId={unitId}
        paymentId={paymentId}
        property={property}
        workspace={workspace}
        issuedAt={issuedAt}
      />
    </div>
  )
}
