import { useEffect, useState } from 'react'
import {
  Building2,
  ClipboardList,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  House,
  ImageOff,
  Receipt,
  ShieldCheck,
  Smartphone,
  Wallet,
  Wrench,
} from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'
import {
  backupScopeSlug,
  buildMasterLedgerCsv,
  buildPropertyBackupJson,
  downloadTextFile,
  persistLastBackupAt,
  readLastBackupAt,
  type BackupScopeInfo,
  type PropertyBackupInput,
} from '../lib/propertyBackup'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function standaloneNow(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

function HealthTile({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-md border border-border bg-background p-sm">
      <p className="text-caption uppercase tracking-wide text-text-muted">{label}</p>
      <p className="text-amount mt-xs text-text">{value}</p>
      {hint ? <p className="mt-xs text-caption font-normal text-text-muted">{hint}</p> : null}
    </div>
  )
}

export function DataBackupCard() {
  const {
    activeWorkspace,
    activeProperty,
    activeWorkspaceBillings,
    payments,
    expenses,
    propertyExpenses,
    masterUtilityBills,
    billingRollovers,
    tenancyAgreements,
    moveOutSettlements,
    maintenanceTickets,
    rentalApplications,
    unitPhotos,
    user,
  } = useKodi()
  const [scope, setScope] = useState<'active' | 'all'>('all')
  const [exportError, setExportError] = useState('')
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  )
  const [isStandalone, setIsStandalone] = useState(standaloneNow)
  const backupScopeKey = user?.id ?? 'demo'
  const [lastBackup, setLastBackup] = useState(() => ({
    key: backupScopeKey,
    at: readLastBackupAt(backupScopeKey),
  }))
  const lastBackupAt =
    lastBackup.key === backupScopeKey
      ? lastBackup.at
      : readLastBackupAt(backupScopeKey)

  useEffect(() => {
    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }

    function handleAppInstalled() {
      setInstallPrompt(null)
      setIsStandalone(true)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const scopedProperties =
    scope === 'active' && activeProperty.id
      ? activeWorkspace.properties.filter((property) => property.id === activeProperty.id)
      : activeWorkspace.properties
  const propertyIds = new Set(scopedProperties.map((property) => property.id))
  const units = scopedProperties.flatMap((property) => property.units)
  const unitIds = new Set(units.map((unit) => unit.id))
  const occupiedUnits = units.filter((unit) => unit.status === 'occupied').length
  const vacantUnits = units.filter((unit) => unit.status === 'vacant').length
  const vacantWithoutPhotos = units.filter(
    (unit) =>
      unit.status === 'vacant' &&
      !unitPhotos.some((photo) => photo.unitId === unit.id),
  ).length
  const scopedPayments = payments.filter((payment) => unitIds.has(payment.unitId))
  const scopedExpenseCount =
    expenses.filter((expense) => propertyIds.has(expense.propertyId)).length +
    propertyExpenses.filter(
      (expense) =>
        expense.propertyId === null
          ? scope === 'all'
          : propertyIds.has(expense.propertyId),
    ).length
  const pendingApplications = rentalApplications.filter(
    (application) => application.status === 'pending' && unitIds.has(application.unitId),
  ).length
  const openRepairs = maintenanceTickets.filter(
    (ticket) => ticket.status !== 'resolved' && propertyIds.has(ticket.buildingId),
  ).length
  const scopeInfo: BackupScopeInfo = {
    key: scope === 'active' ? 'property' : 'all',
    label:
      scope === 'active'
        ? (activeProperty.name || 'Active Property')
        : 'All Properties',
    propertyId: scope === 'active' ? activeProperty.id || null : null,
  }

  function buildBackupInput(exportedAt: string): PropertyBackupInput {
    return {
      workspace: {
        id: activeWorkspace.id,
        name: activeWorkspace.name,
        portfolioName: activeWorkspace.portfolioName,
        ownerName: activeWorkspace.ownerName,
        ownerEmail: activeWorkspace.ownerEmail,
        phone: activeWorkspace.phone,
        location: activeWorkspace.location,
        plan: activeWorkspace.plan,
        createdAt: activeWorkspace.createdAt,
      },
      scope: scopeInfo,
      userId: user?.id ?? null,
      exportedAt,
      properties: scopedProperties,
      billings:
        scope === 'active' && activeProperty.id
          ? activeWorkspaceBillings.filter(
              (billing) => billing.property.id === activeProperty.id,
            )
          : activeWorkspaceBillings,
      payments,
      expenses,
      propertyExpenses,
      masterUtilityBills,
      billingRollovers,
      tenancyAgreements,
      moveOutSettlements,
      maintenanceTickets,
      rentalApplications,
      unitPhotos,
    }
  }

  function recordBackup(): void {
    const stamp = new Date().toLocaleString('en-KE')
    persistLastBackupAt(backupScopeKey, stamp)
    setLastBackup({ key: backupScopeKey, at: stamp })
  }

  function handleExportJson() {
    try {
      const exportedAt = new Date().toISOString()
      const input = buildBackupInput(exportedAt)
      const json = JSON.stringify(buildPropertyBackupJson(input), null, 2)
      downloadTextFile(
        json,
        `kodiflow-backup-${backupScopeSlug(scopeInfo)}-${todayKey()}.json`,
        'application/json;charset=utf-8',
      )
      recordBackup()
      setExportError('')
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Could not build the JSON backup.',
      )
    }
  }

  function handleExportCsv() {
    try {
      const input = buildBackupInput(new Date().toISOString())
      downloadTextFile(
        buildMasterLedgerCsv(input),
        `kodiflow-master-ledger-${backupScopeSlug(scopeInfo)}-${todayKey()}.csv`,
        'text/csv;charset=utf-8;',
        true,
      )
      recordBackup()
      setExportError('')
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Could not build the master ledger CSV.',
      )
    }
  }

  async function handleInstall() {
    if (!installPrompt) {
      return
    }

    await installPrompt.prompt()
    const choice = await installPrompt.userChoice

    if (choice.outcome === 'accepted') {
      setInstallPrompt(null)
    }
  }

  return (
    <article className="pulse-box rounded-lg border border-border bg-surface shadow-card">
      <div className="flex flex-col gap-sm border-b border-border p-lg md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-caption uppercase tracking-wide text-royal">Settings</p>
          <h2 className="text-section text-primary">Data Backup &amp; Pre-Launch Health</h2>
          <p className="mt-xs text-label text-text-muted">
            Download a full property ledger before launch, or check what still needs
            attention.
          </p>
        </div>
        <div className="rounded-md border border-border bg-background px-sm py-xs text-caption text-text-muted">
          Last backup:{' '}
          <span className="text-text">{lastBackupAt ?? 'Never downloaded'}</span>
        </div>
      </div>

      <div className="space-y-lg p-lg">
        <div className="grid grid-cols-2 gap-sm md:grid-cols-4">
          <HealthTile
            label="Properties"
            value={String(scopedProperties.length)}
            hint="In the selected scope"
          />
          <HealthTile
            label="Units"
            value={String(units.length)}
            hint={`${units.filter((unit) => unit.status === 'maintenance').length} in maintenance`}
          />
          <HealthTile
            label="Occupied / Vacant"
            value={`${occupiedUnits} / ${vacantUnits}`}
            hint={`${units.length} units total`}
          />
          <HealthTile
            label="Vacant Missing Photos"
            value={String(vacantWithoutPhotos)}
            hint={vacantWithoutPhotos > 0 ? 'Add room photos' : 'All covered'}
          />
          <HealthTile
            label="Payments"
            value={String(scopedPayments.length)}
            hint="Recorded in scope"
          />
          <HealthTile
            label="Expenses"
            value={String(scopedExpenseCount)}
            hint="Ledger and property expenses"
          />
          <HealthTile
            label="Pending Applications"
            value={String(pendingApplications)}
            hint="Awaiting review"
          />
          <HealthTile
            label="Open Repairs"
            value={String(openRepairs)}
            hint="Not yet resolved"
          />
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <span className="text-caption text-text-muted">Scope</span>
          <div
            className="flex rounded-full border border-border bg-background p-xs"
            role="group"
            aria-label="Backup scope"
          >
            {(
              [
                { value: 'active', label: 'Active Property' },
                { value: 'all', label: 'All My Properties' },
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
                      ? 'bg-royal text-royal-contrast'
                      : 'text-text-muted hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid gap-sm sm:grid-cols-2">
          <div className="flex flex-col rounded-md border border-border bg-background p-md">
            <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
              <FileJson className="size-4" aria-hidden="true" />
            </span>
            <h3 className="mt-sm text-label text-text">Complete JSON Backup</h3>
            <p className="mt-xs flex-1 text-caption font-normal text-text-muted">
              Properties, units, payments, expenses, utility bills, rollovers,
              agreements, settlements, repairs, applications and unit photo URLs.
            </p>
            <Button variant="secondary" className="mt-sm" onClick={handleExportJson}>
              <Download className="size-4" aria-hidden="true" />
              Download JSON
            </Button>
          </div>

          <div className="flex flex-col rounded-md border border-border bg-background p-md">
            <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
              <FileSpreadsheet className="size-4" aria-hidden="true" />
            </span>
            <h3 className="mt-sm text-label text-text">Master Ledger CSV</h3>
            <p className="mt-xs flex-1 text-caption font-normal text-text-muted">
              Excel-ready sections for properties, units and balances, payments,
              expenses, utility bills, settlements, repairs and applications.
            </p>
            <Button variant="secondary" className="mt-sm" onClick={handleExportCsv}>
              <Download className="size-4" aria-hidden="true" />
              Download CSV
            </Button>
          </div>
        </div>

        <p className="rounded-sm bg-background p-sm text-caption font-normal text-text-muted">
          Raw image binaries stay in Supabase Storage (<span className="font-mono">unit-photos</span>).
          The JSON archives their metadata and public URLs. Session tokens, passwords,
          API keys and tenant portal PIN hashes are never exported.
        </p>

        {installPrompt && !isStandalone ? (
          <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-border bg-background p-md">
            <div className="flex items-center gap-sm">
              <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
                <Smartphone className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-label text-text">Install KodiFlow App</p>
                <p className="text-caption font-normal text-text-muted">
                  Add KodiFlow to your home screen for a full-screen workspace.
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                void handleInstall()
              }}
            >
              Install
            </Button>
          </div>
        ) : null}

        {exportError ? <p className="text-caption text-danger">{exportError}</p> : null}

        <div className="flex flex-wrap items-center gap-md border-t border-border pt-md text-caption text-text-muted">
          <span className="inline-flex items-center gap-xs">
            <Database className="size-3.5 text-royal" aria-hidden="true" />
            Demo Mode exports from local state only.
          </span>
          <span className="inline-flex items-center gap-xs">
            <ShieldCheck className="size-3.5 text-royal" aria-hidden="true" />
            No credentials in any download.
          </span>
          <span className="inline-flex items-center gap-xs">
            <Building2 className="size-3.5 text-royal" aria-hidden="true" />
            {activeWorkspace.portfolioName}
          </span>
          <span className="inline-flex items-center gap-xs">
            <House className="size-3.5 text-royal" aria-hidden="true" />
            {units.length} units
          </span>
          <span className="inline-flex items-center gap-xs">
            <Wallet className="size-3.5 text-royal" aria-hidden="true" />
            {scopedPayments.length} payments
          </span>
          <span className="inline-flex items-center gap-xs">
            <Receipt className="size-3.5 text-royal" aria-hidden="true" />
            {scopedExpenseCount} expenses
          </span>
          <span className="inline-flex items-center gap-xs">
            <Wrench className="size-3.5 text-royal" aria-hidden="true" />
            {openRepairs} open repairs
          </span>
          <span className="inline-flex items-center gap-xs">
            <ClipboardList className="size-3.5 text-royal" aria-hidden="true" />
            {pendingApplications} pending applications
          </span>
          <span className="inline-flex items-center gap-xs">
            <ImageOff className="size-3.5 text-royal" aria-hidden="true" />
            {vacantWithoutPhotos} units need photos
          </span>
        </div>
      </div>
    </article>
  )
}
