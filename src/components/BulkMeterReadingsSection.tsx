import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Loader2,
  Pencil,
  Save,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react'
import { Button } from './Button'
import { MeterProofLightbox } from './MeterProofLightbox'
import { currentBillingPeriod, useKodi } from '../context/KodiContext'
import { formatKes, formatNumber } from '../lib/format'
import { meterPhotoStoragePath } from '../lib/meterReadings'
import { csvCell, downloadTextFile } from '../lib/propertyBackup'
import { supabase } from '../lib/supabase'
import { compressUnitPhoto } from '../lib/unitPhoto'
import type {
  SaveUnitMeterReadingInput,
  Unit,
  UnitMeterReading,
  UtilityType,
} from '../types/kodi'

const METER_BUCKET = 'meter-photos'
const SPIKE_MULTIPLIER = 2.5

type MeterFilter = 'all' | 'missing' | 'photo' | 'flagged'

interface MeterDraft {
  sheetKey: string
  previous: string
  current: string
  rate: string
  photoUrl: string
  photoStoragePath: string
  notes: string
  overrideNote: string
  dirty: boolean
  savedId: string | null
}

interface ComputedRow {
  unit: Unit
  draft: MeterDraft
  previous: number
  current: number | null
  rate: number
  units: number | null
  charge: number | null
  negative: boolean
  spike: boolean
  saved: UnitMeterReading | undefined
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function parseNumber(value: string): number | null {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

function sortUnits(units: Unit[]): Unit[] {
  return [...units].sort(
    (a, b) =>
      a.floor - b.floor ||
      a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true }),
  )
}

function utilityLabel(utility: UtilityType): string {
  return utility === 'water' ? 'Water' : 'Electricity'
}

function StatusPill({
  tone,
  children,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral'
  children: ReactNode
}) {
  const toneClass = {
    success: 'border-success/40 bg-success-soft text-success',
    warning: 'border-warning/40 bg-warning-soft text-warning',
    danger: 'border-danger/40 bg-danger-soft text-danger',
    neutral: 'border-border bg-background text-text-muted',
  }[tone]

  return (
    <span
      className={`inline-flex items-center gap-xs rounded-full border px-sm py-xs text-caption ${toneClass}`}
    >
      {children}
    </span>
  )
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-background p-sm">
      <p className="text-caption uppercase tracking-wide text-text-muted">{label}</p>
      <p className="text-amount mt-xs text-text">{value}</p>
    </div>
  )
}

