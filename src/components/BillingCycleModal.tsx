import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { CalendarDays, CircleCheck, X } from 'lucide-react'
import { Button } from './Button'
import { StatusBadge } from './StatusBadge'
import { currentBillingPeriod, useKodi } from '../context/KodiContext'
import { billingPeriodLabel, nextBillingPeriod } from '../lib/billingRollover'
import { formatKes } from '../lib/format'
import type { BillingCycleSummary } from '../types/kodi'

interface BillingCycleModalProps {
  onClose: () => void
}

type RolloverStatus = 'idle' | 'rolling' | 'done'

export function BillingCycleModal({ onClose }: BillingCycleModalProps) {
  const { activeProperty, previewBillingCycle, startNewBillingCycle } = useKodi()
  const [summary] = useState<BillingCycleSummary>(() => previewBillingCycle())
  const [status, setStatus] = useState<RolloverStatus>('idle')
  const [error, setError] = useState('')
  const currentPeriod = currentBillingPeriod()
  const nextPeriod = nextBillingPeriod(currentPeriod)
  const activePeriod = activeProperty.currentBillingPeriod
  const canOfferNext = !activePeriod || activePeriod >= currentPeriod
  const [selectedPeriod, setSelectedPeriod] = useState(currentPeriod)
  const [earlyConfirmed, setEarlyConfirmed] = useState(false)
  const isEarlyRollover = selectedPeriod !== currentPeriod

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && status !== 'rolling') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, status])

  async function handleRollover() {
    setStatus('rolling')
    setError('')

    try {
      await startNewBillingCycle(selectedPeriod)
      setStatus('done')
    } catch (rolloverError) {
      setError(
        rolloverError instanceof Error
          ? rolloverError.message
          : 'Could not close the billing cycle.',
      )
      setStatus('idle')
    }
  }

  const unpaidUnits = summary.units.filter((unit) => unit.arrearsRollingForward > 0)
  const canRollover =
    summary.occupiedUnits > 0 &&
    status !== 'rolling' &&
    (!isEarlyRollover || earlyConfirmed)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close billing cycle dialog"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-background/80"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="billing-cycle-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative max-h-[90vh] w-full max-w-copy overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated"
      >
        <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div className="flex min-w-0 items-center gap-sm">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
              <CalendarDays className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-caption uppercase tracking-wide text-primary">
                Billing cycle rollover
              </p>
              <h2 id="billing-cycle-title" className="mt-xs text-section text-primary">
                Close Month & Roll Over
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={status === 'rolling'}
            aria-label="Close billing cycle dialog"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {status === 'done' ? (
          <div className="mt-md space-y-md">
            <div className="flex flex-col items-center rounded-md border border-success/30 bg-success/10 p-lg text-center">
              <CircleCheck className="size-8 text-success" aria-hidden="true" />
              <p className="mt-sm text-section text-primary">Billing cycle closed</p>
              <p className="mt-xs text-caption text-text-muted">
                {summary.propertyName} rolled into {billingPeriodLabel(selectedPeriod)} with{' '}
                {formatKes(summary.totalArrearsRollingForward)} carried forward across{' '}
                {unpaidUnits.length} {unpaidUnits.length === 1 ? 'unit' : 'units'}.
              </p>
            </div>
            <p className="rounded-sm border border-border bg-background p-sm text-caption text-text-muted">
              Meter baselines now start from the latest verified readings. Previous payments
              remain available in the Full Ledger.
            </p>
            <div className="flex justify-end border-t border-border pt-md">
              <Button onClick={onClose} className="w-full sm:w-auto">
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-md space-y-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div className="min-w-0">
                <p className="text-label text-text">{summary.propertyName}</p>
                <p className="mt-xs text-caption text-text-muted">
                  Review what rolls forward before closing this month.
                </p>
              </div>
              <StatusBadge tone={unpaidUnits.length > 0 ? 'warning' : 'success'}>
                {unpaidUnits.length} with arrears
              </StatusBadge>
            </div>

            <div className="grid gap-sm sm:grid-cols-2">
              <div className="rounded-md border border-border bg-background p-md">
                <p className="text-caption text-text-muted">Occupied units affected</p>
                <p className="mt-xs font-mono text-kpi tabular-nums text-text">
                  {summary.occupiedUnits}
                </p>
              </div>
              <div className="rounded-md border border-accent/40 bg-accent-soft p-md">
                <p className="text-caption text-accent-text">Unpaid arrears rolling forward</p>
                <p className="mt-xs font-mono text-kpi tabular-nums text-accent-text">
                  {formatKes(summary.totalArrearsRollingForward)}
                </p>
              </div>
            </div>

            <fieldset className="rounded-md border border-border bg-background p-md">
              <legend className="px-xs text-caption text-text-muted">
                Roll into period
              </legend>
              <div className="mt-xs grid gap-sm sm:grid-cols-2">
                <label
                  className={`focus-ring flex cursor-pointer items-start gap-sm rounded-md border p-sm ${
                    selectedPeriod === currentPeriod
                      ? 'border-royal/50 bg-royal/5'
                      : 'border-border bg-surface hover:border-royal/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="rollover-period"
                    value={currentPeriod}
                    checked={selectedPeriod === currentPeriod}
                    onChange={() => {
                      setSelectedPeriod(currentPeriod)
                      setEarlyConfirmed(false)
                      setError('')
                    }}
                    className="mt-0.5 accent-[#2563EB]"
                  />
                  <span className="min-w-0">
                    <span className="block text-label text-text">{currentPeriod}</span>
                    <span className="block text-caption font-normal text-text-muted">
                      This month · normal rollover
                    </span>
                  </span>
                </label>
                <label
                  className={`focus-ring flex items-start gap-sm rounded-md border p-sm ${
                    canOfferNext
                      ? 'cursor-pointer'
                      : 'cursor-not-allowed opacity-[var(--opacity-disabled)]'
                  } ${
                    selectedPeriod === nextPeriod
                      ? 'border-royal/50 bg-royal/5'
                      : 'border-border bg-surface hover:border-royal/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="rollover-period"
                    value={nextPeriod}
                    checked={selectedPeriod === nextPeriod}
                    disabled={!canOfferNext}
                    onChange={() => {
                      setSelectedPeriod(nextPeriod)
                      setError('')
                    }}
                    className="mt-0.5 accent-[#2563EB]"
                  />
                  <span className="min-w-0">
                    <span className="block text-label text-text">{nextPeriod}</span>
                    <span className="block text-caption font-normal text-text-muted">
                      Next month · close early
                    </span>
                  </span>
                </label>
              </div>
              {!canOfferNext ? (
                <p className="mt-sm text-caption font-normal text-text-muted">
                  Catch {activePeriod} up to the current month first.
                </p>
              ) : null}
            </fieldset>

            {isEarlyRollover ? (
              <div className="rounded-md border border-royal/30 bg-royal/5 p-md">
                <p className="text-label text-royal">
                  Early rollover into {billingPeriodLabel(nextPeriod)}
                </p>
                <p className="mt-xs text-caption font-normal text-text-muted">
                  This closes the {billingPeriodLabel(currentPeriod)} cycle before the
                  month ends: meter baselines advance and unpaid arrears carry once. The
                  duplicate-period guard still blocks a second rollover for {nextPeriod}.
                </p>
                <label className="mt-sm flex items-start gap-xs text-caption text-text">
                  <input
                    type="checkbox"
                    checked={earlyConfirmed}
                    onChange={(event) => setEarlyConfirmed(event.target.checked)}
                    className="mt-0.5 accent-[#1E3A8A]"
                  />
                  I understand this rolls {summary.propertyName} into {nextPeriod} early.
                </label>
              </div>
            ) : null}

            <div>
              <p className="text-caption uppercase tracking-wide text-text-muted">
                Per-unit balances
              </p>
              <ul className="mt-sm max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
                {summary.units.map((unit) => (
                  <li
                    key={unit.unitId}
                    className="flex items-center justify-between gap-sm p-sm"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-label text-text">
                        Unit {unit.unitNumber} · {unit.tenantName ?? 'Tenant'}
                      </span>
                      <span className="block text-caption text-text-muted">
                        Billed {formatKes(unit.totalBilled)} · Paid{' '}
                        {formatKes(unit.totalPaid)}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-amount ${
                        unit.arrearsRollingForward > 0 ? 'text-danger' : 'text-success'
                      }`}
                    >
                      {unit.arrearsRollingForward > 0
                        ? formatKes(unit.arrearsRollingForward)
                        : 'Settled'}
                    </span>
                  </li>
                ))}
                {summary.units.length === 0 ? (
                  <li className="p-sm text-caption text-text-muted">
                    No occupied units in this building.
                  </li>
                ) : null}
              </ul>
            </div>

            <p className="rounded-sm border border-border bg-background p-sm text-caption text-text-muted">
              Water and electricity baselines advance to the latest readings, current-cycle
              payment totals reset to zero, and all historical payments stay in the Full
              Ledger. This cannot be undone automatically.
            </p>

            {error ? <p className="text-caption text-danger">{error}</p> : null}

            <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                onClick={onClose}
                disabled={status === 'rolling'}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                pressable
                onClick={() => {
                  void handleRollover()
                }}
                disabled={!canRollover}
                className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] sm:w-auto"
              >
                {status === 'rolling'
                  ? 'Rolling over…'
                  : isEarlyRollover
                    ? `Roll Over into ${nextPeriod} (Early)`
                    : 'Roll Over Month'}
              </Button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}
