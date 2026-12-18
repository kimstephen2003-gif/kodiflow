import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Droplets,
  Loader2,
  PlugZap,
  Receipt,
  Save,
  Scale,
} from 'lucide-react'
import { StatusBadge } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatKes, formatNumber } from '../lib/format'
import {
  buildUtilityReconciliationCsv,
  reconcileUtility,
  type UtilityLossStatus,
} from '../lib/utilityReconciliation'
import type { MasterUtilityBill } from '../types/kodi'

interface MasterBillDraft {
  waterUnits: number
  waterCost: number
  kplcUnits: number
  kplcCost: number
  garbageCost: number
  notes: string
}

const EMPTY_DRAFT: MasterBillDraft = {
  waterUnits: 0,
  waterCost: 0,
  kplcUnits: 0,
  kplcCost: 0,
  garbageCost: 0,
  notes: '',
}

function draftFromSaved(saved: MasterUtilityBill | undefined): MasterBillDraft {
  if (!saved) {
    return EMPTY_DRAFT
  }

  return {
    waterUnits: saved.masterWaterUnits,
    waterCost: saved.masterWaterCost,
    kplcUnits: saved.masterKplcUnits,
    kplcCost: saved.masterKplcCost,
    garbageCost: saved.masterGarbageCost,
    notes: saved.notes,
  }
}

function activePeriodKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function fieldClass(): string {
  return 'mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm text-amount text-text placeholder:text-text-muted focus-ring hover:border-royal/40'
}

function meterStatusNote(status: UtilityLossStatus): string {
  if (status.level === 'leak') {
    return 'Check for leaks, meter calibration, and unbilled common-area load.'
  }

  if (status.level === 'watch') {
    return 'Small gap: review common-area load and meter rounding.'
  }

  if (status.level === 'balanced') {
    return 'Master and sub-meter readings agree within tolerance.'
  }

  return 'Enter the master meter units to compare against tenant sub-meters.'
}

interface MeterReconciliationProps {
  title: string
  icon: typeof Droplets
  unitLabel: string
  masterUnits: number
  billedUnits: number
  varianceUnits: number
  lossPercent: number | null
  status: UtilityLossStatus
}

function MeterReconciliation({
  title,
  icon: Icon,
  unitLabel,
  masterUnits,
  billedUnits,
  varianceUnits,
  lossPercent,
  status,
}: MeterReconciliationProps) {
  return (
    <div className="rounded-md border border-border bg-background p-md">
      <div className="flex flex-wrap items-center justify-between gap-xs">
        <span className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-text-muted">
          <Icon className="size-3.5 text-royal" aria-hidden="true" />
          {title}
        </span>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      <dl className="mt-sm grid grid-cols-2 gap-sm text-caption">
        <div>
          <dt className="text-text-muted">Master</dt>
          <dd className="mt-xs text-amount text-text">
            {formatNumber(masterUnits)} {unitLabel}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Billed to tenants</dt>
          <dd className="mt-xs text-amount text-text">
            {formatNumber(billedUnits)} {unitLabel}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Variance</dt>
          <dd
            className={`mt-xs text-amount ${varianceUnits > 0 ? 'text-danger' : 'text-success'}`}
          >
            {formatNumber(varianceUnits)} {unitLabel}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Loss</dt>
          <dd className="mt-xs text-amount text-text">
            {lossPercent === null ? 'n/a' : `${lossPercent}%`}
          </dd>
        </div>
      </dl>
      <p className="mt-sm text-caption font-normal text-text-muted">
        {meterStatusNote(status)}
      </p>
    </div>
  )
}

