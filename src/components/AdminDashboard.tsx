import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Inbox,
  LayoutGrid,
  ListChecks,
  Loader2,
  LogOut,
  Phone,
  Receipt,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { AuthModal } from './AuthModal'
import { WhatsAppIcon } from './WhatsAppIcon'
import { useKodi } from '../context/KodiContext'
import { getInitials } from '../lib/format'
import { supabase } from '../lib/supabase'
import { SUPPORT_PROVIDER } from '../lib/support'

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

interface PlatformOverview {
  total_landlords?: number
  new_landlords_7d?: number
  new_landlords_30d?: number
  google_landlords?: number
  email_landlords?: number
  active_accounts?: number
  trial_accounts?: number
  pending_accounts?: number
  suspended_accounts?: number
  total_properties?: number
  total_units?: number
  occupied_units?: number
  vacant_units?: number
  vacant_listings_with_photos?: number
  total_payments_count?: number
  total_payments_amount?: number
  pending_applications?: number
  open_repair_requests?: number
  expenses_count?: number
}

interface LandlordRow {
  user_id: string
  email: string | null
  full_name: string | null
  provider: string | null
  created_at: string | null
  last_sign_in_at: string | null
  email_confirmed_at: string | null
  plan: string
  status: string
  max_units: number | null
  plan_expires_at: string | null
  owner_phone: string | null
  admin_notes: string | null
  property_count: number
  unit_count: number
  occupied_count: number
  vacant_count: number
  payment_count: number
  last_payment_at: string | null
}

interface AuditLogRow {
  id: string
  actor_email: string | null
  target_email: string | null
  action: string
  details: Record<string, unknown> | null
  created_at: string
}

type AdminTab = 'overview' | 'landlords' | 'audit'
type GateState = 'checking' | 'allowed' | 'denied' | 'setup'

interface RpcErrorLike {
  code?: string
  message?: string
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const MIGRATION_PATH = 'supabase/migrations/20261219_platform_admin_dashboard.sql'

const MIGRATION_NOTICE = `The platform admin tables are not available yet. Run ${MIGRATION_PATH} in the Supabase SQL Editor, then refresh this page.`

const dateTimeFormatter = new Intl.DateTimeFormat('en-KE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const dateFormatter = new Intl.DateTimeFormat('en-KE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const kesFormatter = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 })

function formatDateTime(value?: string | null): string {
  if (!value) {
    return 'Not recorded'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not recorded' : dateTimeFormatter.format(date)
}

function formatDay(value?: string | null): string {
  if (!value) {
    return 'Not set'
  }

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value)

  return Number.isNaN(date.getTime()) ? 'Not set' : dateFormatter.format(date)
}

function formatKesValue(value: number): string {
  return `KES ${kesFormatter.format(Math.round(value))}`
}

function formatCount(value: number | undefined | null): string {
  return kesFormatter.format(value ?? 0)
}

function capitalise(value: string): string {
  if (!value) {
    return 'Unknown'
  }

  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`
}

function isMissingRpc(error: RpcErrorLike | null): boolean {
  if (!error) {
    return false
  }

  const message = (error.message ?? '').toLowerCase()
  return (
    error.code === 'PGRST202' ||
    message.includes('could not find the function') ||
    (message.includes('function') && message.includes('does not exist'))
  )
}

function describeRpcError(error: RpcErrorLike | null, scope: string): string {
  if (!error) {
    return ''
  }

  if (isMissingRpc(error)) {
    return MIGRATION_NOTICE
  }

  return error.message ?? `Could not load ${scope}.`
}

function normalizeKenyaPhone(value: string | null | undefined): string | null {
  if (!value) {
    return null
  }

  const digits = value.replace(/[^0-9]/g, '')

  if (digits.length === 12 && digits.startsWith('254')) {
    return digits
  }

  if (digits.length === 10 && digits.startsWith('0')) {
    return `254${digits.slice(1)}`
  }

  if (digits.length === 9) {
    return `254${digits}`
  }

  return null
}

function whatsAppHref(phone: string, message: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}

function csvTextCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const flattened = raw.replace(/\r\n|\r|\n/g, ' ').trim()
  const neutralized = /^[=+\-@\t\r]/.test(flattened) ? `'${flattened}` : flattened
  return `"${neutralized.replace(/"/g, '""')}"`
}

function csvNumberCell(value: unknown): string {
  return value === null || value === undefined || value === '' ? '' : String(value)
}

