import { useMemo, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, CheckCircle2, Gauge, Save } from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { useKodi } from '../context/KodiContext'
import { formatNumber } from '../lib/format'
import type { Unit } from '../types/kodi'

type ReadingColumn = 'water' | 'electricity'

interface MeterDraft {
  water: string
  electricity: string
}

const EMPTY_DRAFT: MeterDraft = { water: '', electricity: '' }

const WATER_SPIKE_LIMIT = 30
const POWER_SPIKE_LIMIT = 600

function parseReading(value: string): number | null {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function isHighUsage(
  used: number | null,
  priorUsage: number,
  absoluteLimit: number,
): boolean {
  if (used === null || used <= 0) {
    return false
  }

  if (used > absoluteLimit) {
    return true
  }

  return priorUsage > 0 && used > priorUsage * 2.5
}

function sortUnits(units: Unit[]): Unit[] {
  return [...units].sort(
    (a, b) =>
      a.floor - b.floor ||
      a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true }),
  )
}

function readingInputClass(hasError: boolean): string {
  return `focus-ring w-24 rounded-sm border bg-background px-sm py-xs font-mono text-amount tabular-nums text-text placeholder:text-text-muted ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-secondary/40'
  }`
}

function HighUsageBadge() {
  return (
    <span className="mt-xs inline-flex items-center gap-xs rounded-full border border-warning/40 bg-warning/10 px-sm py-xs text-caption text-warning">
      <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
      High Usage — Verify Meter
    </span>
  )
}

