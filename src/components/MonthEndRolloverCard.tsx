import { useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { StatusBadge, type BadgeTone } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { supabase } from '../lib/supabase'
import { formatKes } from '../lib/format'
import { billingPeriodLabel } from '../lib/billingRollover'
import type { MonthEndRolloverResult } from '../types/kodi'

type RolloverPhase = 'idle' | 'confirm' | 'rolling' | 'done'

function timestampLabel(value: string | null): string {
  if (!value) {
    return 'Not yet recorded'
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Not yet recorded'
  }

  return date.toLocaleString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function MonthEndRolloverCard({ className = '' }: { className?: string }) {
  const {
    activeProperty,
    activeUnitBillings,
    billingRollovers,
    previewMonthEndRollover,
    runMonthEndRollover,
  } = useKodi()
  const [phase, setPhase] = useState<RolloverPhase>('idle')
  const [result, setResult] = useState<MonthEndRolloverResult | null>(null)
  const [error, setError] = useState('')
  const preview = previewMonthEndRollover()
  const marker = billingRollovers.find(
    (rollover) => rollover.billingPeriod === preview.targetPeriod,
  )
  const latestRollover = [...billingRollovers].sort((a, b) =>
    b.ranAt.localeCompare(a.ranAt),
  )[0]
  const lastRolloverAt =
    latestRollover?.ranAt ?? activeProperty.billingCycleStartedAt ?? null
  const alreadyRolled = Boolean(marker) || preview.buildingsToRoll === 0
  const isDemo = !supabase
  const rolloverLocked = alreadyRolled || phase === 'rolling' || phase === 'done'
  const badge: { tone: BadgeTone; label: string } = marker
    ? { tone: 'success', label: `Rolled ${billingPeriodLabel(preview.targetPeriod)}` }
    : preview.buildingsToRoll === 0
      ? { tone: 'neutral', label: 'All periods current' }
      : { tone: 'warning', label: 'Rollover pending' }
  const confirmedPeriod = activeProperty.currentBillingPeriod || 'Not set'
  const activeOccupiedUnits = activeUnitBillings.filter(
    (billing) => billing.unit.status === 'occupied',
  ).length

  async function handleRollover() {
    if (rolloverLocked) {
      return
    }

    if (phase !== 'confirm') {
      setPhase('confirm')
      setError('')
      return
    }

    setPhase('rolling')
    setError('')

    try {
      const next = await runMonthEndRollover()
      setResult(next)
      setPhase('done')
    } catch (rolloverError) {
      setError(
        rolloverError instanceof Error
          ? rolloverError.message
          : 'Could not run the month-end rollover.',
      )
      setPhase('idle')
    }
  }

  return (
    <article
      className={`pulse-box rounded-lg border border-border bg-surface shadow-card ${className}`}
    >
      <div className="flex flex-col gap-sm border-b border-border p-md md:flex-row md:items-start md:justify-between">
        <div className="flex items-center gap-sm">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-royal/10 text-royal">
            <CalendarDays className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-label text-text">Month-End Rollover</h2>
            <p className="text-caption font-normal text-text-muted">
              Carry unpaid balances into {billingPeriodLabel(preview.targetPeriod)} once,
              with no double billing.
            </p>
          </div>
        </div>
        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
      </div>

      <div className="space-y-md p-md">
        <dl className="grid gap-sm text-caption sm:grid-cols-3">
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="text-text-muted">Active period</dt>
            <dd className="mt-xs text-amount text-text">{confirmedPeriod}</dd>
          </div>
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="text-text-muted">Rollover period</dt>
            <dd className="mt-xs text-amount text-text">{preview.targetPeriod}</dd>
          </div>
          <div className="rounded-md border border-border bg-background p-sm">
            <dt className="text-text-muted">Last rollover</dt>
            <dd className="mt-xs text-amount text-text">
              {timestampLabel(lastRolloverAt)}
            </dd>
          </div>
        </dl>

        <div className="rounded-md border border-border bg-background p-md">
          <div className="flex flex-wrap items-center justify-between gap-xs">
            <p className="text-caption uppercase tracking-wide text-text-muted">
              Dry-run preview
            </p>
            <span className="text-caption font-normal text-text-muted">
              {preview.buildingsToRoll}{' '}
              {preview.buildingsToRoll === 1 ? 'building' : 'buildings'} behind the
              period
            </span>
          </div>
          <div className="mt-sm grid gap-sm sm:grid-cols-2">
            <div>
              <p className="text-caption text-text-muted">Occupied units</p>
              <p className="mt-xs font-mono text-kpi tabular-nums text-text">
                {activeOccupiedUnits}
              </p>
              <p className="mt-xs text-caption font-normal text-text-muted">
                in {activeProperty.name} · {preview.unitsToRoll} to roll portfolio-wide
              </p>
            </div>
            <div>
              <p className="text-caption text-text-muted">Arrears carrying forward</p>
              <p className="mt-xs font-mono text-kpi tabular-nums text-text">
                {formatKes(preview.totalArrearsCarryingForward)}
              </p>
              <p className="mt-xs text-caption font-normal text-text-muted">
                Unpaid balances, not unit counts
              </p>
            </div>
          </div>
          {preview.totalTenantCredits > 0 ? (
            <p className="mt-sm inline-flex items-center gap-xs rounded-sm border border-success/30 bg-success-soft px-sm py-xs text-caption text-success">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {formatKes(preview.totalTenantCredits)} in tenant credits is preserved as an
              opening credit, not carried as arrears.
            </p>
          ) : null}
          {preview.buildings.length > 0 ? (
            <ul className="mt-sm flex flex-wrap gap-xs">
              {preview.buildings.map((building) => (
                <li
                  key={building.propertyId}
                  className={`rounded-full border px-sm py-xs text-caption font-normal ${
                    building.needsRollover
                      ? 'border-royal/30 bg-surface text-text'
                      : 'border-border bg-surface-subtle text-text-muted'
                  }`}
                >
                  {building.propertyName} · {building.occupiedUnits}{' '}
                  {building.occupiedUnits === 1 ? 'unit' : 'units'}
                  {building.needsRollover
                    ? ` · ${formatKes(building.arrearsCarryingForward)}`
                    : ` · already ${preview.targetPeriod}`}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {marker ? (
          <p className="inline-flex flex-wrap items-center gap-xs rounded-sm border border-success/30 bg-success-soft px-sm py-xs text-caption text-success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            Recorded: {marker.unitsRolled} units ·{' '}
            {formatKes(marker.totalArrearsCarried)} carried ·{' '}
            {timestampLabel(marker.ranAt)}
          </p>
        ) : null}

        {result && phase === 'done' ? (
          <p className="inline-flex flex-wrap items-center gap-xs rounded-sm border border-success/30 bg-success-soft px-sm py-xs text-caption text-success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {result.alreadyRan
              ? `Already rolled for ${result.period}. Nothing was billed twice.`
              : `Rollover complete: ${result.unitsRolled} units, ${formatKes(result.totalArrearsCarried)} carried forward.`}
          </p>
        ) : null}

        {phase === 'confirm' ? (
          <p className="rounded-sm border border-royal/30 bg-royal/5 px-sm py-xs text-caption text-royal">
            Confirming advances every building's period to {preview.targetPeriod}, moves
            meter baselines to the latest readings, and carries the balances above once.
            Press the button again to confirm.
          </p>
        ) : null}

        {error ? (
          <p className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => void handleRollover()}
            disabled={rolloverLocked}
            className="focus-ring inline-flex min-h-11 items-center justify-center gap-sm rounded-md bg-electric px-md py-sm text-label font-semibold text-white shadow-card hover:bg-electric-deep disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            {phase === 'rolling' ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : phase === 'done' || alreadyRolled ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
            {phase === 'rolling'
              ? 'Rolling over…'
              : phase === 'done' || alreadyRolled
                ? 'Rollover Complete'
                : phase === 'confirm'
                  ? 'Confirm Rollover'
                  : 'Run Month-End Rollover'}
          </button>
          <p className="text-caption font-normal text-text-muted">
            {isDemo
              ? 'Demo Mode: this rollover updates local browser state only.'
              : 'Runs as one idempotent record per owner and month.'}
          </p>
        </div>
      </div>
    </article>
  )
}