function localDateStamp(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function exportLandlordsCsv(rows: LandlordRow[]): void {
  const header = [
    'Name',
    'Email',
    'Provider',
    'Status',
    'Plan',
    'Max Units',
    'Plan Expires',
    'Properties',
    'Units',
    'Occupied',
    'Vacant',
    'Payments',
    'Joined Date',
    'Last Sign-In',
  ]

  const lines = [header.map(csvTextCell).join(',')]

  for (const row of rows) {
    lines.push(
      [
        csvTextCell(row.full_name),
        csvTextCell(row.email),
        csvTextCell(row.provider),
        csvTextCell(row.status),
        csvTextCell(row.plan),
        csvNumberCell(row.max_units),
        csvTextCell(row.plan_expires_at),
        csvNumberCell(row.property_count),
        csvNumberCell(row.unit_count),
        csvNumberCell(row.occupied_count),
        csvNumberCell(row.vacant_count),
        csvNumberCell(row.payment_count),
        csvTextCell(row.created_at ? row.created_at.slice(0, 10) : ''),
        csvTextCell(row.last_sign_in_at),
      ].join(','),
    )
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `kodiflow-admin-landlords-${localDateStamp()}.csv`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

function displayAuditValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return 'none'
  }

  return String(value)
}

function formatAuditDetails(details: Record<string, unknown> | null): string {
  if (!details) {
    return 'No details recorded'
  }

  const before = details.before as Record<string, unknown> | null | undefined
  const after = details.after as Record<string, unknown> | null | undefined

  if (!before && !after) {
    const json = JSON.stringify(details)
    return json.length > 180 ? `${json.slice(0, 177)}...` : json
  }

  const fields: Array<[string, string]> = [
    ['plan', 'Plan'],
    ['status', 'Status'],
    ['max_units', 'Max units'],
    ['plan_expires_at', 'Plan expires'],
    ['owner_phone', 'Contact phone'],
    ['admin_notes', 'Admin notes'],
  ]
  const parts: string[] = []

  for (const [key, label] of fields) {
    const from = before?.[key] ?? null
    const to = after?.[key] ?? null

    if (String(from ?? '') === String(to ?? '')) {
      continue
    }

    parts.push(`${label}: ${displayAuditValue(from)} to ${displayAuditValue(to)}`)
  }

  return parts.length > 0 ? parts.join('; ') : 'Saved with no visible field changes'
}

function statusClass(status: string): string {
  switch (status) {
    case 'active':
      return 'border-success/30 bg-success-soft text-success'
    case 'trial':
      return 'border-accent/30 bg-accent-soft text-accent-text'
    case 'pending':
      return 'border-warning/30 bg-warning-soft text-warning'
    case 'suspended':
      return 'border-danger/30 bg-danger-soft text-danger'
    default:
      return 'border-border bg-surface-subtle text-text-muted'
  }
}

/* -------------------------------------------------------------------------- */
/* Shared UI primitives                                                       */
/* -------------------------------------------------------------------------- */

const cardClass = 'min-w-0 rounded-lg border border-border bg-surface shadow-card'

const primaryButtonClass =
  'focus-ring inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-royal px-3 py-2 text-sm font-semibold text-primary-contrast shadow-card hover:bg-royal-deep disabled:cursor-not-allowed disabled:opacity-50 sm:px-4'

const secondaryButtonClass =
  'focus-ring inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-50'

const inputClass =
  'focus-ring w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted hover:border-accent/50'

function AdminBadge({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${className}`}
    >
      {children}
    </span>
  )
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard access can be blocked; the value stays selectable on screen.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={label}
      title={label}
      className="focus-ring inline-flex size-6 shrink-0 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:bg-surface-subtle hover:text-text"
    >
      {copied ? (
        <Check className="size-3" aria-hidden="true" />
      ) : (
        <Copy className="size-3" aria-hidden="true" />
      )}
    </button>
  )
}

function GateFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-background text-text">
      <div className="mx-auto flex min-h-screen w-full max-w-[1280px] flex-col items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        {children}
      </div>
    </div>
  )
}

function GateCard({
  eyebrow = SUPPORT_PROVIDER,
  title,
  children,
}: {
  eyebrow?: string
  title: string
  children: ReactNode
}) {
  return (
    <div className={`${cardClass} w-full max-w-md p-6 sm:p-8`}>
      <span className="flex size-12 items-center justify-center rounded-lg bg-royal font-display text-xl font-extrabold text-primary-contrast shadow-card">
        K
      </span>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-royal">
        {eyebrow}
      </p>
      <h1 className="mt-1 text-2xl font-bold text-text">{title}</h1>
      {children}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Access gate                                                                */
/* -------------------------------------------------------------------------- */

export function AdminConsole() {
  const { user, authResolved, openAuthModal } = useKodi()
  const [gate, setGate] = useState<GateState>('checking')
  const checkedUserIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!authResolved) {
      return
    }

    if (!user) {
      checkedUserIdRef.current = null
      setGate('checking')
      return
    }

    if (checkedUserIdRef.current === user.id) {
      return
    }

    checkedUserIdRef.current = user.id
    let active = true
    setGate('checking')

    async function checkAdmin() {
      if (!supabase) {
        if (active) {
          setGate('denied')
        }
        return
      }

      const { data, error } = await supabase.rpc('is_platform_admin')

      if (!active) {
        return
      }

      if (error) {
        setGate(isMissingRpc(error) ? 'setup' : 'denied')
        return
      }

      setGate(data === true ? 'allowed' : 'denied')
    }

    void checkAdmin()

    return () => {
      active = false
    }
  }, [authResolved, user])

  if (!authResolved || (user && gate === 'checking')) {
    return (
      <GateFrame>
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-lg bg-royal font-display text-xl font-extrabold text-primary-contrast shadow-card">
            K
          </span>
          <p className="text-sm font-medium text-text-muted">Checking admin access...</p>
          <Loader2 className="size-4 animate-spin text-royal" aria-hidden="true" />
        </div>
      </GateFrame>
    )
  }

  if (!user) {
    return (
      <GateFrame>
        <GateCard title="Admin Console">
          <p className="mt-2 text-sm text-text-muted">
            Sign in with a platform administrator account to manage landlord plans,
            account status and the audit trail.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal('signin')}
            className={`${primaryButtonClass} mt-6 w-full`}
          >
            Sign in
          </button>
          <a
            href="/"
            className={`${secondaryButtonClass} mt-3 w-full`}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to KodiFlow
          </a>
          <AuthModal />
        </GateCard>
      </GateFrame>
    )
  }

  if (gate === 'setup') {
    return (
      <GateFrame>
        <GateCard title="Admin Console setup required">
          <div className="mt-3 flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft p-3 text-sm text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0 break-words">
              The platform admin tables are missing. Run{' '}
              <span className="font-mono text-[12px]">{MIGRATION_PATH}</span> in the
              Supabase SQL Editor, then add your account to{' '}
              <span className="font-mono text-[12px]">platform_admins</span> with the
              bootstrap block at the bottom of the file.
            </p>
          </div>
          <a href="/" className={`${secondaryButtonClass} mt-5 w-full`}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to KodiFlow
          </a>
        </GateCard>
      </GateFrame>
    )
  }

  if (gate !== 'allowed') {
    return (
      <GateFrame>
        <GateCard title="Access Restricted">
          <p className="mt-2 text-sm text-text-muted">
            This account is not on the platform admin allowlist. If you believe this is
            a mistake, contact {SUPPORT_PROVIDER}.
          </p>
          <a href="/" className={`${secondaryButtonClass} mt-6 w-full`}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to KodiFlow
          </a>
        </GateCard>
      </GateFrame>
    )
  }

  return <AdminDashboard />
}

/* -------------------------------------------------------------------------- */
/* Dashboard shell                                                            */
/* -------------------------------------------------------------------------- */

function AdminDashboard() {
  const { user, signOut } = useKodi()
  const [tab, setTab] = useState<AdminTab>('overview')
  const [overview, setOverview] = useState<PlatformOverview | null>(null)
  const [overviewError, setOverviewError] = useState('')
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [landlords, setLandlords] = useState<LandlordRow[]>([])
  const [recentLandlords, setRecentLandlords] = useState<LandlordRow[]>([])
  const [landlordsError, setLandlordsError] = useState('')
  const [landlordsLoading, setLandlordsLoading] = useState(false)
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([])
  const [auditError, setAuditError] = useState('')
  const [auditLoading, setAuditLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [planFilter, setPlanFilter] = useState('all')
  const [manageTarget, setManageTarget] = useState<LandlordRow | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null)
  const landlordRequestRef = useRef(0)

  const loadOverview = useCallback(async () => {
    if (!supabase) {
      setOverviewError('Cloud connection is not configured.')
      return
    }

    setOverviewLoading(true)
    const { data, error } = await supabase.rpc('admin_get_platform_overview')
    setOverviewLoading(false)

    if (error) {
      setOverviewError(describeRpcError(error, 'the platform overview'))
      setOverview(null)
      return
    }

    setOverviewError('')
    setOverview((data ?? {}) as PlatformOverview)
  }, [])

  const loadRecentLandlords = useCallback(async () => {
    if (!supabase) {
      return
    }

    const { data, error } = await supabase.rpc('admin_list_landlords', {
      p_search: '',
      p_status: 'all',
      p_plan: 'all',
    })

    if (error) {
      return
    }

    setRecentLandlords(((data ?? []) as LandlordRow[]).slice(0, 5))
  }, [])

  const loadLandlords = useCallback(
    async (searchTerm: string, status: string, plan: string) => {
      if (!supabase) {
        setLandlordsError('Cloud connection is not configured.')
        return
      }

      const requestId = landlordRequestRef.current + 1
      landlordRequestRef.current = requestId
      setLandlordsLoading(true)
      const { data, error } = await supabase.rpc('admin_list_landlords', {
        p_search: searchTerm,
        p_status: status,
        p_plan: plan,
      })

      if (requestId !== landlordRequestRef.current) {
        return
      }

      setLandlordsLoading(false)

      if (error) {
        setLandlordsError(describeRpcError(error, 'the landlord directory'))
        setLandlords([])
        return
      }

      setLandlordsError('')
      setLandlords((data ?? []) as LandlordRow[])
    },
    [],
  )

  const loadAuditLogs = useCallback(async () => {
    if (!supabase) {
      setAuditError('Cloud connection is not configured.')
      return
    }

    setAuditLoading(true)
    const { data, error } = await supabase.rpc('admin_list_audit_logs', { p_limit: 50 })
    setAuditLoading(false)

    if (error) {
      setAuditError(describeRpcError(error, 'the audit log'))
      setAuditLogs([])
      return
    }

    setAuditError('')
    setAuditLogs((data ?? []) as AuditLogRow[])
  }, [])

  useEffect(() => {
    void loadOverview()
    void loadRecentLandlords()
    void loadAuditLogs()
  }, [loadAuditLogs, loadOverview, loadRecentLandlords])

  useEffect(() => {
    const delay =
      search.trim() === '' && statusFilter === 'all' && planFilter === 'all' ? 0 : 250
    const timer = window.setTimeout(() => {
      void loadLandlords(search, statusFilter, planFilter)
    }, delay)

    return () => window.clearTimeout(timer)
  }, [loadLandlords, planFilter, search, statusFilter])

  async function handleRefresh() {
    setRefreshing(true)
    await Promise.all([
      loadOverview(),
      loadRecentLandlords(),
      loadLandlords(search, statusFilter, planFilter),
      loadAuditLogs(),
    ])
    setRefreshing(false)
    setLastRefreshedAt(new Date())
  }

  async function handleLandlordSaved(updated: Partial<LandlordRow> & { user_id: string }) {
    setLandlords((current) =>
      current.map((row) => (row.user_id === updated.user_id ? { ...row, ...updated } : row)),
    )
    setRecentLandlords((current) =>
      current.map((row) => (row.user_id === updated.user_id ? { ...row, ...updated } : row)),
    )
    setManageTarget((current) =>
      current && current.user_id === updated.user_id ? { ...current, ...updated } : current,
    )
    await Promise.all([
      loadOverview(),
      loadLandlords(search, statusFilter, planFilter),
      loadAuditLogs(),
    ])
  }

  const tabs: Array<{ value: AdminTab; label: string; icon: LucideIcon }> = [
    { value: 'overview', label: 'Overview', icon: LayoutGrid },
    { value: 'landlords', label: 'Landlords', icon: Users },
    { value: 'audit', label: 'Audit Log', icon: ScrollText },
  ]

  return (
    <div className="min-h-screen w-full bg-background text-text">
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-surface">
        <div className="mx-auto flex h-full w-full max-w-[1280px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-royal font-display text-lg font-extrabold text-primary-contrast shadow-card">
              K
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-text">KodiFlow Admin</h1>
              <p className="hidden truncate text-[11px] text-text-muted sm:block">
                {user?.email ?? 'Platform console'}
              </p>
            </div>
            <span className="hidden shrink-0 items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-semibold text-royal md:inline-flex">
              {SUPPORT_PROVIDER}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              aria-label="Refresh admin data"
              className={secondaryButtonClass}
            >
              <RefreshCw
                className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => exportLandlordsCsv(landlords)}
              disabled={landlords.length === 0}
              aria-label="Export landlords as CSV"
              className={secondaryButtonClass}
            >
              <Download className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
            <a href="/" aria-label="Back to the KodiFlow app" className={secondaryButtonClass}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="hidden md:inline">Back to App</span>
            </a>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out of the admin console"
              className={secondaryButtonClass}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Admin sections" className="sticky top-16 z-30 border-b border-border bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div role="tablist" aria-label="Admin sections" className="no-scrollbar flex gap-2 overflow-x-auto py-3">
            {tabs.map((option) => {
              const Icon = option.icon
              const isActive = tab === option.value

              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setTab(option.value)}
                  className={`focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-royal bg-royal text-primary-contrast'
                      : 'border-border bg-surface text-text-muted hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
        {tab === 'overview' ? (
          <OverviewTab
            overview={overview}
            error={overviewError}
            loading={overviewLoading}
            recentLandlords={recentLandlords}
            onManage={setManageTarget}
          />
        ) : null}

        {tab === 'landlords' ? (
          <LandlordsTab
            rows={landlords}
            error={landlordsError}
            loading={landlordsLoading}
            search={search}
            status={statusFilter}
            plan={planFilter}
            onSearch={setSearch}
            onStatus={setStatusFilter}
            onPlan={setPlanFilter}
            onManage={setManageTarget}
          />
        ) : null}

        {tab === 'audit' ? (
          <AuditTab rows={auditLogs} error={auditError} loading={auditLoading} />
        ) : null}
      </main>

      <footer className="mx-auto w-full max-w-[1280px] px-4 pb-8 text-[11px] text-text-muted sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <span>
            {SUPPORT_PROVIDER} platform administration. Signed in as{' '}
            <span className="font-medium text-text">{user?.email ?? 'unknown'}</span>.
          </span>
          <span className="whitespace-nowrap">
            {lastRefreshedAt
              ? `Last refreshed ${dateTimeFormatter.format(lastRefreshedAt)}`
              : 'Live data from Supabase'}
          </span>
        </div>
      </footer>

      {manageTarget ? (
        <ManageLandlordModal
          target={manageTarget}
          onClose={() => setManageTarget(null)}
          onSaved={handleLandlordSaved}
        />
      ) : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Overview tab                                                               */
/* -------------------------------------------------------------------------- */

function KpiCard({
  label,
  icon: Icon,
  children,
}: {
  label: string
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <div className={`${cardClass} p-4 sm:p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          {label}
        </p>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-royal/10 text-royal">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3 min-w-0">{children}</div>
    </div>
  )
}

function SignalRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
      <span className="flex min-w-0 items-center gap-2 text-sm text-text-muted">
        <Icon className="size-4 shrink-0 text-royal" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-text">
        {value}
      </span>
    </div>
  )
}

function OverviewTab({
  overview,
  error,
  loading,
  recentLandlords,
  onManage,
}: {
  overview: PlatformOverview | null
  error: string
  loading: boolean
  recentLandlords: LandlordRow[]
  onManage: (row: LandlordRow) => void
}) {
  const data = overview ?? {}
  const google = data.google_landlords ?? 0
  const email = data.email_landlords ?? 0
  const signupTotal = google + email
  const googlePercent = signupTotal > 0 ? Math.round((google / signupTotal) * 100) : 0

  const checklist = [
    'Run the manual 2027-01 month-end rollover check after the December cycle closes.',
    'Switch the Google Auth Platform from Testing to In production before launch.',
    'Download a fresh JSON and CSV backup of the landlord ledgers regularly.',
    'Re-run the RLS audit and confirm zero anon table grants remain.',
  ]

  return (
    <div className="space-y-5">
      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 break-words">{error}</p>
        </div>
      ) : null}

      <section aria-label="Platform KPIs" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Landlords" icon={Users}>
          <p className="text-2xl font-bold tabular-nums text-text">
            {formatCount(data.total_landlords)}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            +{formatCount(data.new_landlords_7d)} last 7d | +{formatCount(data.new_landlords_30d)}{' '}
            last 30d
          </p>
        </KpiCard>

        <KpiCard label="Active / Trial / Pending / Suspended" icon={ShieldCheck}>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
            {[
              { key: 'active', label: 'Active', value: data.active_accounts, dot: 'bg-success' },
              { key: 'trial', label: 'Trial', value: data.trial_accounts, dot: 'bg-accent' },
              { key: 'pending', label: 'Pending', value: data.pending_accounts, dot: 'bg-warning' },
              {
                key: 'suspended',
                label: 'Suspended',
                value: data.suspended_accounts,
                dot: 'bg-danger',
              },
            ].map((item) => (
              <div key={item.key} className="flex min-w-0 items-center justify-between gap-1">
                <dt className="flex min-w-0 items-center gap-1.5 text-xs text-text-muted">
                  <span className={`size-1.5 shrink-0 rounded-full ${item.dot}`} aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </dt>
                <dd className="shrink-0 text-sm font-semibold tabular-nums text-text">
                  {formatCount(item.value)}
                </dd>
              </div>
            ))}
          </dl>
        </KpiCard>

        <KpiCard label="Total Units" icon={Building2}>
          <p className="text-2xl font-bold tabular-nums text-text">
            {formatCount(data.total_units)}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            Occupied {formatCount(data.occupied_units)} vs Vacant{' '}
            {formatCount(data.vacant_units)} across {formatCount(data.total_properties)}{' '}
            properties
          </p>
        </KpiCard>

        <KpiCard label="This Month Payments" icon={Receipt}>
          <p className="text-2xl font-bold tabular-nums text-text">
            {formatCount(data.total_payments_count)}
          </p>
          <p className="mt-1 whitespace-nowrap text-sm font-semibold text-royal">
            {formatKesValue(data.total_payments_amount ?? 0)}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            Count is all time · KES is this calendar month
          </p>
        </KpiCard>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Platform signals" className={`${cardClass} p-4 sm:p-5`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-text">Platform Signals</h2>
            <span className="whitespace-nowrap text-[11px] text-text-muted">
              {loading ? 'Loading...' : `${formatCount(signupTotal)} signups`}
            </span>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-text-muted">
              <span className="whitespace-nowrap">Google {formatCount(google)}</span>
              <span className="whitespace-nowrap">Email {formatCount(email)}</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
              {signupTotal > 0 ? (
                <div className="flex h-full w-full">
                  <div className="h-full bg-royal" style={{ width: `${googlePercent}%` }} />
                  <div className="h-full bg-electric" style={{ width: `${100 - googlePercent}%` }} />
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-4">
            <SignalRow
              icon={Building2}
              label="Vacant units with room photos"
              value={formatCount(data.vacant_listings_with_photos)}
            />
            <SignalRow
              icon={Inbox}
              label="Pending rental applications"
              value={formatCount(data.pending_applications)}
            />
            <SignalRow
              icon={Wrench}
              label="Open repair requests"
              value={formatCount(data.open_repair_requests)}
            />
            <SignalRow
              icon={Wallet}
              label="Logged expenses"
              value={formatCount(data.expenses_count)}
            />
          </div>
        </section>

        <section aria-label="Recent signups" className={`${cardClass} p-4 sm:p-5`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-text">Recent Signups</h2>
            <span className="whitespace-nowrap text-[11px] text-text-muted">Newest 5</span>
          </div>

          <div className="mt-3">
            {recentLandlords.length > 0 ? (
              recentLandlords.map((row) => (
                <div
                  key={row.user_id}
                  className="flex min-w-0 items-center justify-between gap-3 border-b border-border py-2 last:border-b-0"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-royal/10 text-[11px] font-bold text-royal">
                      {getInitials(row.full_name || row.email || 'KF')}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text">
                        {row.full_name || row.email || 'Unnamed landlord'}
                      </p>
                      <p className="truncate text-[11px] text-text-muted">
                        {row.email ?? 'No email'} · {formatDay(row.created_at)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onManage(row)}
                    className="focus-ring inline-flex shrink-0 items-center rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-royal hover:bg-surface-subtle"
                  >
                    Manage
                  </button>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-text-muted">No landlord signups yet.</p>
            )}
          </div>
        </section>
      </div>

      <section aria-label="Pre-launch admin checklist" className={`${cardClass} p-4 sm:p-5`}>
        <div className="flex items-center gap-2">
          <ListChecks className="size-4 text-royal" aria-hidden="true" />
          <h2 className="text-sm font-bold text-text">Pre-Launch Admin Checklist</h2>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {checklist.map((item) => (
            <li key={item} className="flex min-w-0 items-start gap-2 text-sm text-text-muted">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-royal" aria-hidden="true" />
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Landlords tab                                                              */
/* -------------------------------------------------------------------------- */

function UnitCapCell({ row }: { row: LandlordRow }) {
  const cap = row.max_units
  const units = row.unit_count

  if (cap === null || cap === undefined) {
    return (
      <span className="whitespace-nowrap text-sm text-text">
        {formatCount(units)} / <span className="text-text-muted">Unlimited</span>
      </span>
    )
  }

  const atCap = units >= cap
  const nearCap = cap > 0 && units >= Math.ceil(cap * 0.8)

  return (
    <span
      className={`whitespace-nowrap text-sm font-medium ${
        atCap ? 'text-danger' : nearCap ? 'text-warning' : 'text-text'
      }`}
    >
      {formatCount(units)} / {formatCount(cap)}
      {atCap ? ' · At cap' : nearCap ? ' · Near cap' : ''}
    </span>
  )
}

function LandlordsTab({
  rows,
  error,
  loading,
  search,
  status,
  plan,
  onSearch,
  onStatus,
  onPlan,
  onManage,
}: {
  rows: LandlordRow[]
  error: string
  loading: boolean
  search: string
  status: string
  plan: string
  onSearch: (value: string) => void
  onStatus: (value: string) => void
  onPlan: (value: string) => void
  onManage: (row: LandlordRow) => void
}) {
  return (
    <div className="space-y-4">
      <div className={`${cardClass} p-3 sm:p-4`}>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">Search landlords</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Search name, email or owner phone note"
              className={`${inputClass} pl-9`}
            />
          </label>
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <label className="min-w-0 sm:w-40">
              <span className="sr-only">Filter by status</span>
              <select
                value={status}
                onChange={(event) => onStatus(event.target.value)}
                className={inputClass}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="pending">Pending</option>
                <option value="suspended">Suspended</option>
              </select>
            </label>
            <label className="min-w-0 sm:w-36">
              <span className="sr-only">Filter by plan</span>
              <select
                value={plan}
                onChange={(event) => onPlan(event.target.value)}
                className={inputClass}
              >
                <option value="all">All plans</option>
                <option value="free">Free</option>
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="custom">Custom</option>
              </select>
            </label>
          </div>
          <p className="whitespace-nowrap text-xs text-text-muted lg:ml-auto">
            {loading ? 'Loading...' : `${formatCount(rows.length)} landlords`}
          </p>
        </div>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 break-words">{error}</p>
        </div>
      ) : null}

      {!error && rows.length === 0 && !loading ? (
        <div className={`${cardClass} p-8 text-center text-sm text-text-muted`}>
          No landlords match these filters.
        </div>
      ) : null}

      {/* Desktop table */}
      <div className={`${cardClass} hidden overflow-x-auto lg:block`}>
        <table className="w-full min-w-[1080px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-wide text-text-muted">
              <th className="px-4 py-3 font-semibold">Landlord</th>
              <th className="px-4 py-3 font-semibold">Auth</th>
              <th className="px-4 py-3 font-semibold">Joined &amp; Last Sign-In</th>
              <th className="px-4 py-3 font-semibold">Properties &amp; Units</th>
              <th className="px-4 py-3 font-semibold">Plan &amp; Expiry</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.user_id} className="border-b border-border last:border-b-0">
                <td className="px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-text">
                      {row.full_name || 'Unnamed landlord'}
                    </p>
                    <div className="mt-0.5 flex min-w-0 items-center gap-1">
                      <p className="truncate text-xs text-text-muted">{row.email ?? 'No email'}</p>
                      {row.email ? (
                        <CopyButton value={row.email} label="Copy landlord email" />
                      ) : null}
                    </div>
                    {row.owner_phone ? (
                      <p className="mt-0.5 truncate text-[11px] text-text-muted">
                        Phone note: {row.owner_phone}
                      </p>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <AdminBadge
                    className={
                      row.provider === 'google'
                        ? 'border-royal/30 bg-royal/10 text-royal'
                        : 'border-border bg-surface-subtle text-text-muted'
                    }
                  >
                    {row.provider === 'google' ? 'Google' : 'Email'}
                  </AdminBadge>
                </td>
                <td className="px-4 py-3 text-xs text-text-muted">
                  <p className="whitespace-nowrap">Joined {formatDay(row.created_at)}</p>
                  <p className="mt-0.5 whitespace-nowrap">
                    Last in {formatDateTime(row.last_sign_in_at)}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p className="whitespace-nowrap text-sm text-text">
                    {formatCount(row.property_count)} properties
                  </p>
                  <div className="mt-0.5">
                    <UnitCapCell row={row} />
                  </div>
                </td>
                <td className="px-4 py-3">
                  <p className="whitespace-nowrap text-sm font-medium text-text">
                    {capitalise(row.plan)}
                  </p>
                  <p className="mt-0.5 whitespace-nowrap text-[11px] text-text-muted">
                    {row.plan_expires_at ? `Expires ${formatDay(row.plan_expires_at)}` : 'No expiry'}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <AdminBadge className={statusClass(row.status)}>
                    {capitalise(row.status)}
                  </AdminBadge>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onManage(row)}
                    className="focus-ring inline-flex items-center rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-royal hover:bg-surface-subtle"
                  >
                    Manage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="grid gap-3 lg:hidden">
        {rows.map((row) => (
          <div key={row.user_id} className={`${cardClass} p-4`}>
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-text">
                  {row.full_name || 'Unnamed landlord'}
                </p>
                <p className="mt-0.5 truncate text-xs text-text-muted">{row.email ?? 'No email'}</p>
              </div>
              <AdminBadge className={`${statusClass(row.status)} shrink-0`}>
                {capitalise(row.status)}
              </AdminBadge>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div className="min-w-0">
                <dt className="text-text-muted">Auth</dt>
                <dd className="truncate font-medium text-text">
                  {row.provider === 'google' ? 'Google' : 'Email'}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-text-muted">Plan</dt>
                <dd className="truncate font-medium text-text">
                  {capitalise(row.plan)}
                  {row.plan_expires_at ? ` · ${formatDay(row.plan_expires_at)}` : ''}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-text-muted">Properties / Units</dt>
                <dd className="truncate font-medium text-text">
                  {formatCount(row.property_count)} / {formatCount(row.unit_count)}
                  {row.max_units !== null && row.max_units !== undefined
                    ? ` of ${formatCount(row.max_units)}`
                    : ''}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-text-muted">Payments</dt>
                <dd className="truncate font-medium text-text">{formatCount(row.payment_count)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-text-muted">Joined</dt>
                <dd className="truncate font-medium text-text">{formatDay(row.created_at)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-text-muted">Last sign-in</dt>
                <dd className="truncate font-medium text-text">
                  {formatDateTime(row.last_sign_in_at)}
                </dd>
              </div>
            </dl>

            {row.owner_phone ? (
              <p className="mt-2 truncate text-[11px] text-text-muted">
                Phone note: {row.owner_phone}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => onManage(row)}
              className={`${primaryButtonClass} mt-3 w-full`}
            >
              Manage Account
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Audit tab                                                                  */
/* -------------------------------------------------------------------------- */

function AuditTab({
  rows,
  error,
  loading,
}: {
  rows: AuditLogRow[]
  error: string
  loading: boolean
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-text">Recent admin actions</h2>
        <span className="whitespace-nowrap text-xs text-text-muted">
          {loading ? 'Loading...' : `${formatCount(rows.length)} entries`}
        </span>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 break-words">{error}</p>
        </div>
      ) : null}

      {!error && rows.length === 0 && !loading ? (
        <div className={`${cardClass} p-8 text-center text-sm text-text-muted`}>
          No admin actions recorded yet.
        </div>
      ) : null}

      <div className={`${cardClass} hidden overflow-x-auto lg:block`}>
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-wide text-text-muted">
              <th className="px-4 py-3 font-semibold">Date / Time</th>
              <th className="px-4 py-3 font-semibold">Admin Email</th>
              <th className="px-4 py-3 font-semibold">Target Landlord Email</th>
              <th className="px-4 py-3 font-semibold">Action</th>
              <th className="px-4 py-3 font-semibold">Change Summary</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-b-0 align-top">
                <td className="whitespace-nowrap px-4 py-3 text-xs text-text-muted">
                  {formatDateTime(row.created_at)}
                </td>
                <td className="px-4 py-3 text-xs text-text">
                  <span className="block max-w-[220px] truncate" title={row.actor_email ?? undefined}>
                    {row.actor_email ?? 'Unknown admin'}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-text">
                  <span className="block max-w-[220px] truncate" title={row.target_email ?? undefined}>
                    {row.target_email ?? 'Unknown landlord'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <AdminBadge className="border-royal/30 bg-royal/10 text-royal">
                    {row.action}
                  </AdminBadge>
                </td>
                <td className="px-4 py-3 text-xs text-text-muted">
                  <p className="max-w-[420px] break-words">{formatAuditDetails(row.details)}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 lg:hidden">
        {rows.map((row) => (
          <div key={row.id} className={`${cardClass} p-4`}>
            <div className="flex min-w-0 items-center justify-between gap-2">
              <AdminBadge className="border-royal/30 bg-royal/10 text-royal">
                {row.action}
              </AdminBadge>
              <span className="whitespace-nowrap text-[11px] text-text-muted">
                {formatDateTime(row.created_at)}
              </span>
            </div>
            <dl className="mt-3 grid gap-1.5 text-xs">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <dt className="shrink-0 text-text-muted">Admin</dt>
                <dd className="min-w-0 truncate text-right font-medium text-text">
                  {row.actor_email ?? 'Unknown admin'}
                </dd>
              </div>
              <div className="flex min-w-0 items-start justify-between gap-2">
                <dt className="shrink-0 text-text-muted">Target</dt>
                <dd className="min-w-0 truncate text-right font-medium text-text">
                  {row.target_email ?? 'Unknown landlord'}
                </dd>
              </div>
              <div className="flex min-w-0 items-start justify-between gap-2">
                <dt className="shrink-0 text-text-muted">Changes</dt>
                <dd className="min-w-0 break-words text-right text-text-muted">
                  {formatAuditDetails(row.details)}
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Manage landlord modal                                                      */
/* -------------------------------------------------------------------------- */

interface LandlordFormState {
  plan: string
  status: string
  maxUnits: string
  planExpiresAt: string
  ownerPhone: string
  adminNotes: string
}

function formFromRow(row: LandlordRow): LandlordFormState {
  return {
    plan: row.plan || 'free',
    status: row.status || 'active',
    maxUnits:
      row.max_units === null || row.max_units === undefined ? '' : String(row.max_units),
    planExpiresAt: row.plan_expires_at ?? '',
    ownerPhone: row.owner_phone ?? '',
    adminNotes: row.admin_notes ?? '',
  }
}

function InfoItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
        {label}
      </dt>
      <dd className="mt-0.5 min-w-0 truncate text-sm text-text">{value}</dd>
    </div>
  )
}

function ManageLandlordModal({
  target,
  onClose,
  onSaved,
}: {
  target: LandlordRow
  onClose: () => void
  onSaved: (updated: Partial<LandlordRow> & { user_id: string }) => Promise<void>
}) {
  const [form, setForm] = useState<LandlordFormState>(() => formFromRow(target))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const targetUserIdRef = useRef(target.user_id)

  useEffect(() => {
    if (targetUserIdRef.current === target.user_id) {
      return
    }

    targetUserIdRef.current = target.user_id
    setForm(formFromRow(target))
    setError('')
    setSuccess('')
  }, [target])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const normalizedPhone = normalizeKenyaPhone(form.ownerPhone)
  const displayName = target.full_name || target.email || 'Unnamed landlord'

  function updateField<K extends keyof LandlordFormState>(key: K, value: LandlordFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setSuccess('')
    setError('')
  }

  async function handleSave() {
    if (!supabase) {
      setError('Cloud connection is not configured.')
      return
    }

    const maxUnitsRaw = form.maxUnits.trim()
    let maxUnits: number | null = null

    if (maxUnitsRaw !== '') {
      const parsed = Number(maxUnitsRaw)

      if (!Number.isInteger(parsed) || parsed < 0) {
        setError('Max units must be a whole number of 0 or more. Leave it blank for unlimited.')
        return
      }

      maxUnits = parsed
    }

    setSaving(true)
    setError('')
    setSuccess('')

    const { data, error: rpcError } = await supabase.rpc('admin_update_landlord_account', {
      p_target_user_id: target.user_id,
      p_plan: form.plan,
      p_status: form.status,
      p_max_units: maxUnits,
      p_plan_expires_at: form.planExpiresAt || null,
      p_owner_phone: form.ownerPhone.trim() || null,
      p_admin_notes: form.adminNotes.trim() || null,
    })

    setSaving(false)

    if (rpcError) {
      setError(describeRpcError(rpcError, 'the landlord account'))
      return
    }

    const updated = (Array.isArray(data) ? data[0] : data) as Partial<LandlordRow> | null

    setSuccess('Landlord account saved.')
    await onSaved({
      user_id: target.user_id,
      plan: updated?.plan ?? form.plan,
      status: updated?.status ?? form.status,
      max_units: updated ? (updated.max_units ?? null) : maxUnits,
      plan_expires_at: updated ? (updated.plan_expires_at ?? null) : form.planExpiresAt || null,
      owner_phone: updated ? (updated.owner_phone ?? null) : form.ownerPhone.trim() || null,
      admin_notes: updated ? (updated.admin_notes ?? null) : form.adminNotes.trim() || null,
    })
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-text/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close manage landlord dialog"
        onClick={onClose}
        className="absolute inset-0"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-landlord-title"
        className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-lg border border-border bg-surface shadow-elevated sm:rounded-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-royal">
              Manage Account
            </p>
            <h2 id="manage-landlord-title" className="mt-0.5 truncate text-lg font-bold text-text">
              {displayName}
            </h2>
            <p className="mt-0.5 truncate text-xs text-text-muted">{target.email ?? 'No email'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manage landlord dialog"
            className="focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:bg-surface-subtle hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <section aria-label="Account details" className="rounded-md border border-border bg-background p-3 sm:p-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              <InfoItem label="Name" value={displayName} />
              <InfoItem
                label="Email"
                value={
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="truncate">{target.email ?? 'No email'}</span>
                    {target.email ? (
                      <CopyButton value={target.email} label="Copy landlord email" />
                    ) : null}
                  </span>
                }
              />
              <InfoItem
                label="Auth provider"
                value={target.provider === 'google' ? 'Google' : 'Email'}
              />
              <InfoItem
                label="User ID"
                value={
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="truncate font-mono text-[11px]">{target.user_id}</span>
                    <CopyButton value={target.user_id} label="Copy landlord user ID" />
                  </span>
                }
              />
              <InfoItem label="Signed up" value={formatDateTime(target.created_at)} />
              <InfoItem label="Last sign-in" value={formatDateTime(target.last_sign_in_at)} />
              <InfoItem
                label="Properties / Units"
                value={`${formatCount(target.property_count)} / ${formatCount(target.unit_count)}`}
              />
              <InfoItem label="Payments" value={formatCount(target.payment_count)} />
            </dl>
          </section>

          <section aria-label="Editable account settings" className="mt-4">
            <h3 className="text-sm font-bold text-text">Plan and status</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0">
                <span className="text-xs font-medium text-text-muted">Plan</span>
                <select
                  value={form.plan}
                  onChange={(event) => updateField('plan', event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="free">Free</option>
                  <option value="starter">Starter</option>
                  <option value="growth">Growth</option>
                  <option value="custom">Custom</option>
                </select>
              </label>

              <label className="block min-w-0">
                <span className="text-xs font-medium text-text-muted">Status</span>
                <select
                  value={form.status}
                  onChange={(event) => updateField('status', event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="pending">Pending</option>
                  <option value="suspended">Suspended</option>
                </select>
              </label>

              <label className="block min-w-0">
                <span className="text-xs font-medium text-text-muted">Max units</span>
                <input
                  value={form.maxUnits}
                  onChange={(event) =>
                    updateField('maxUnits', event.target.value.replace(/[^0-9]/g, ''))
                  }
                  inputMode="numeric"
                  placeholder="Blank for unlimited"
                  className={`${inputClass} mt-1`}
                />
              </label>

              <label className="block min-w-0">
                <span className="text-xs font-medium text-text-muted">Plan expires on</span>
                <input
                  type="date"
                  value={form.planExpiresAt}
                  onChange={(event) => updateField('planExpiresAt', event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>

              <label className="block min-w-0 sm:col-span-2">
                <span className="text-xs font-medium text-text-muted">Contact phone note</span>
                <input
                  value={form.ownerPhone}
                  onChange={(event) => updateField('ownerPhone', event.target.value)}
                  inputMode="tel"
                  placeholder="07xx xxx xxx"
                  className={`${inputClass} mt-1`}
                />
              </label>

              {form.ownerPhone.trim() !== '' ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2 sm:col-span-2">
                  <a
                    href={`tel:${form.ownerPhone.replace(/[^0-9+]/g, '')}`}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text hover:bg-surface-subtle"
                  >
                    <Phone className="size-3.5 text-royal" aria-hidden="true" />
                    <span className="whitespace-nowrap">Call {form.ownerPhone.trim()}</span>
                  </a>
                  {normalizedPhone ? (
                    <a
                      href={whatsAppHref(
                        normalizedPhone,
                        'Hello, this is KodiFlow platform administration from Keymoney IT Solutions.',
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Chat with this landlord on WhatsApp"
                      title="Chat on WhatsApp"
                      className="focus-ring inline-flex items-center gap-1.5 rounded-md border border-success/30 bg-success-soft px-2.5 py-1.5 text-xs font-medium text-success hover:border-success/60"
                    >
                      <WhatsAppIcon className="size-3.5" />
                      Chat on WhatsApp
                    </a>
                  ) : null}
                </div>
              ) : null}

              <label className="block min-w-0 sm:col-span-2">
                <span className="text-xs font-medium text-text-muted">Admin notes</span>
                <textarea
                  value={form.adminNotes}
                  onChange={(event) => updateField('adminNotes', event.target.value)}
                  rows={3}
                  placeholder="Manual activation reference, payment confirmation, support context"
                  className={`${inputClass} mt-1 resize-y`}
                />
              </label>
            </div>
          </section>

          {error ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{error}</span>
            </p>
          ) : null}

          {success ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-md border border-success/30 bg-success-soft p-3 text-sm text-success"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{success}</span>
            </p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border p-4 sm:flex-row sm:justify-end sm:p-5">
          <button type="button" onClick={onClose} className={`${secondaryButtonClass} w-full sm:w-auto`}>
            Close
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className={`${primaryButtonClass} w-full sm:w-auto`}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="size-4" aria-hidden="true" />
            )}
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
