import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Building2,
  Camera,
  Check,
  CircleCheck,
  CircleX,
  CloudOff,
  Copy,
  Droplets,
  Gauge,
  House,
  Image,
  KeyRound,
  Lock,
  MapPin,
  RotateCcw,
  Trash2,
  Wrench,
  X,
  Zap,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '../components/Button'
import { Breathing, PopIn } from '../components/AttentionSeekers'
import { MeterCameraModal } from '../components/MeterCameraModal'
import { MeterPhotoLightbox } from '../components/MeterPhotoLightbox'
import { MagneticButton } from '../components/MotionPrimitives'
import { RapidMeterSheetModal } from '../components/RapidMeterSheetModal'
import { SegmentedControl, type SegmentedOption } from '../components/SegmentedControl'
import { StatusBadge } from '../components/StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import { checkRateLimit, rateLimitMessage } from '../lib/security'
import {
  compressImageFile,
  formatCaptureTimestamp,
  isMobileCaptureDevice,
} from '../lib/meterPhoto'
import {
  MAINTENANCE_CATEGORY_LABELS,
  type MeterPhotoSource,
  type Unit,
  type UnitStatus,
  type UtilityType,
} from '../types/kodi'

type FieldTab = 'meters' | 'repairs' | 'units'

const utilityOptions: SegmentedOption<UtilityType>[] = [
  { value: 'water', label: 'Water (m³)', icon: Droplets },
  { value: 'electricity', label: 'Electricity (kWh)', icon: Zap },
]

const tabOptions: { value: FieldTab; label: string; icon: LucideIcon }[] = [
  { value: 'meters', label: 'Meter Sheet', icon: Gauge },
  { value: 'repairs', label: 'Repairs', icon: Wrench },
  { value: 'units', label: 'Occupancy', icon: House },
]

const pillSpring = { type: 'spring', stiffness: 420, damping: 34 } as const

const unitStatusOptions: {
  value: UnitStatus
  label: string
  activeTextClass: string
  activeIndicatorClass: string
}[] = [
  {
    value: 'occupied',
    label: 'Occupied',
    activeTextClass: 'text-success',
    activeIndicatorClass: 'border-success bg-success/10',
  },
  {
    value: 'vacant',
    label: 'Vacant',
    activeTextClass: 'text-text',
    activeIndicatorClass: 'border-text-muted bg-surface-subtle',
  },
  {
    value: 'maintenance',
    label: 'Maintenance',
    activeTextClass: 'text-warning',
    activeIndicatorClass: 'border-warning bg-warning/10',
  },
]

function utilityUnit(utility: UtilityType): string {
  return utility === 'water' ? 'm³' : 'kWh'
}