export function BulkMeterReadingsSection() {
  const {
    activeWorkspace,
    activeProperty,
    unitMeterReadings,
    saveUnitMeterReadings,
    user,
  } = useKodi()
  const [propertyId, setPropertyId] = useState(activeProperty.id || '')
  const [period, setPeriod] = useState(currentBillingPeriod)
  const [utility, setUtility] = useState<UtilityType>('water')
  const [rateDraft, setRateDraft] = useState<{ key: string; value: string } | null>(null)
  const [readingDate, setReadingDate] = useState(todayKey)
  const [filter, setFilter] = useState<MeterFilter>('all')
  const [drafts, setDrafts] = useState<Record<string, MeterDraft>>({})
  const [syncCharges, setSyncCharges] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [photoBusy, setPhotoBusy] = useState<Record<string, boolean>>({})
  const [baselineEditing, setBaselineEditing] = useState<Record<string, boolean>>({})
  const [lightbox, setLightbox] = useState<{
    url: string
    title: string
    subtitle?: string
  } | null>(null)
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const selectedProperty =
    activeWorkspace.properties.find((property) => property.id === propertyId) ??
    activeProperty
  const propertyRate =
    utility === 'water'
      ? selectedProperty.waterRatePerCubicMeter
      : (selectedProperty.electricityRatePerKwh ?? 0)
  const sheetKey = `${selectedProperty.id}|${period}|${utility}`
  const defaultRate = rateDraft?.key === sheetKey ? rateDraft.value : String(propertyRate)
  const canSync = period === selectedProperty.currentBillingPeriod
  const occupiedUnits = useMemo(
    () => sortUnits(selectedProperty.units.filter((unit) => unit.status === 'occupied')),
    [selectedProperty.units],
  )

  useEffect(() => {
    setDrafts((current) => {
      const next: Record<string, MeterDraft> = {}

      for (const unit of occupiedUnits) {
        const existing = current[unit.id]

        if (existing && existing.sheetKey === sheetKey && existing.dirty) {
          next[unit.id] = existing
          continue
        }

        const saved = unitMeterReadings.find(
          (reading) =>
            reading.unitId === unit.id &&
            reading.billingPeriod === period &&
            reading.utilityType === utility,
        )
        const prior = unitMeterReadings
          .filter(
            (reading) =>
              reading.unitId === unit.id &&
              reading.utilityType === utility &&
              reading.billingPeriod < period,
          )
          .sort((a, b) => b.billingPeriod.localeCompare(a.billingPeriod))[0]
        const baseline =
          utility === 'water' ? unit.waterMeterPrevious : unit.electricityMeterPrevious

        next[unit.id] = {
          sheetKey,
          previous: String(saved?.previousReading ?? prior?.currentReading ?? baseline),
          current: saved ? String(saved.currentReading) : '',
          rate:
            saved?.ratePerUnit !== undefined
              ? String(saved.ratePerUnit)
              : propertyRate > 0
                ? String(propertyRate)
                : '',
          photoUrl: saved?.photoUrl ?? '',
          photoStoragePath: saved?.photoStoragePath ?? '',
          notes: saved?.notes ?? '',
          overrideNote: '',
          dirty: false,
          savedId: saved?.id ?? null,
        }
      }

      return next
    })
  }, [occupiedUnits, period, propertyRate, sheetKey, unitMeterReadings, utility])

  const priorConsumptionByUnit = useMemo(() => {
    const map = new Map<string, number>()

    for (const unit of occupiedUnits) {
      const prior = unitMeterReadings
        .filter(
          (reading) =>
            reading.unitId === unit.id &&
            reading.utilityType === utility &&
            reading.billingPeriod < period,
        )
        .sort((a, b) => b.billingPeriod.localeCompare(a.billingPeriod))[0]
      const fallback =
        utility === 'water'
          ? unit.waterMeterCurrent - unit.waterMeterPrevious
          : unit.electricityMeterCurrent - unit.electricityMeterPrevious

      map.set(unit.id, Math.max(0, prior?.unitsConsumed ?? fallback))
    }

    return map
  }, [occupiedUnits, period, unitMeterReadings, utility])

  const rows = useMemo<ComputedRow[]>(() => {
    return occupiedUnits.flatMap((unit) => {
      const draft = drafts[unit.id]

      if (!draft) {
        return []
      }

      const previous = parseNumber(draft.previous) ?? 0
      const current = parseNumber(draft.current)
      const rate = parseNumber(draft.rate) ?? 0
      const units = current === null ? null : round2(current - previous)
      const charge = units === null ? null : round2(units * rate)
      const negative = units !== null && units < 0
      const prior = priorConsumptionByUnit.get(unit.id) ?? 0
      const spike =
        units !== null && units > 0 && prior > 0 && units > prior * SPIKE_MULTIPLIER
      const saved = unitMeterReadings.find(
        (reading) =>
          reading.unitId === unit.id &&
          reading.billingPeriod === period &&
          reading.utilityType === utility,
      )

      return [
        {
          unit,
          draft,
          previous,
          current,
          rate,
          units,
          charge,
          negative,
          spike,
          saved,
        },
      ]
    })
  }, [drafts, occupiedUnits, period, priorConsumptionByUnit, unitMeterReadings, utility])

  const filteredRows = rows.filter((row) => {
    if (filter === 'missing') {
      return row.current === null
    }

    if (filter === 'photo') {
      return Boolean(row.draft.photoUrl)
    }

    if (filter === 'flagged') {
      return row.negative || row.spike
    }

    return true
  })

  const enteredCount = rows.filter((row) => row.current !== null).length
  const photoCount = rows.filter((row) => Boolean(row.draft.photoUrl)).length
  const totalUnits = rows.reduce(
    (sum, row) => sum + (row.units !== null && row.units >= 0 ? row.units : 0),
    0,
  )
  const totalBilled = rows.reduce(
    (sum, row) =>
      sum + (row.units !== null && row.units >= 0 ? row.units * row.rate : 0),
    0,
  )

  function updateDraft(unitId: string, patch: Partial<MeterDraft>) {
    setDrafts((current) => {
      const draft = current[unitId]

      if (!draft) {
        return current
      }

      return {
        ...current,
        [unitId]: { ...draft, ...patch, dirty: true },
      }
    })
    setRowErrors((current) => {
      if (!current[unitId]) {
        return current
      }

      const next = { ...current }
      delete next[unitId]
      return next
    })
  }

  function applyDefaultRate() {
    setDrafts((current) => {
      const next = { ...current }

      for (const [unitId, draft] of Object.entries(next)) {
        if (draft.rate.trim() === '') {
          next[unitId] = { ...draft, rate: defaultRate, dirty: true }
        }
      }

      return next
    })
  }

  function handleReadingKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    index: number,
  ) {
    if (event.key !== 'Enter' && event.key !== 'ArrowDown') {
      return
    }

    const nextRow = filteredRows[index + 1]

    if (!nextRow) {
      return
    }

    event.preventDefault()
    inputRefs.current[nextRow.unit.id]?.focus()
  }

  async function handlePhotoFile(unitId: string, file: File) {
    setPhotoBusy((current) => ({ ...current, [unitId]: true }))
    setRowErrors((current) => {
      if (!current[unitId]) {
        return current
      }

      const next = { ...current }
      delete next[unitId]
      return next
    })

    try {
      const unit = occupiedUnits.find((candidate) => candidate.id === unitId)

      if (!unit) {
        throw new Error('Unit not found.')
      }

      const compressed = await compressUnitPhoto(file, {
        maxEdge: 1280,
        quality: 0.78,
      })
      const existingPath = drafts[unitId]?.photoStoragePath ?? ''
      let storagePath = ''
      let publicUrl = compressed.dataUrl

      if (supabase && user) {
        storagePath = meterPhotoStoragePath(
          user.id,
          unit.id,
          period,
          utility,
          compressed.extension,
        )
        const { error } = await supabase.storage
          .from(METER_BUCKET)
          .upload(storagePath, compressed.blob, {
            upsert: false,
            contentType: compressed.mimeType,
          })

        if (error) {
          throw new Error(`Photo could not be uploaded: ${error.message}`)
        }

        const { data } = supabase.storage.from(METER_BUCKET).getPublicUrl(storagePath)
        publicUrl = data.publicUrl

        if (existingPath) {
          await supabase.storage.from(METER_BUCKET).remove([existingPath])
        }
      }

      updateDraft(unitId, { photoUrl: publicUrl, photoStoragePath: storagePath })
    } catch (error) {
      setRowErrors((current) => ({
        ...current,
        [unitId]:
          error instanceof Error ? error.message : 'Photo could not be processed.',
      }))
    } finally {
      setPhotoBusy((current) => ({ ...current, [unitId]: false }))
    }
  }

  async function handleRemovePhoto(unitId: string) {
    const draft = drafts[unitId]

    if (!draft) {
      return
    }

    if (draft.photoStoragePath && supabase && user) {
      const { error } = await supabase.storage
        .from(METER_BUCKET)
        .remove([draft.photoStoragePath])

      if (error) {
        setRowErrors((current) => ({
          ...current,
          [unitId]: `Photo could not be deleted: ${error.message}`,
        }))
        return
      }
    }

    updateDraft(unitId, { photoUrl: '', photoStoragePath: '' })
  }

  async function handleSaveAll() {
    const changed = rows.filter(
      (row) => row.draft.dirty || (row.current !== null && !row.saved),
    )
    const errors: Record<string, string> = {}
    const entries: SaveUnitMeterReadingInput[] = []

    for (const row of changed) {
      if (row.current === null) {
        errors[row.unit.id] = 'Enter a new reading.'
        continue
      }

      if (row.current < 0) {
        errors[row.unit.id] = 'The new reading cannot be negative.'
        continue
      }

      if (row.rate < 0) {
        errors[row.unit.id] = 'The rate per unit cannot be negative.'
        continue
      }

      if (row.negative && !row.draft.overrideNote.trim()) {
        errors[row.unit.id] = 'Add a short override note for negative usage.'
        continue
      }

      entries.push({
        id: row.draft.savedId ?? undefined,
        unitId: row.unit.id,
        billingPeriod: period,
        utilityType: utility,
        previousReading: row.previous,
        currentReading: row.current,
        ratePerUnit: row.rate,
        readingDate,
        photoStoragePath: row.draft.photoStoragePath,
        photoUrl: row.draft.photoUrl,
        notes: row.draft.notes,
        overrideNote: row.draft.overrideNote,
      })
    }

    setRowErrors(errors)

    if (Object.keys(errors).length > 0) {
      setSaveError('Fix the flagged rows before saving.')
      return
    }

    if (entries.length === 0) {
      setSaveMessage('No changed readings to save.')
      return
    }

    setSaving(true)
    setSaveError('')
    setSaveMessage('')

    try {
      const result = await saveUnitMeterReadings(entries, {
        syncCharges: syncCharges && canSync,
      })

      setDrafts((current) => {
        const next = { ...current }

        for (const reading of result.saved) {
          const draft = next[reading.unitId]

          if (!draft) {
            continue
          }

          next[reading.unitId] = {
            ...draft,
            previous: String(reading.previousReading),
            current: String(reading.currentReading),
            rate: String(reading.ratePerUnit),
            photoUrl: reading.photoUrl,
            photoStoragePath: reading.photoStoragePath,
            notes: reading.notes,
            overrideNote: '',
            dirty: false,
            savedId: reading.id,
          }
        }

        return next
      })

      if (result.failed.length > 0) {
        const failedErrors: Record<string, string> = {}

        for (const failure of result.failed) {
          failedErrors[failure.unitId] = failure.message
        }

        setRowErrors(failedErrors)
        setSaveError(
          `${result.failed.length} ${
            result.failed.length === 1 ? 'reading' : 'readings'
          } could not be saved. Unsaved inputs were kept.`,
        )
      }

      if (result.saved.length > 0) {
        setSaveMessage(
          `Saved ${result.saved.length} ${
            result.saved.length === 1 ? 'reading' : 'readings'
          }${
            syncCharges && canSync
              ? ` and synced ${result.syncedUnitIds.length} unit ${
                  result.syncedUnitIds.length === 1 ? 'bill' : 'bills'
                }`
              : ''
          }.`,
        )
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Could not save the meter readings.',
      )
    } finally {
      setSaving(false)
    }
  }

  function handleExportCsv() {
    const header = [
      'Unit',
      'Tenant',
      'Previous Reading',
      'New Reading',
      'Units Used',
      'Rate per Unit',
      'Total Charge',
      'Photo Attached',
      'Notes',
      'Status',
    ]
    const lines = rows.map((row) => {
      const status = row.negative
        ? 'Negative usage'
        : row.spike
          ? 'Check spike'
          : row.draft.dirty
            ? 'Unsaved changes'
            : row.saved
              ? 'Saved'
              : 'New'
      return [
        row.unit.unitNumber,
        row.unit.tenantName ?? '',
        row.previous,
        row.current ?? '',
        row.units ?? '',
        row.rate,
        row.charge ?? '',
        row.draft.photoUrl ? 'Yes' : 'No',
        row.draft.overrideNote || row.draft.notes,
        status,
      ]
    })
    const csv = [header, ...lines]
      .map((line) => line.map((cell) => csvCell(cell)).join(','))
      .join('\r\n')
    const slug =
      selectedProperty.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'property'

    downloadTextFile(
      csv,
      `kodiflow-meter-sheet-${slug}-${utility}-${period}.csv`,
      'text/csv;charset=utf-8;',
      true,
    )
  }

  const filterOptions: { value: MeterFilter; label: string }[] = [
    { value: 'all', label: 'All Occupied' },
    { value: 'missing', label: 'Missing Reading' },
    { value: 'photo', label: 'Has Photo' },
    { value: 'flagged', label: 'Flagged' },
  ]

  return (
    <article className="pulse-box rounded-lg border border-border bg-surface shadow-card">
      <div className="flex flex-col gap-sm border-b border-border p-lg md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-caption uppercase tracking-wide text-royal">Billing</p>
          <h2 className="text-section text-primary">Bulk Meter Readings</h2>
          <p className="mt-xs text-label text-text-muted">
            Capture {utilityLabel(utility).toLowerCase()} readings for {selectedProperty.name}{' '}
            with photo proof and one batch save.
          </p>
        </div>
        <Button variant="secondary" onClick={handleExportCsv}>
          <Download className="size-4" aria-hidden="true" />
          Export CSV
        </Button>
      </div>

      <div className="space-y-lg p-lg">
        <div className="grid gap-md sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-caption text-text-muted">
            Billing Period
            <input
              type="month"
              value={period}
              onChange={(event) => setPeriod(event.target.value || currentBillingPeriod())}
              className="focus-ring mt-xs block w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-royal/40"
            />
          </label>

          <label className="text-caption text-text-muted">
            Property
            <select
              value={selectedProperty.id}
              onChange={(event) => setPropertyId(event.target.value)}
              className="focus-ring mt-xs block w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-royal/40"
            >
              {activeWorkspace.properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </select>
          </label>

          <div className="text-caption text-text-muted">
            Utility
            <div
              className="mt-xs flex rounded-full border border-border bg-background p-xs"
              role="group"
              aria-label="Utility type"
            >
              {(['water', 'electricity'] as const).map((option) => {
                const isActive = utility === option

                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setUtility(option)}
                    className={`focus-ring flex-1 rounded-full px-sm py-xs text-caption ${
                      isActive
                        ? 'bg-royal text-royal-contrast'
                        : 'text-text-muted hover:bg-surface-subtle hover:text-text'
                    }`}
                  >
                    {utilityLabel(option)}
                  </button>
                )
              })}
            </div>
          </div>

          <label className="text-caption text-text-muted">
            Reading Date
            <input
              type="date"
              value={readingDate}
              onChange={(event) => setReadingDate(event.target.value || todayKey())}
              className="focus-ring mt-xs block w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-royal/40"
            />
          </label>
        </div>

        <div className="flex flex-col gap-sm rounded-md border border-border bg-background p-md sm:flex-row sm:items-end">
          <label className="flex-1 text-caption text-text-muted">
            Default Rate per Unit (KES)
            <input
              value={defaultRate}
              onChange={(event) =>
                setRateDraft({ key: sheetKey, value: event.target.value })
              }
              inputMode="decimal"
              placeholder="e.g. 150"
              className="focus-ring mt-xs block w-full rounded-sm border border-border bg-surface px-sm py-sm font-mono text-amount tabular-nums text-text placeholder:text-text-muted hover:border-royal/40"
            />
          </label>
          <Button variant="secondary" onClick={applyDefaultRate}>
            Apply Rate to Unset
          </Button>
        </div>

        <div
          className="no-scrollbar flex gap-xs overflow-x-auto pb-xs"
          role="group"
          aria-label="Filter meter rows"
        >
          {filterOptions.map((option) => {
            const isActive = filter === option.value

            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setFilter(option.value)}
                className={`focus-ring shrink-0 rounded-full border px-sm py-xs text-caption ${
                  isActive
                    ? 'border-royal bg-royal text-royal-contrast'
                    : 'border-border bg-background text-text-muted hover:border-royal/40 hover:text-text'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-2 gap-sm md:grid-cols-5">
          <SummaryTile label="Occupied Units" value={String(rows.length)} />
          <SummaryTile label="Entered" value={String(enteredCount)} />
          <SummaryTile label="Photos Attached" value={String(photoCount)} />
          <SummaryTile label="Total Units Used" value={formatNumber(totalUnits)} />
          <SummaryTile label="Total Billed" value={formatKes(totalBilled)} />
        </div>

        <div className="hidden overflow-x-auto rounded-md border border-border lg:block">
          <table className="w-full min-w-[68rem] border-collapse text-left">
            <thead>
              <tr className="bg-surface-subtle">
                {[
                  'Unit / Tenant',
                  'Previous',
                  'New Reading',
                  'Units Used',
                  'Rate',
                  'Charge',
                  'Photo Proof',
                  'Status',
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
              {filteredRows.length === 0 ? (
                <tr className="border-t border-border">
                  <td colSpan={8} className="px-sm py-md text-center text-label text-text-muted">
                    No occupied units match this filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, index) => (
                  <tr key={row.unit.id} className="border-t border-border align-top">
                    <td className="px-sm py-sm">
                      <p className="text-label text-text">Unit {row.unit.unitNumber}</p>
                      <p className="text-caption font-normal text-text-muted">
                        {row.unit.tenantName ?? 'Occupied unit'}
                      </p>
                    </td>
                    <td className="px-sm py-sm">
                      {baselineEditing[row.unit.id] ? (
                        <input
                          value={row.draft.previous}
                          onChange={(event) =>
                            updateDraft(row.unit.id, { previous: event.target.value })
                          }
                          inputMode="decimal"
                          className="focus-ring w-24 rounded-sm border border-border bg-background px-sm py-xs font-mono text-amount tabular-nums text-text"
                        />
                      ) : (
                        <span className="inline-flex items-center gap-xs font-mono text-amount text-text">
                          {formatNumber(row.previous)}
                          <button
                            type="button"
                            onClick={() =>
                              setBaselineEditing((current) => ({
                                ...current,
                                [row.unit.id]: true,
                              }))
                            }
                            aria-label={`Correct baseline for unit ${row.unit.unitNumber}`}
                            className="focus-ring rounded-full border border-border p-xs text-text-muted hover:text-royal"
                          >
                            <Pencil className="size-3" aria-hidden="true" />
                          </button>
                        </span>
                      )}
                    </td>
                    <td className="px-sm py-sm">
                      <input
                        ref={(element) => {
                          inputRefs.current[row.unit.id] = element
                        }}
                        value={row.draft.current}
                        onChange={(event) =>
                          updateDraft(row.unit.id, { current: event.target.value })
                        }
                        onKeyDown={(event) => handleReadingKeyDown(event, index)}
                        inputMode="decimal"
                        placeholder="0"
                        aria-label={`New ${utility} reading for unit ${row.unit.unitNumber}`}
                        className={`focus-ring w-28 rounded-sm border bg-background px-sm py-xs font-mono text-amount tabular-nums text-text placeholder:text-text-muted ${
                          row.negative
                            ? 'border-danger hover:border-danger focus-ring-danger'
                            : 'border-border hover:border-secondary/40'
                        }`}
                      />
                      {row.negative ? (
                        <input
                          value={row.draft.overrideNote}
                          onChange={(event) =>
                            updateDraft(row.unit.id, { overrideNote: event.target.value })
                          }
                          placeholder="Override note (rollover/replacement)"
                          aria-label={`Override note for unit ${row.unit.unitNumber}`}
                          className="focus-ring mt-xs w-48 rounded-sm border border-danger/50 bg-danger-soft px-sm py-xs text-caption text-danger placeholder:text-danger/70"
                        />
                      ) : null}
                    </td>
                    <td className="px-sm py-sm">
                      <span
                        className={`font-mono text-amount tabular-nums ${
                          row.negative ? 'text-danger' : 'text-text'
                        }`}
                      >
                        {row.units === null ? '-' : formatNumber(row.units)}
                      </span>
                    </td>
                    <td className="px-sm py-sm">
                      <input
                        value={row.draft.rate}
                        onChange={(event) =>
                          updateDraft(row.unit.id, { rate: event.target.value })
                        }
                        inputMode="decimal"
                        aria-label={`Rate for unit ${row.unit.unitNumber}`}
                        className="focus-ring w-20 rounded-sm border border-border bg-background px-sm py-xs font-mono text-amount tabular-nums text-text"
                      />
                    </td>
                    <td className="px-sm py-sm font-mono text-amount tabular-nums text-text">
                      {row.charge === null ? '-' : formatKes(row.charge)}
                    </td>
                    <td className="px-sm py-sm">
                      <div className="flex items-center gap-xs">
                        {row.draft.photoUrl ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  url: row.draft.photoUrl,
                                  title: `Unit ${row.unit.unitNumber} · ${utilityLabel(utility)}`,
                                  subtitle: `${period} · ${row.unit.tenantName ?? 'Occupied unit'}`,
                                })
                              }
                              aria-label="View meter photo"
                              className="focus-ring overflow-hidden rounded-sm border border-border"
                            >
                              <img
                                src={row.draft.photoUrl}
                                alt={`Meter proof for unit ${row.unit.unitNumber}`}
                                className="size-10 object-cover"
                              />
                            </button>
                            <label className="focus-ring inline-flex cursor-pointer items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-royal/40 hover:text-royal">
                              <Upload className="size-3.5" aria-hidden="true" />
                              Replace
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="sr-only"
                                onChange={(event) => {
                                  const file = event.target.files?.[0]
                                  event.target.value = ''

                                  if (file) {
                                    void handlePhotoFile(row.unit.id, file)
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => void handleRemovePhoto(row.unit.id)}
                              aria-label="Remove meter photo"
                              className="focus-ring rounded-full border border-border p-xs text-text-muted hover:border-danger/50 hover:text-danger"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </>
                        ) : (
                          <label className="focus-ring inline-flex cursor-pointer items-center gap-xs rounded-full border border-border bg-background px-sm py-xs text-caption text-text-muted hover:border-royal/40 hover:text-royal">
                            {photoBusy[row.unit.id] ? (
                              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Camera className="size-3.5" aria-hidden="true" />
                            )}
                            Upload
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              onChange={(event) => {
                                const file = event.target.files?.[0]
                                event.target.value = ''

                                if (file) {
                                  void handlePhotoFile(row.unit.id, file)
                                }
                              }}
                            />
                          </label>
                        )}
                      </div>
                      {rowErrors[row.unit.id] ? (
                        <p className="mt-xs text-caption text-danger">
                          {rowErrors[row.unit.id]}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-sm py-sm">
                      {row.negative ? (
                        <StatusPill tone="danger">
                          <AlertTriangle className="size-3" aria-hidden="true" />
                          Negative usage
                        </StatusPill>
                      ) : row.spike ? (
                        <StatusPill tone="warning">
                          <AlertTriangle className="size-3" aria-hidden="true" />
                          Check spike
                        </StatusPill>
                      ) : row.draft.dirty ? (
                        <StatusPill tone="warning">Unsaved changes</StatusPill>
                      ) : row.saved ? (
                        <StatusPill tone="success">
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          Saved
                        </StatusPill>
                      ) : (
                        <StatusPill tone="neutral">New</StatusPill>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-sm lg:hidden">
          {filteredRows.length === 0 ? (
            <p className="rounded-md border border-dashed border-border bg-background p-md text-center text-label text-text-muted">
              No occupied units match this filter.
            </p>
          ) : (
            filteredRows.map((row, index) => (
              <article
                key={row.unit.id}
                className="rounded-md border border-border bg-background p-md"
              >
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <p className="text-label text-text">Unit {row.unit.unitNumber}</p>
                    <p className="text-caption font-normal text-text-muted">
                      {row.unit.tenantName ?? 'Occupied unit'}
                    </p>
                  </div>
                  {row.negative ? (
                    <StatusPill tone="danger">Negative usage</StatusPill>
                  ) : row.spike ? (
                    <StatusPill tone="warning">Check spike</StatusPill>
                  ) : row.draft.dirty ? (
                    <StatusPill tone="warning">Unsaved</StatusPill>
                  ) : row.saved ? (
                    <StatusPill tone="success">Saved</StatusPill>
                  ) : (
                    <StatusPill tone="neutral">New</StatusPill>
                  )}
                </div>

                <div className="mt-sm grid grid-cols-2 gap-sm">
                  <div className="text-caption text-text-muted">
                    Previous
                    {baselineEditing[row.unit.id] ? (
                      <input
                        value={row.draft.previous}
                        onChange={(event) =>
                          updateDraft(row.unit.id, { previous: event.target.value })
                        }
                        inputMode="decimal"
                        className="focus-ring mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm font-mono text-amount tabular-nums text-text"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setBaselineEditing((current) => ({
                            ...current,
                            [row.unit.id]: true,
                          }))
                        }
                        className="focus-ring mt-xs flex w-full items-center justify-between gap-xs rounded-sm border border-border bg-surface px-sm py-sm font-mono text-amount text-text"
                      >
                        {formatNumber(row.previous)}
                        <Pencil className="size-3.5 text-text-muted" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <label className="text-caption text-text-muted">
                    New Reading
                    <input
                      ref={(element) => {
                        inputRefs.current[row.unit.id] = element
                      }}
                      value={row.draft.current}
                      onChange={(event) =>
                        updateDraft(row.unit.id, { current: event.target.value })
                      }
                      onKeyDown={(event) => handleReadingKeyDown(event, index)}
                      inputMode="decimal"
                      placeholder="0"
                      className={`focus-ring mt-xs w-full rounded-sm border bg-surface px-sm py-sm font-mono text-amount tabular-nums text-text placeholder:text-text-muted ${
                        row.negative
                          ? 'border-danger focus-ring-danger'
                          : 'border-border'
                      }`}
                    />
                  </label>
                  <label className="text-caption text-text-muted">
                    Rate (KES)
                    <input
                      value={row.draft.rate}
                      onChange={(event) =>
                        updateDraft(row.unit.id, { rate: event.target.value })
                      }
                      inputMode="decimal"
                      className="focus-ring mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm font-mono text-amount tabular-nums text-text"
                    />
                  </label>
                  <div className="text-caption text-text-muted">
                    Units / Charge
                    <p className="mt-xs text-amount text-text">
                      {row.units === null ? '-' : formatNumber(row.units)} /{' '}
                      {row.charge === null ? '-' : formatKes(row.charge)}
                    </p>
                  </div>
                </div>

                {row.negative ? (
                  <input
                    value={row.draft.overrideNote}
                    onChange={(event) =>
                      updateDraft(row.unit.id, { overrideNote: event.target.value })
                    }
                    placeholder="Override note (rollover/replacement)"
                    className="focus-ring mt-sm w-full rounded-sm border border-danger/50 bg-danger-soft px-sm py-sm text-caption text-danger placeholder:text-danger/70"
                  />
                ) : null}

                <div className="mt-sm flex flex-wrap items-center gap-sm border-t border-border pt-sm">
                  {row.draft.photoUrl ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            url: row.draft.photoUrl,
                            title: `Unit ${row.unit.unitNumber} · ${utilityLabel(utility)}`,
                            subtitle: `${period} · ${row.unit.tenantName ?? 'Occupied unit'}`,
                          })
                        }
                        className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted"
                      >
                        <ZoomIn className="size-3.5" aria-hidden="true" />
                        View photo
                      </button>
                      <label className="focus-ring inline-flex cursor-pointer items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-royal/40 hover:text-royal">
                        <Upload className="size-3.5" aria-hidden="true" />
                        Replace
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0]
                            event.target.value = ''

                            if (file) {
                              void handlePhotoFile(row.unit.id, file)
                            }
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleRemovePhoto(row.unit.id)}
                        className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-danger/50 hover:text-danger"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </>
                  ) : (
                    <label className="focus-ring inline-flex cursor-pointer items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted">
                      {photoBusy[row.unit.id] ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="size-3.5" aria-hidden="true" />
                      )}
                      Add photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          event.target.value = ''

                          if (file) {
                            void handlePhotoFile(row.unit.id, file)
                          }
                        }}
                      />
                    </label>
                  )}
                  {rowErrors[row.unit.id] ? (
                    <span className="text-caption text-danger">
                      {rowErrors[row.unit.id]}
                    </span>
                  ) : null}
                </div>
              </article>
            ))
          )}
        </div>

        <p className="rounded-sm bg-background p-sm text-caption font-normal text-text-muted">
          Tip: on a phone, snap the meter in the Camera app first, then pick it from
          Gallery here to avoid a memory spike. Photos are compressed before upload and
          stored under your user id only.
        </p>

        <div className="sticky bottom-0 z-10 -mx-lg -mb-lg border-t border-border bg-surface/95 px-lg py-md backdrop-blur">
          <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <label className="flex items-start gap-sm text-caption text-text-muted">
                <input
                  type="checkbox"
                  checked={syncCharges}
                  disabled={!canSync}
                  onChange={(event) => setSyncCharges(event.target.checked)}
                  className="mt-0.5 size-3.5 shrink-0 accent-royal"
                />
                <span>
                  Sync charges to unit bills for {period}
                  {!canSync ? (
                    <span className="mt-xs block font-normal text-warning">
                      Only the current billing period ({selectedProperty.currentBillingPeriod || 'not set'})
                      can be synced. Saving still records the reading.
                    </span>
                  ) : (
                    <span className="mt-xs block font-normal">
                      Re-saving replaces the same unit&apos;s utility charge instead of adding it again.
                    </span>
                  )}
                </span>
              </label>
              {saveMessage ? (
                <p className="mt-xs inline-flex items-center gap-xs text-caption text-success">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  {saveMessage}
                </p>
              ) : null}
              {saveError ? (
                <p className="mt-xs inline-flex items-start gap-xs text-caption text-danger">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  {saveError}
                </p>
              ) : null}
            </div>
            <Button
              onClick={() => {
                void handleSaveAll()
              }}
              disabled={saving}
              className="w-full shrink-0 sm:w-auto"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              {saving ? 'Saving…' : 'Save All Changed Readings'}
            </Button>
          </div>
        </div>
      </div>

      {lightbox ? (
        <MeterProofLightbox
          url={lightbox.url}
          title={lightbox.title}
          subtitle={lightbox.subtitle}
          onClose={() => setLightbox(null)}
        />
      ) : null}
    </article>
  )
}