export function RapidMeterSheet() {
  const { activeProperty, saveRapidMeterReadings } = useKodi()
  const metered = activeProperty.electricityBillingMode === 'metered'
  const units = useMemo(
    () => sortUnits(activeProperty.units.filter((unit) => unit.status === 'occupied')),
    [activeProperty.units],
  )
  const [drafts, setDrafts] = useState<Record<string, MeterDraft>>({})
  const [error, setError] = useState('')
  const [savedCount, setSavedCount] = useState<number | null>(null)

  const rows = units.map((unit) => {
    const draft = drafts[unit.id] ?? EMPTY_DRAFT
    const waterNew = parseReading(draft.water)
    const electricityNew = metered ? parseReading(draft.electricity) : null
    const waterBelow = waterNew !== null && waterNew < unit.waterMeterPrevious
    const electricityBelow =
      metered && electricityNew !== null && electricityNew < unit.electricityMeterPrevious
    const waterUsed =
      waterNew !== null && !waterBelow ? waterNew - unit.waterMeterPrevious : null
    const electricityUsed =
      electricityNew !== null && !electricityBelow
        ? electricityNew - unit.electricityMeterPrevious
        : null
    const waterSpike = isHighUsage(
      waterUsed,
      Math.max(0, unit.waterMeterCurrent - unit.waterMeterPrevious),
      WATER_SPIKE_LIMIT,
    )
    const electricitySpike = isHighUsage(
      electricityUsed,
      Math.max(0, unit.electricityMeterCurrent - unit.electricityMeterPrevious),
      POWER_SPIKE_LIMIT,
    )
    const hasChange =
      (waterNew !== null && waterNew !== unit.waterMeterCurrent) ||
      (electricityNew !== null && electricityNew !== unit.electricityMeterCurrent)

    return {
      unit,
      waterNew,
      electricityNew,
      waterBelow,
      electricityBelow,
      waterUsed,
      electricityUsed,
      waterSpike,
      electricitySpike,
      hasChange,
    }
  })

  const floorGroups = useMemo(() => {
    const groups = new Map<number, Unit[]>()

    for (const unit of units) {
      const list = groups.get(unit.floor) ?? []
      list.push(unit)
      groups.set(unit.floor, list)
    }

    return [...groups.entries()].sort((a, b) => a[0] - b[0])
  }, [units])

  const changedCount = rows.filter((row) => row.hasChange).length
  const hasBelowError = rows.some((row) => row.waterBelow || row.electricityBelow)
  const spikeCount = rows.filter((row) => row.waterSpike || row.electricitySpike).length
  const columnCount = metered ? 8 : 5

  function updateDraft(unitId: string, column: ReadingColumn, value: string) {
    setSavedCount(null)
    setError('')
    setDrafts((current) => ({
      ...current,
      [unitId]: { ...(current[unitId] ?? EMPTY_DRAFT), [column]: value },
    }))
  }

  function focusNextReading(
    event: KeyboardEvent<HTMLInputElement>,
    column: ReadingColumn,
    unitId: string,
  ) {
    if (event.key !== 'Enter') {
      return
    }

    event.preventDefault()
    const index = units.findIndex((unit) => unit.id === unitId)
    const next = units[index + 1]

    if (!next) {
      return
    }

    const nextInput = document.getElementById(`rapid-${column}-${next.id}`)

    if (nextInput instanceof HTMLInputElement) {
      nextInput.focus()
      nextInput.select()
    }
  }

  function handleSave() {
    setError('')

    const pending = rows.filter((row) => row.hasChange)

    if (pending.length === 0) {
      setError('Enter at least one new reading before saving.')
      return
    }

    if (hasBelowError) {
      setError('Fix readings below the prior meter value before saving.')
      return
    }

    try {
      const saved = saveRapidMeterReadings(
        pending.map((row) => ({
          unitId: row.unit.id,
          water:
            row.waterNew !== null && row.waterNew !== row.unit.waterMeterCurrent
              ? row.waterNew
              : undefined,
          electricity:
            metered &&
            row.electricityNew !== null &&
            row.electricityNew !== row.unit.electricityMeterCurrent
              ? row.electricityNew
              : undefined,
        })),
      )

      setSavedCount(saved)
      setDrafts({})
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'Could not save the readings.',
      )
    }
  }

  if (units.length === 0) {
    return (
      <p className="rounded-md border border-border bg-background p-md text-caption text-text-muted">
        No occupied units in {activeProperty.name}. Readings can only be captured for occupied
        units.
      </p>
    )
  }

  return (
    <div className="space-y-md">
      <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-border bg-background px-md py-sm">
        <p className="text-caption text-text-muted">
          {units.length} occupied {units.length === 1 ? 'unit' : 'units'} · press{' '}
          <kbd className="rounded-sm border border-border bg-surface px-xs font-mono">Enter</kbd>{' '}
          to jump to the next unit down the column.
        </p>
        <div className="flex flex-wrap items-center gap-xs">
          {spikeCount > 0 ? (
            <span className="inline-flex items-center gap-xs rounded-full border border-warning/40 bg-warning/10 px-sm py-xs text-caption text-warning">
              <AlertTriangle className="size-3" aria-hidden="true" />
              {spikeCount} high-usage {spikeCount === 1 ? 'unit' : 'units'} to verify
            </span>
          ) : null}
          {!metered ? (
            <span className="rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted">
              KPLC columns hidden · electricity billed as{' '}
              {activeProperty.electricityBillingMode === 'fixed'
                ? 'a fixed fee'
                : 'direct tokens'}
            </span>
          ) : null}
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full min-w-[64rem] border-collapse text-left">
          <thead>
            <tr className="bg-surface-subtle">
              {[
                'Unit #',
                'Tenant',
                'Prev Water (m³)',
                'New Water (m³)',
                'Water Used',
                ...(metered
                  ? ['Prev KPLC (kWh)', 'New KPLC (kWh)', 'KPLC Used']
                  : []),
              ].map((heading) => (
                <th
                  key={heading}
                  className="px-sm py-sm text-caption uppercase tracking-wide text-text-muted"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          {floorGroups.map(([floor, floorUnits]) => (
            <tbody key={floor}>
              <tr className="border-t border-border bg-accent-soft">
                <th
                  colSpan={columnCount}
                  scope="colgroup"
                  className="px-sm py-xs text-left text-caption uppercase tracking-wide text-accent-text"
                >
                  Floor {floor} · {floorUnits.length}{' '}
                  {floorUnits.length === 1 ? 'unit' : 'units'}
                </th>
              </tr>
              {rows
                .filter((row) => row.unit.floor === floor)
                .map((row) => {
                  const { unit } = row

                  return (
                    <tr key={unit.id} className="border-t border-border align-top">
                      <td className="px-sm py-sm">
                        <p className="text-label text-text">{unit.unitNumber}</p>
                        <p className="text-caption text-text-muted">{unit.type}</p>
                      </td>
                      <td className="px-sm py-sm">
                        <p className="max-w-[10rem] truncate text-label text-text">
                          {unit.tenantName ?? 'Tenant'}
                        </p>
                      </td>
                      <td className="px-sm py-sm font-mono text-amount tabular-nums text-text-muted">
                        {formatNumber(unit.waterMeterPrevious)}
                      </td>
                      <td className="px-sm py-sm">
                        <input
                          id={`rapid-water-${unit.id}`}
                          value={(drafts[unit.id] ?? EMPTY_DRAFT).water}
                          onChange={(event) =>
                            updateDraft(unit.id, 'water', event.target.value)
                          }
                          onKeyDown={(event) =>
                            focusNextReading(event, 'water', unit.id)
                          }
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="0"
                          aria-label={`New water reading for unit ${unit.unitNumber}`}
                          aria-invalid={row.waterBelow}
                          className={readingInputClass(row.waterBelow)}
                        />
                        {row.waterBelow ? (
                          <p className="mt-xs text-caption text-danger">
                            Cannot be less than prior reading
                          </p>
                        ) : null}
                      </td>
                      <td className="px-sm py-sm">
                        <p className="font-mono text-amount tabular-nums text-text">
                          {row.waterUsed === null ? '—' : formatNumber(row.waterUsed)}
                        </p>
                        {row.waterSpike ? <HighUsageBadge /> : null}
                      </td>
                      {metered ? (
                        <>
                          <td className="px-sm py-sm font-mono text-amount tabular-nums text-text-muted">
                            {formatNumber(unit.electricityMeterPrevious)}
                          </td>
                          <td className="px-sm py-sm">
                            <input
                              id={`rapid-electricity-${unit.id}`}
                              value={(drafts[unit.id] ?? EMPTY_DRAFT).electricity}
                              onChange={(event) =>
                                updateDraft(unit.id, 'electricity', event.target.value)
                              }
                              onKeyDown={(event) =>
                                focusNextReading(event, 'electricity', unit.id)
                              }
                              inputMode="decimal"
                              autoComplete="off"
                              placeholder="0"
                              aria-label={`New KPLC reading for unit ${unit.unitNumber}`}
                              aria-invalid={row.electricityBelow}
                              className={readingInputClass(row.electricityBelow)}
                            />
                            {row.electricityBelow ? (
                              <p className="mt-xs text-caption text-danger">
                                Cannot be less than prior reading
                              </p>
                            ) : null}
                          </td>
                          <td className="px-sm py-sm">
                            <p className="font-mono text-amount tabular-nums text-text">
                              {row.electricityUsed === null
                                ? '—'
                                : formatNumber(row.electricityUsed)}
                            </p>
                            {row.electricitySpike ? <HighUsageBadge /> : null}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  )
                })}
            </tbody>
          ))}
        </table>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
        >
          {error}
        </p>
      ) : null}

      {savedCount !== null ? (
        <p className="inline-flex items-center gap-xs rounded-sm border border-success/30 bg-success/10 px-sm py-xs text-caption text-success">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          Saved {savedCount} {savedCount === 1 ? 'unit reading' : 'unit readings'} and logged
          the audit entry.
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:items-center sm:justify-between">
        <p className="text-caption text-text-muted">
          {changedCount} {changedCount === 1 ? 'unit has' : 'units have'} new readings ready to
          save.
        </p>
        <Button
          onClick={handleSave}
          disabled={changedCount === 0 || hasBelowError}
          className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
        >
          <Save className="size-4" aria-hidden="true" />
          Save {changedCount > 0 ? changedCount : ''} Readings
        </Button>
      </div>
    </div>
  )
}

export function RapidMeterSheetModal({ onClose }: { onClose: () => void }) {
  const { activeProperty } = useKodi()

  return (
    <ModalShell
      titleId="rapid-meter-title"
      kicker={`${activeProperty.name} · floor-by-floor field capture`}
      title="Rapid Meter Sheet"
      icon={Gauge}
      onClose={onClose}
      maxWidth="max-w-6xl"
    >
      <div className="mt-md">
        <RapidMeterSheet />
      </div>
    </ModalShell>
  )
}