function parseReading(value: string): number | null {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function MeterCard({
  unit,
  utility,
  rate,
}: {
  unit: Unit
  utility: UtilityType
  rate: number
}) {
  const { submitMeterReading, getMeterPhoto, saveMeterPhoto, removeMeterPhoto } = useKodi()
  const [value, setValue] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [updated, setUpdated] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [processingPhoto, setProcessingPhoto] = useState(false)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const photo = getMeterPhoto(unit.id, utility)

  const unitLabel = utilityUnit(utility)
  const previous =
    utility === 'water' ? unit.waterMeterPrevious : unit.electricityMeterPrevious
  const current = utility === 'water' ? unit.waterMeterCurrent : unit.electricityMeterCurrent
  const parsed = parseReading(value)
  const isBelowPrevious = parsed !== null && parsed < previous
  const isInvalidNumber = value.trim() !== '' && parsed === null
  const isUnchanged = parsed !== null && parsed === current
  const consumption =
    parsed === null
      ? null
      : parsed >= previous
        ? parsed - previous
        : confirmReset
          ? 0
          : null
  const charge = consumption !== null ? consumption * rate : null
  const canSave = parsed !== null && !isUnchanged && (!isBelowPrevious || confirmReset)
  const inputId = `reading-${utility}-${unit.id}`
  const errorId = `${inputId}-error`
  const calculationId = `${inputId}-calculation`
  const utilityLabel = utility === 'water' ? 'Water meter' : 'Electricity meter'

  async function handlePhotoFile(file: File | undefined, source: MeterPhotoSource) {
    if (!file) {
      return
    }

    setPhotoError('')
    setProcessingPhoto(true)

    try {
      const dataUrl = await compressImageFile(file)
      saveMeterPhoto(unit.id, utility, {
        dataUrl,
        capturedAt: new Date().toISOString(),
        source,
      })
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : 'Could not process that photo.',
      )
    } finally {
      setProcessingPhoto(false)
    }
  }

  function handleTakePhoto() {
    setPhotoError('')

    if (isMobileCaptureDevice()) {
      cameraInputRef.current?.click()
      return
    }

    setCameraOpen(true)
  }

  function handleSave() {
    if (parsed === null || !canSave) {
      return
    }

    try {
      submitMeterReading({
        unitId: unit.id,
        utility,
        currentReading: parsed,
        photoVerified: Boolean(photo),
        confirmReset: isBelowPrevious ? confirmReset : undefined,
      })
      setUpdated(true)
      setSaveError('')
      window.setTimeout(() => setUpdated(false), 2000)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save reading.')
    }
  }

  return (
    <article className="pulse-box rounded-md border border-border bg-surface shadow-card">
      <div className="flex items-start justify-between gap-sm border-b border-border p-md">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-xs">
            <span className="rounded-sm bg-primary px-sm py-xs font-mono text-caption text-primary-contrast">
              {unit.unitNumber}
            </span>
            <span className="text-caption text-text-muted">{unit.type}</span>
          </div>
          <p className="mt-xs truncate text-label text-text">
            {unit.tenantName ?? 'Vacant'}
          </p>
        </div>
        {updated || photo ? (
          <StatusBadge tone="success">
            <Check className="size-3" aria-hidden="true" />
            Verified
          </StatusBadge>
        ) : null}
      </div>

      <div className="space-y-md p-md">
        <div className="flex items-center justify-between gap-sm rounded-sm bg-background px-sm py-xs">
          <span className="text-caption text-text-muted">Previous reading</span>
          <span className="shrink-0 text-amount text-text">
            {formatNumber(previous)} {unitLabel}
          </span>
        </div>

        <div>
          <label htmlFor={inputId} className="text-label text-text">
            Current reading
          </label>
          <div className="relative mt-xs">
            <input
              id={inputId}
              value={value}
              onChange={(event) => {
                setValue(event.target.value)
                setConfirmReset(false)
                setUpdated(false)
                setSaveError('')
              }}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              aria-invalid={isBelowPrevious || isInvalidNumber}
              aria-describedby={
                isBelowPrevious || isInvalidNumber ? errorId : calculationId
              }
              className={`focus-ring w-full rounded-sm border bg-background px-sm py-sm pr-xl font-mono text-kpi tabular-nums text-text placeholder:text-text-muted ${
                isBelowPrevious || isInvalidNumber
                  ? 'border-danger hover:border-danger focus-ring-danger'
                  : 'border-border hover:border-secondary/40'
              }`}
            />
            <span className="pointer-events-none absolute right-sm top-1/2 -translate-y-1/2 text-caption text-text-muted">
              {unitLabel}
            </span>
          </div>

          {isBelowPrevious ? (
            <div id={errorId} className="mt-xs space-y-xs">
              <p className="flex items-start gap-xs text-caption text-warning">
                <CircleX className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                Below the previous baseline ({formatNumber(previous)} {unitLabel}). If the meter
                was reset or replaced, confirm below.
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={confirmReset}
                onClick={() => {
                  setConfirmReset((currentValue) => !currentValue)
                  setUpdated(false)
                  setSaveError('')
                }}
                className={`focus-ring flex w-full items-center justify-between gap-sm rounded-sm border px-sm py-xs text-left text-caption ${
                  confirmReset
                    ? 'border-warning bg-warning/10 text-warning'
                    : 'border-border bg-surface text-text-muted hover:border-warning/60 hover:text-text'
                }`}
              >
                <span className="inline-flex items-center gap-xs">
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Confirm Meter Reset / Replacement
                </span>
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-9 items-center rounded-full p-0.5 ${
                    confirmReset ? 'justify-end bg-warning' : 'justify-start bg-border'
                  }`}
                >
                  <span className="size-4 rounded-full bg-surface shadow-card" />
                </span>
              </button>
            </div>
          ) : isInvalidNumber ? (
            <p id={errorId} className="mt-xs text-caption text-danger">
              Enter a valid reading.
            </p>
          ) : null}
        </div>

        <div
          id={calculationId}
          className="grid grid-cols-2 gap-sm rounded-sm bg-background p-sm font-mono text-caption tabular-nums"
        >
          <div>
            <p className="text-text-muted">Consumption</p>
            <p className="mt-xs text-text">
              {consumption !== null ? `${formatNumber(consumption)} ${unitLabel}` : `— ${unitLabel}`}
            </p>
          </div>
          <div>
            <p className="text-text-muted">KES charge</p>
            <p className="mt-xs text-text">{charge !== null ? formatKes(charge) : 'KES 0'}</p>
          </div>
        </div>

        <div className="flex flex-col gap-sm border-t border-border pt-md">
          <div className="grid grid-cols-2 gap-sm">
            <button
              type="button"
              onClick={handleTakePhoto}
              disabled={processingPhoto}
              className="focus-ring inline-flex items-center justify-center gap-xs rounded-md border border-border bg-surface px-sm py-sm text-label text-text-muted hover:border-accent hover:bg-background hover:text-text disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <Camera className="size-4" aria-hidden="true" />
              Take Photo
            </button>
            <button
              type="button"
              onClick={() => {
                setPhotoError('')
                galleryInputRef.current?.click()
              }}
              disabled={processingPhoto}
              className="focus-ring inline-flex items-center justify-center gap-xs rounded-md border border-border bg-surface px-sm py-sm text-label text-text-muted hover:border-accent hover:bg-background hover:text-text disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <Image className="size-4" aria-hidden="true" />
              Gallery / Files
            </button>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label={`Take a photo of the ${utilityLabel.toLowerCase()}`}
            className="hidden"
            onChange={(event) => {
              void handlePhotoFile(event.target.files?.[0], 'camera')
              event.target.value = ''
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            aria-label={`Choose a ${utilityLabel.toLowerCase()} photo from gallery or files`}
            className="hidden"
            onChange={(event) => {
              void handlePhotoFile(event.target.files?.[0], 'gallery')
              event.target.value = ''
            }}
          />

          {processingPhoto ? (
            <p className="text-caption text-text-muted">Compressing photo…</p>
          ) : null}
          {photoError ? <p className="text-caption text-danger">{photoError}</p> : null}

          {photo ? (
            <div className="flex items-center gap-sm rounded-sm border border-border bg-background p-xs">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Zoom meter photo"
                className="focus-ring group relative block size-14 shrink-0 overflow-hidden rounded-sm border border-border"
              >
                <img
                  src={photo.dataUrl}
                  alt={`${utilityLabel} reading proof thumbnail`}
                  className="size-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-0 flex items-center justify-center bg-primary/40 text-primary-contrast opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <ZoomIn className="size-4" />
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-caption text-text">Photo attached</p>
                <p className="truncate font-mono text-caption text-text-muted">
                  {formatCaptureTimestamp(photo.capturedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Inspect meter photo"
                className="focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:border-accent hover:text-text"
              >
                <ZoomIn className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => removeMeterPhoto(unit.id, utility)}
                aria-label="Remove meter photo"
                className="focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:border-danger/60 hover:text-danger"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {saveError ? <p className="text-caption text-danger">{saveError}</p> : null}
          {updated ? (
            <PopIn className="gap-xs text-caption text-success">
              <CircleCheck className="size-3.5" aria-hidden="true" />
              Saved ✓
            </PopIn>
          ) : null}

          <MagneticButton className="w-full">
            <Button
              pressable
              onClick={handleSave}
              disabled={!canSave}
              className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              Save Reading
            </Button>
          </MagneticButton>
        </div>
      </div>

      <AnimatePresence>
        {cameraOpen ? (
          <MeterCameraModal
            key={`meter-camera-${unit.id}-${utility}`}
            title={`Unit ${unit.unitNumber} · ${utility === 'water' ? 'Water meter' : 'Electricity meter'}`}
            onCapture={(dataUrl) => {
              saveMeterPhoto(unit.id, utility, {
                dataUrl,
                capturedAt: new Date().toISOString(),
                source: 'camera',
              })
              setCameraOpen(false)
            }}
            onFallback={() => {
              setCameraOpen(false)
              galleryInputRef.current?.click()
            }}
            onClose={() => setCameraOpen(false)}
          />
        ) : null}
        {photo && lightboxOpen ? (
          <MeterPhotoLightbox
            key={`meter-lightbox-${unit.id}-${utility}`}
            photo={photo}
            title={`Unit ${unit.unitNumber} · ${utility === 'water' ? 'Water' : 'Electricity'}`}
            onClose={() => setLightboxOpen(false)}
          />
        ) : null}
      </AnimatePresence>
    </article>
  )
}

function UtilityInfoCard({
  title,
  description,
  detail,
  tone,
}: {
  title: string
  description: string
  detail?: string
  tone: 'accent' | 'warning'
}) {
  const toneClass =
    tone === 'accent'
      ? 'border-accent/30 bg-accent-soft text-accent-text'
      : 'border-secondary/30 bg-surface-subtle text-secondary'

  return (
    <div className={`pulse-box rounded-md border p-md ${toneClass}`}>
      <div className="flex items-center gap-sm">
        <Zap className="size-4" aria-hidden="true" />
        <h2 className="text-label text-primary">{title}</h2>
      </div>
      <p className="mt-xs break-words text-caption opacity-90">{description}</p>
      {detail ? (
        <p className="mt-sm break-words font-mono text-amount tabular-nums text-text">
          {detail}
        </p>
      ) : null}
    </div>
  )
}

function MetersPanel({
  utility,
  onUtilityChange,
}: {
  utility: UtilityType
  onUtilityChange: (utility: UtilityType) => void
}) {
  const { activeProperty } = useKodi()
  const occupiedUnits = activeProperty.units.filter((unit) => unit.status === 'occupied')
  const electricityMode = activeProperty.electricityBillingMode
  const showMeterCards =
    utility === 'water' || (utility === 'electricity' && electricityMode === 'metered')
  const rate =
    utility === 'water'
      ? activeProperty.waterRatePerCubicMeter
      : activeProperty.electricityRatePerKwh ?? 0

  return (
    <div className="space-y-md">
      <div className="flex justify-center">
        <SegmentedControl<UtilityType>
          ariaLabel="Utility reading type"
          value={utility}
          options={utilityOptions}
          onChange={onUtilityChange}
          layoutId="caretaker-utility-pill"
        />
      </div>

      {utility === 'electricity' && electricityMode === 'direct_token' ? (
        <UtilityInfoCard
          title="Direct KPLC prepaid tokens"
          description="Tenants at this property buy KPLC prepaid tokens directly. No sub-meter entry is required."
          tone="accent"
        />
      ) : null}

      {utility === 'electricity' && electricityMode === 'fixed' ? (
        <UtilityInfoCard
          title="Fixed flat electricity fee"
          description="Electricity is charged at a flat monthly rate per unit. No sub-meter entry is required."
          detail={`${formatKes(activeProperty.fixedElectricityFee ?? 0)}/unit`}
          tone="warning"
        />
      ) : null}

      {showMeterCards ? (
        occupiedUnits.length > 0 ? (
          <div className="space-y-sm">
            {occupiedUnits.map((unit) => (
              <MeterCard
                key={`${unit.id}-${utility}`}
                unit={unit}
                utility={utility}
                rate={rate}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-border bg-surface p-md text-center text-caption text-text-muted shadow-card">
            No occupied units in this building.
          </div>
        )
      ) : null}
    </div>
  )
}

function RepairsQueuePanel() {
  const { activeProperty, maintenanceTickets, updateMaintenanceTicket } = useKodi()
  const [error, setError] = useState('')
  const tickets = maintenanceTickets
    .filter(
      (ticket) => ticket.buildingId === activeProperty.id && ticket.status !== 'resolved',
    )
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

  function handleUpdate(ticketId: string, status: 'in_progress' | 'resolved') {
    setError('')

    try {
      updateMaintenanceTicket(ticketId, { status })
    } catch (updateError) {
      setError(
        updateError instanceof Error ? updateError.message : 'Could not update the ticket.',
      )
    }
  }

  return (
    <div className="rounded-md border border-border bg-surface shadow-card">
      <div className="flex items-center justify-between gap-sm border-b border-border p-md">
        <div>
          <h2 className="text-section text-primary">Open repairs queue</h2>
          <p className="mt-xs text-caption text-text-muted">
            {activeProperty.name} · tenant-reported issues awaiting action.
          </p>
        </div>
        <StatusBadge tone={tickets.length > 0 ? 'warning' : 'success'}>
          {tickets.length} open
        </StatusBadge>
      </div>

      {error ? <p className="px-md pt-sm text-caption text-danger">{error}</p> : null}

      {tickets.length === 0 ? (
        <p className="p-md text-caption text-text-muted">
          No open repair tickets for this building. Resolved tickets stay in the landlord
          audit trail.
        </p>
      ) : (
        <ul>
          {tickets.map((ticket) => (
            <li key={ticket.id} className="border-b border-border p-md last:border-b-0">
              <div className="flex flex-wrap items-start justify-between gap-sm">
                <div className="min-w-0">
                  <p className="text-label text-text">
                    Unit {ticket.unitCode} · {ticket.tenantName}
                  </p>
                  <p className="mt-xs text-caption text-text-muted">
                    {MAINTENANCE_CATEGORY_LABELS[ticket.category]} · reported{' '}
                    {formatDate(ticket.createdAt)}
                  </p>
                </div>
                <StatusBadge tone={ticket.status === 'open' ? 'danger' : 'warning'}>
                  {ticket.status === 'open' ? 'Open' : 'In Progress'}
                </StatusBadge>
              </div>

              <p className="mt-sm text-body text-text">{ticket.description}</p>

              {ticket.photoUrl ? (
                <img
                  src={ticket.photoUrl}
                  alt={`Repair photo for unit ${ticket.unitCode}`}
                  className="mt-sm max-h-32 rounded-sm border border-border object-cover"
                />
              ) : null}

              <div className="mt-sm flex flex-wrap gap-xs">
                {ticket.status === 'open' ? (
                  <Button
                    variant="secondary"
                    onClick={() => handleUpdate(ticket.id, 'in_progress')}
                  >
                    Start Repair
                  </Button>
                ) : null}
                <Button onClick={() => handleUpdate(ticket.id, 'resolved')}>
                  <CircleCheck className="size-3.5" aria-hidden="true" />
                  Mark Resolved
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function UnitsPanel() {
  const { activeProperty, updateUnitStatus } = useKodi()

  return (
    <div className="rounded-md border border-border bg-surface shadow-card">
      <div className="flex items-center justify-between gap-sm border-b border-border p-md">
        <div>
          <h2 className="text-section text-primary">Assigned units</h2>
          <p className="mt-xs text-caption text-text-muted">
            {activeProperty.name} · {activeProperty.units.length} units
          </p>
        </div>
        <StatusBadge tone="accent">
          <Building2 className="size-3" aria-hidden="true" />
          Field access
        </StatusBadge>
      </div>

      <ul>
        {activeProperty.units.map((unit) => (
          <li key={unit.id} className="border-b border-border p-md last:border-b-0">
            <div className="flex items-start justify-between gap-sm">
              <div className="min-w-0">
                <p className="text-label text-text">
                  Unit {unit.unitNumber} · {unit.type}
                </p>
                <p className="mt-xs text-caption text-text-muted">
                  {unit.tenantName ?? 'Vacant'}
                </p>
              </div>
              <span className="rounded-sm bg-background px-sm py-xs font-mono text-caption text-text-muted">
                {unit.status}
              </span>
            </div>

            <div
              className="mt-sm grid grid-cols-3 gap-xs"
              role="group"
              aria-label={`Set status for unit ${unit.unitNumber}`}
            >
              {unitStatusOptions.map((option) => {
                const isActive = unit.status === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => updateUnitStatus(unit.id, option.value)}
                    className={`focus-ring relative rounded-full border px-xs py-xs text-caption ${
                      isActive
                        ? `border-transparent ${option.activeTextClass}`
                        : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text'
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId={`unit-status-${unit.id}`}
                        transition={pillSpring}
                        aria-hidden="true"
                        className={`absolute inset-0 rounded-full border ${option.activeIndicatorClass}`}
                      />
                    ) : null}
                    <span className="relative z-10">{option.label}</span>
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function LandlordUnlockModal({ onClose }: { onClose: () => void }) {
  const { unlockLandlordAccess } = useKodi()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')

  function handleUnlock() {
    const limit = checkRateLimit('landlord-unlock', 5, 60_000)

    if (!limit.allowed) {
      setError(rateLimitMessage(limit))
      setPin('')
      return
    }

    if (unlockLandlordAccess(pin)) {
      onClose()
      return
    }

    setError('Incorrect PIN. Ask the landlord for the 4-digit unlock code.')
    setPin('')
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close landlord unlock dialog"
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
        aria-labelledby="landlord-unlock-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative w-full max-w-mobile rounded-lg border border-border bg-surface p-lg shadow-elevated"
      >
        <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div className="flex items-center gap-sm">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
              <KeyRound className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-caption uppercase tracking-wide text-primary">
                Caretaker access lock
              </p>
              <h2 id="landlord-unlock-title" className="mt-xs text-section text-primary">
                Landlord Unlock
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close landlord unlock dialog"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-md space-y-md">
          <p className="text-body text-text-muted">
            Enter the 4-digit landlord PIN to restore the full dashboard, cashflow KPIs, and
            billing controls.
          </p>
          <div>
            <label htmlFor="landlord-unlock-pin" className="text-caption text-text-muted">
              Landlord PIN
            </label>
            <input
              id="landlord-unlock-pin"
              value={pin}
              onChange={(event) => {
                setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                setError('')
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  handleUnlock()
                }
              }}
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              maxLength={4}
              placeholder="••••"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'landlord-unlock-error' : undefined}
              className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-center font-mono text-kpi tracking-[0.5em] text-text placeholder:text-text-muted ${
                error
                  ? 'border-danger hover:border-danger focus-ring-danger'
                  : 'border-border hover:border-secondary/40'
              }`}
            />
          </div>

          {error ? (
            <p id="landlord-unlock-error" className="text-caption text-danger">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              Stay in Field Mode
            </Button>
            <Button
              onClick={handleUnlock}
              disabled={pin.length !== 4}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <KeyRound className="size-4" aria-hidden="true" />
              Unlock Dashboard
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

function CaretakerGate({ onLandlordUnlock }: { onLandlordUnlock: () => void }) {
  const { activeProperty, caretakerStaff, startCaretakerSession } = useKodi()
  const staff = caretakerStaff.filter(
    (entry) => entry.buildingId === activeProperty.id && entry.isActive,
  )
  const [staffId, setStaffId] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const activeStaffId = staff.some((entry) => entry.id === staffId)
    ? staffId
    : staff[0]?.id ?? null

  useEffect(() => {
    if (cooldown <= 0) {
      return
    }

    const timer = window.setTimeout(() => setCooldown((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (cooldown > 0) {
      setError(`Too many attempts. Try again in ${cooldown}s.`)
      return
    }

    if (staff.length > 0 && !activeStaffId) {
      setError('Select your name from the team list.')
      return
    }

    const limit = checkRateLimit(`caretaker-pin:${activeProperty.id}`, 5, 60_000)

    if (!limit.allowed) {
      const seconds = Math.max(1, Math.ceil(limit.retryAfterMs / 1000))
      setCooldown(seconds)
      setError(`Too many attempts. Try again in ${seconds}s.`)
      setPin('')
      return
    }

    setVerifying(true)

    try {
      // The PIN is checked by verify_caretaker_pin on the server; the client
      // never holds a copy of it.
      if (await startCaretakerSession(staff.length > 0 ? activeStaffId : null, pin)) {
        setPin('')
        setError('')
        return
      }
    } finally {
      setVerifying(false)
    }

    setError(
      staff.length > 0
        ? 'Incorrect PIN for the selected caretaker.'
        : 'Incorrect PIN. Ask the landlord for the caretaker PIN.',
    )
    setPin('')
  }

  return (
    <section className="pulse-box rounded-md border border-border bg-surface p-md shadow-card">
      <div className="flex items-center gap-sm">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
          <Lock className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-caption uppercase tracking-wide text-primary">
            Caretaker field access
          </p>
          <h2 className="mt-xs truncate text-section text-primary">{activeProperty.name}</h2>
          <p className="text-caption text-text-muted">
            Sign in so every field action is attributed to you.
          </p>
        </div>
      </div>

      <form
        onSubmit={(event) => {
          void handleSubmit(event)
        }}
        className="mt-md space-y-md"
      >
        {staff.length > 0 ? (
          <div>
            <p className="text-caption text-text-muted">Who is on duty?</p>
            <div className="mt-xs grid gap-xs">
              {staff.map((entry) => {
                const isActive = activeStaffId === entry.id

                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setStaffId(entry.id)
                      setError('')
                    }}
                    className={`focus-ring flex items-center justify-between gap-sm rounded-md border px-sm py-xs text-left ${
                      isActive
                        ? 'border-primary bg-primary text-primary-contrast'
                        : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-label">{entry.fullName}</span>
                      <span className="block text-caption opacity-80">
                        {entry.phone ?? 'No phone on file'}
                      </span>
                    </span>
                    {isActive ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <p className="rounded-sm border border-border bg-background px-sm py-xs text-caption text-text-muted">
            No named caretakers yet. Enter the landlord PIN to continue; add named staff from the
            landlord dashboard&apos;s Caretaker Team.
          </p>
        )}

        <div>
          <label htmlFor="caretaker-gate-pin" className="text-caption text-text-muted">
            4-digit PIN
          </label>
          <input
            id="caretaker-gate-pin"
            value={pin}
            onChange={(event) => {
              setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
              setError('')
            }}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="••••"
            aria-invalid={Boolean(error)}
            className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-center font-mono text-kpi tracking-[0.5em] text-text placeholder:text-text-muted ${
              error
                ? 'border-danger hover:border-danger focus-ring-danger'
                : 'border-border hover:border-secondary/40'
            }`}
          />
        </div>

        {error ? <p className="text-caption text-danger">{error}</p> : null}

        <Button
          type="submit"
          className="w-full"
          disabled={pin.length !== 4 || verifying}
        >
          <KeyRound className="size-4" aria-hidden="true" />
          {verifying ? 'Verifying…' : 'Start Shift'}
        </Button>

        <button
          type="button"
          onClick={onLandlordUnlock}
          className="focus-ring w-full rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
        >
          Landlord unlock instead
        </button>
      </form>
    </section>
  )
}

export function CaretakerView() {
  const {
    activeWorkspace,
    activeProperty,
    selectProperty,
    user,
    isSyncing,
    syncError,
    activeBuildingId,
    caretakerLocked,
    caretakerSession,
    endCaretakerSession,
  } = useKodi()
  const [tab, setTab] = useState<FieldTab>('meters')
  const [utility, setUtility] = useState<UtilityType>('water')
  const [unlockOpen, setUnlockOpen] = useState(false)
  const [rapidMeterOpen, setRapidMeterOpen] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const needsGate = caretakerLocked && !caretakerSession

  function handleCopyLink() {
    const url = `${window.location.origin}/?caretaker=${activeBuildingId}`

    if (!navigator.clipboard?.writeText) {
      return
    }

    void navigator.clipboard.writeText(url).then(() => {
      setLinkCopied(true)
      window.setTimeout(() => setLinkCopied(false), 2000)
    })
  }

  return (
    <div className="py-0 sm:px-md sm:py-xl">
      <div className="mx-auto flex min-h-[var(--shell-min-height)] w-full max-w-mobile flex-col border-y border-border bg-surface sm:rounded-lg sm:border sm:shadow-elevated">
        <header className="sticky top-[var(--nav-height-condensed)] z-20 rounded-t-none border-b border-border bg-surface p-md sm:rounded-t-lg">
          <div className="flex items-start justify-between gap-sm">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-xs text-caption uppercase tracking-wide text-primary">
                Caretaker field view
                {user ? (
                  <span className="inline-flex items-center gap-xs normal-case tracking-normal text-success">
                    <Breathing>
                      <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                    </Breathing>
                    {isSyncing ? 'Syncing…' : 'Live sync'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-xs normal-case tracking-normal text-text-muted">
                    <CloudOff className="size-3" aria-hidden="true" />
                    Demo Mode · Sign in to save to cloud
                  </span>
                )}
              </p>
              <h1 className="mt-xs truncate text-section text-primary">
                {activeProperty.name}
              </h1>
              <p className="mt-xs flex items-center gap-xs text-caption text-text-muted">
                <MapPin className="size-3" aria-hidden="true" />
                {activeProperty.location}
              </p>
            </div>

            {activeWorkspace.properties.length > 1 ? (
              <label className="shrink-0">
                <span className="sr-only">Switch building</span>
                <select
                  value={activeProperty.id}
                  onChange={(event) => selectProperty(event.target.value)}
                  className="focus-ring max-w-[9rem] rounded-sm border border-border bg-background px-sm py-xs text-caption text-text hover:border-secondary/40"
                >
                  {activeWorkspace.properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-caption text-primary-contrast">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
            )}
          </div>

          <div className="mt-sm flex flex-wrap items-center gap-xs border-t border-border pt-sm">
            <StatusBadge tone="accent">
              <Lock className="size-3" aria-hidden="true" />
              Field mode
            </StatusBadge>
            {caretakerSession ? (
              <StatusBadge tone="success">
                <Check className="size-3" aria-hidden="true" />
                {caretakerSession.fullName} on duty
              </StatusBadge>
            ) : null}
            <button
              type="button"
              onClick={handleCopyLink}
              className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
            >
              {linkCopied ? (
                <Check className="size-3" aria-hidden="true" />
              ) : (
                <Copy className="size-3" aria-hidden="true" />
              )}
              {linkCopied ? 'Link Copied' : 'Copy Caretaker Link'}
            </button>
            <button
              type="button"
              onClick={() => setRapidMeterOpen(true)}
              className="focus-ring inline-flex items-center gap-xs rounded-full border border-accent/50 bg-accent-soft px-sm py-xs text-caption text-accent-text hover:border-accent hover:bg-accent-soft/70"
            >
              <Gauge className="size-3" aria-hidden="true" />
              Rapid Meter Sheet
            </button>
            {caretakerSession ? (
              <button
                type="button"
                onClick={endCaretakerSession}
                className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
              >
                <X className="size-3" aria-hidden="true" />
                End shift
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setUnlockOpen(true)}
              className="focus-ring ml-auto inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:text-accent-text"
            >
              <KeyRound className="size-3" aria-hidden="true" />
              Landlord Unlock
            </button>
          </div>

          {syncError ? (
            <p
              role="alert"
              className="mt-sm rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
            >
              {syncError}
            </p>
          ) : null}
        </header>

        <main className="flex-1 p-md">
          {needsGate ? (
            <CaretakerGate onLandlordUnlock={() => setUnlockOpen(true)} />
          ) : tab === 'meters' ? (
            <MetersPanel utility={utility} onUtilityChange={setUtility} />
          ) : tab === 'repairs' ? (
            <RepairsQueuePanel />
          ) : (
            <UnitsPanel />
          )}
        </main>

        {needsGate ? null : (
          <nav
            aria-label="Caretaker sections"
            className="sticky bottom-0 z-20 grid grid-cols-3 border-t border-border bg-surface sm:rounded-b-lg"
          >
            {tabOptions.map((option) => {
              const Icon = option.icon
              const isActive = tab === option.value

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setTab(option.value)}
                  className={`focus-ring relative flex flex-col items-center gap-xs border-t-2 px-sm py-sm text-caption ${
                    isActive
                      ? 'border-primary bg-accent-soft text-accent-text'
                      : 'border-transparent text-text-muted hover:bg-surface-subtle hover:text-text'
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="caretaker-bottom-nav-indicator"
                      transition={pillSpring}
                      aria-hidden="true"
                      className="absolute inset-x-sm top-0 h-0.5 rounded-full bg-primary"
                    />
                  ) : null}
                  <Icon className="size-5" aria-hidden="true" />
                  {option.label}
                </button>
              )
            })}
          </nav>
        )}
      </div>

      <AnimatePresence>
        {unlockOpen ? (
          <LandlordUnlockModal key="landlord-unlock" onClose={() => setUnlockOpen(false)} />
        ) : null}
        {rapidMeterOpen ? (
          <RapidMeterSheetModal
            key="caretaker-rapid-meter-sheet"
            onClose={() => setRapidMeterOpen(false)}
          />
        ) : null}
      </AnimatePresence>
    </div>
  )
}