export function UtilityReconciliationCard({ className = '' }: { className?: string }) {
  const {
    activeProperty,
    activeUnitBillings,
    getMasterUtilityBill,
    saveMasterUtilityBill,
  } = useKodi()
  const [fallbackPeriod] = useState(activePeriodKey)
  const [periodSelection, setPeriodSelection] = useState<string | null>(null)
  const [edits, setEdits] = useState<Record<string, MasterBillDraft>>({})
  const [saving, setSaving] = useState(false)
  const [savedMessage, setSavedMessage] = useState('')
  const [formError, setFormError] = useState('')
  const currentPeriod = activeProperty.currentBillingPeriod || fallbackPeriod
  const period = periodSelection ?? currentPeriod
  const isCurrentPeriod = period === currentPeriod
  const billKey = `${activeProperty.id}:${period}`
  const savedBill = getMasterUtilityBill(activeProperty.name, period)
  const draft = edits[billKey] ?? draftFromSaved(savedBill)
  const summary = reconcileUtility({
    billings: isCurrentPeriod ? activeUnitBillings : [],
    master: draft,
  })
  const headerStatus: UtilityLossStatus = isCurrentPeriod
    ? summary.overallStatus
    : { level: 'unknown', label: 'Reference only', tone: 'neutral' }
  const hasMasterBill =
    summary.masterUtilityTotal > 0 ||
    summary.master.waterUnits > 0 ||
    summary.master.kplcUnits > 0
  const directToken = activeProperty.electricityBillingMode === 'direct_token'

  function updateDraft(patch: Partial<MasterBillDraft>) {
    const current = edits[billKey] ?? draftFromSaved(savedBill)
    setEdits((previous) => ({ ...previous, [billKey]: { ...current, ...patch } }))
    setSavedMessage('')
    setFormError('')
  }

  async function handleSave() {
    setSaving(true)
    setFormError('')

    try {
      await saveMasterUtilityBill({
        id: savedBill?.id,
        propertyName: activeProperty.name,
        billingPeriod: period,
        masterWaterUnits: draft.waterUnits,
        masterWaterCost: draft.waterCost,
        masterKplcUnits: draft.kplcUnits,
        masterKplcCost: draft.kplcCost,
        masterGarbageCost: draft.garbageCost,
        notes: draft.notes,
      })
      setEdits((previous) => {
        const next = { ...previous }
        delete next[billKey]
        return next
      })
      setSavedMessage(`Master bills saved for ${activeProperty.name} · ${period}.`)
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not save the master bills.',
      )
    } finally {
      setSaving(false)
    }
  }

  function handleExportCsv() {
    const csv = buildUtilityReconciliationCsv(summary, {
      propertyName: activeProperty.name,
      period,
      generatedAt: new Date().toLocaleString('en-KE'),
      tenantTotalsAvailable: isCurrentPeriod,
    })
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    const slug =
      activeProperty.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'building'

    anchor.href = url
    anchor.download = `kodiflow-utility-reconciliation-${slug}-${period}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <article
      className={`pulse-box rounded-lg border border-border bg-surface shadow-card ${className}`}
    >
      <div className="flex flex-col gap-sm border-b border-border p-lg md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-section text-primary">Utility Reconciliation</h2>
          <p className="mt-xs text-label text-text-muted">
            Master building bills against tenant sub-meter billings for{' '}
            {activeProperty.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-xs">
          <StatusBadge tone={headerStatus.tone}>{headerStatus.label}</StatusBadge>
          <button
            type="button"
            onClick={handleExportCsv}
            className="focus-ring inline-flex min-h-9 items-center gap-xs rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text hover:border-royal/60 hover:bg-surface-subtle"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="space-y-lg p-lg">
        <div className="grid gap-lg lg:grid-cols-12">
          <section aria-labelledby="master-bills-heading" className="lg:col-span-5">
            <div className="flex items-center gap-sm">
              <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
                <Receipt className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 id="master-bills-heading" className="text-label text-text">
                  Master building bills
                </h3>
                <p className="text-caption font-normal text-text-muted">
                  Enter what the county, KPLC and garbage contractor billed.
                </p>
              </div>
            </div>

            <div className="mt-md">
              <label htmlFor="utility-period" className="text-caption text-text-muted">
                Billing Period
              </label>
              <input
                id="utility-period"
                type="month"
                value={period}
                onChange={(event) => {
                  setPeriodSelection(event.target.value || currentPeriod)
                  setSavedMessage('')
                  setFormError('')
                }}
                className="mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm text-label text-text focus-ring hover:border-royal/40"
              />
            </div>

            <div className="mt-md grid gap-sm sm:grid-cols-2">
              <div className="rounded-md border border-border bg-background p-sm">
                <p className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-royal">
                  <Droplets className="size-3.5" aria-hidden="true" />
                  Water
                </p>
                <label htmlFor="master-water-units" className="mt-sm block text-caption text-text-muted">
                  County bill (m³)
                </label>
                <input
                  id="master-water-units"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  value={draft.waterUnits}
                  onChange={(event) => updateDraft({ waterUnits: Number(event.target.value) })}
                  className={fieldClass()}
                />
                <label htmlFor="master-water-cost" className="mt-sm block text-caption text-text-muted">
                  Total bill (KES)
                </label>
                <input
                  id="master-water-cost"
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={draft.waterCost}
                  onChange={(event) => updateDraft({ waterCost: Number(event.target.value) })}
                  className={fieldClass()}
                />
              </div>

              <div className="rounded-md border border-border bg-background p-sm">
                <p className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-royal">
                  <PlugZap className="size-3.5" aria-hidden="true" />
                  KPLC
                </p>
                <label htmlFor="master-kplc-units" className="mt-sm block text-caption text-text-muted">
                  KPLC bill (kWh)
                </label>
                <input
                  id="master-kplc-units"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  value={draft.kplcUnits}
                  onChange={(event) => updateDraft({ kplcUnits: Number(event.target.value) })}
                  className={fieldClass()}
                />
                <label htmlFor="master-kplc-cost" className="mt-sm block text-caption text-text-muted">
                  Total bill (KES)
                </label>
                <input
                  id="master-kplc-cost"
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={draft.kplcCost}
                  onChange={(event) => updateDraft({ kplcCost: Number(event.target.value) })}
                  className={fieldClass()}
                />
              </div>

              <div className="rounded-md border border-border bg-background p-sm sm:col-span-2">
                <label htmlFor="master-garbage-cost" className="text-caption text-text-muted">
                  Garbage contractor bill (KES)
                </label>
                <input
                  id="master-garbage-cost"
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={draft.garbageCost}
                  onChange={(event) => updateDraft({ garbageCost: Number(event.target.value) })}
                  className={fieldClass()}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="master-bill-notes" className="text-caption text-text-muted">
                  Notes
                </label>
                <textarea
                  id="master-bill-notes"
                  rows={2}
                  value={draft.notes}
                  onChange={(event) => updateDraft({ notes: event.target.value })}
                  placeholder="Meter numbers, bill references, common-area notes…"
                  className="mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring hover:border-royal/40"
                />
              </div>
            </div>

            <div className="mt-md flex flex-wrap items-center gap-sm">
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || !activeProperty.id}
                className="focus-ring inline-flex min-h-11 items-center justify-center gap-sm rounded-md bg-electric px-md py-sm text-label font-semibold text-white shadow-card hover:bg-electric-deep disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                Save Master Bills
              </button>
              {savedBill ? (
                <span className="inline-flex items-center gap-xs text-caption text-text-muted">
                  <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
                  Saved for this period
                </span>
              ) : null}
            </div>
            {savedMessage ? (
              <p className="mt-sm inline-flex items-start gap-xs text-caption text-success">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {savedMessage}
              </p>
            ) : null}
            {formError ? (
              <p className="mt-sm inline-flex items-start gap-xs text-caption text-danger">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {formError}
              </p>
            ) : null}
          </section>

          <section aria-labelledby="reconciliation-heading" className="lg:col-span-7">
            <div className="flex items-center gap-sm">
              <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
                <Scale className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 id="reconciliation-heading" className="text-label text-text">
                  Leakage & recovery
                </h3>
                <p className="text-caption font-normal text-text-muted">
                  Balanced ≤ 5% · Watch 5% to 12% · Leak / Check Meters &gt; 12%
                </p>
              </div>
            </div>

            {isCurrentPeriod ? (
              <>
                <div className="mt-md grid gap-sm sm:grid-cols-2">
                  <MeterReconciliation
                    title="Water"
                    icon={Droplets}
                    unitLabel="m³"
                    masterUnits={summary.master.waterUnits}
                    billedUnits={summary.billedWaterUnits}
                    varianceUnits={summary.waterVarianceUnits}
                    lossPercent={summary.waterLossPercent}
                    status={summary.waterStatus}
                  />
                  <MeterReconciliation
                    title="KPLC"
                    icon={PlugZap}
                    unitLabel="kWh"
                    masterUnits={summary.master.kplcUnits}
                    billedUnits={summary.billedKplcUnits}
                    varianceUnits={summary.kplcVarianceUnits}
                    lossPercent={summary.kplcLossPercent}
                    status={summary.kplcStatus}
                  />
                </div>

                <div className="mt-sm rounded-md border border-border bg-background p-md">
                  <div className="flex flex-wrap items-center justify-between gap-xs">
                    <p className="text-caption uppercase tracking-wide text-text-muted">
                      KES recovery gap
                    </p>
                    {hasMasterBill ? (
                      <StatusBadge tone={summary.totalRecoveryGap > 0 ? 'danger' : 'success'}>
                        {summary.totalRecoveryGap > 0
                          ? 'Under-recovered'
                          : summary.totalRecoveryGap < 0
                            ? 'Full recovery · surplus'
                            : 'Full recovery'}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">Awaiting master bills</StatusBadge>
                    )}
                  </div>
                  <dl className="mt-sm grid gap-sm text-caption sm:grid-cols-3">
                    <div>
                      <dt className="text-text-muted">Master utility bill</dt>
                      <dd className="mt-xs text-amount text-text">
                        {formatKes(summary.masterUtilityTotal)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">Billed to tenants</dt>
                      <dd className="mt-xs text-amount text-text">
                        {formatKes(summary.billedUtilityTotal)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">
                        {summary.totalRecoveryGap >= 0 ? 'Unrecovered' : 'Surplus'}
                      </dt>
                      <dd
                        className={`mt-xs text-amount ${
                          summary.totalRecoveryGap > 0 ? 'text-danger' : 'text-success'
                        }`}
                      >
                        {formatKes(Math.abs(summary.totalRecoveryGap))}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-sm text-caption font-normal text-text-muted">
                    {!hasMasterBill
                      ? 'Enter the master bills to see whether tenant billings recover them.'
                      : summary.totalRecoveryGap > 0
                        ? 'Unbilled leakage or common-area subsidy: the master bills exceed what tenants were billed.'
                        : 'Full recovery: tenant billings cover the master utility bills.'}
                  </p>
                </div>

                {directToken ? (
                  <p className="mt-sm rounded-sm border border-accent/40 bg-surface-subtle p-sm text-caption font-normal text-text-muted">
                    Tenants buy KPLC tokens directly in this building, so the KPLC
                    recovery gap covers common-area load only.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mt-md rounded-md border border-dashed border-border bg-background p-md text-label text-text-muted">
                Tenant sub-meter totals are only recorded for the current cycle (
                {currentPeriod}). Master bills for other periods are saved for
                reference. Switch back to {currentPeriod} to reconcile.
              </p>
            )}
          </section>
        </div>

        {isCurrentPeriod ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <h3 className="text-label text-text">Tenant sub-meter breakdown</h3>
              <span className="text-caption text-text-muted">
                {summary.occupiedUnits} occupied{' '}
                {summary.occupiedUnits === 1 ? 'unit' : 'units'}
              </span>
            </div>
            <div className="mt-sm overflow-x-auto rounded-md border border-border">
              <table className="w-full min-w-[38rem] border-collapse text-left">
                <thead>
                  <tr className="bg-surface-subtle">
                    {[
                      'Unit',
                      'Tenant',
                      'Water m³',
                      'KPLC kWh',
                      'Water KES',
                      'KPLC KES',
                      'Garbage KES',
                      'Total KES',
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
                  {summary.units.length > 0 ? (
                    summary.units.map((unit) => (
                      <tr key={unit.unitId} className="border-t border-border">
                        <td className="px-sm py-xs text-label text-text">
                          {unit.unitNumber}
                        </td>
                        <td className="px-sm py-xs text-caption text-text-muted">
                          {unit.tenantName}
                        </td>
                        <td className="px-sm py-xs text-amount text-text">
                          {formatNumber(unit.waterUnits)}
                        </td>
                        <td className="px-sm py-xs text-amount text-text">
                          {formatNumber(unit.kplcUnits)}
                        </td>
                        <td className="px-sm py-xs text-amount text-text">
                          {formatKes(unit.waterCost)}
                        </td>
                        <td className="px-sm py-xs text-amount text-text">
                          {formatKes(unit.kplcCost)}
                        </td>
                        <td className="px-sm py-xs text-amount text-text">
                          {formatKes(unit.garbageCost)}
                        </td>
                        <td className="px-sm py-xs text-amount text-text">
                          {formatKes(unit.totalCost)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-t border-border">
                      <td
                        colSpan={8}
                        className="px-sm py-md text-center text-label text-text-muted"
                      >
                        No occupied units with readings in this building.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  )
}
