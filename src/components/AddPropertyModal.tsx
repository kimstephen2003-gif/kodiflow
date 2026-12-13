import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Building2, Plus, X } from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'

interface AddPropertyModalProps {
  onClose: () => void
}

interface BuildingErrors {
  name?: string
  waterRate?: string
  electricityRate?: string
  garbageFee?: string
  form?: string
}

function parseRate(value: string): number | null {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

export function AddPropertyModal({ onClose }: AddPropertyModalProps) {
  const { addProperty, activeWorkspace } = useKodi()
  const [name, setName] = useState('')
  const [location, setLocation] = useState(activeWorkspace.location)
  const [waterRate, setWaterRate] = useState('150')
  const [electricityRate, setElectricityRate] = useState('28')
  const [garbageFee, setGarbageFee] = useState('300')
  const [errors, setErrors] = useState<BuildingErrors>({})

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const canSubmit = Boolean(name.trim())

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: BuildingErrors = {}
    const water = parseRate(waterRate)
    const electricity = parseRate(electricityRate)
    const garbage = parseRate(garbageFee)

    if (!name.trim()) {
      nextErrors.name = 'Building name is required.'
    }

    if (water === null) {
      nextErrors.waterRate = 'Enter a valid water rate (KES per m³).'
    }

    if (electricity === null) {
      nextErrors.electricityRate = 'Enter a valid electricity rate (KES per kWh).'
    }

    if (garbage === null) {
      nextErrors.garbageFee = 'Enter a valid monthly garbage fee.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    try {
      addProperty({
        name,
        location,
        waterRatePerCubicMeter: water ?? 0,
        electricityRatePerKwh: electricity,
        garbageFeeMonthly: garbage ?? 0,
      })
      onClose()
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'Could not add building.',
      })
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close add building modal"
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
        aria-labelledby="add-building-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative max-h-screen w-full max-w-copy overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated"
      >
        <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div className="flex items-center gap-sm">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
              <Building2 className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-caption uppercase tracking-wide text-primary">
                Property portfolio
              </p>
              <h2 id="add-building-title" className="mt-xs text-section text-primary">
                Add Building
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add building modal"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-md space-y-md">
          <div>
            <label htmlFor="building-name" className="text-caption text-text-muted">
              Building Name
            </label>
            <input
              id="building-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setErrors((current) => ({ ...current, name: undefined, form: undefined }))
              }}
              placeholder="e.g. Acacia Heights"
              autoFocus
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'building-name-error' : undefined}
              className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted ${
                errors.name
                  ? 'border-danger hover:border-danger focus-ring-danger'
                  : 'border-border hover:border-secondary/40'
              }`}
            />
            {errors.name ? (
              <p id="building-name-error" className="mt-xs text-caption text-danger">
                {errors.name}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="building-location" className="text-caption text-text-muted">
              Location
            </label>
            <input
              id="building-location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="e.g. Ruiru, Kiambu"
              className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted hover:border-secondary/40"
            />
          </div>

          <div className="grid gap-md sm:grid-cols-3">
            <div>
              <label htmlFor="building-water-rate" className="text-caption text-text-muted">
                Water Rate (KES/m³)
              </label>
              <input
                id="building-water-rate"
                value={waterRate}
                onChange={(event) => {
                  setWaterRate(event.target.value)
                  setErrors((current) => ({
                    ...current,
                    waterRate: undefined,
                    form: undefined,
                  }))
                }}
                inputMode="decimal"
                aria-invalid={Boolean(errors.waterRate)}
                aria-describedby={errors.waterRate ? 'building-water-rate-error' : undefined}
                className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm font-mono text-amount tabular-nums text-text ${
                  errors.waterRate
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              />
              {errors.waterRate ? (
                <p id="building-water-rate-error" className="mt-xs text-caption text-danger">
                  {errors.waterRate}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="building-electricity-rate" className="text-caption text-text-muted">
                Electricity (KES/kWh)
              </label>
              <input
                id="building-electricity-rate"
                value={electricityRate}
                onChange={(event) => {
                  setElectricityRate(event.target.value)
                  setErrors((current) => ({
                    ...current,
                    electricityRate: undefined,
                    form: undefined,
                  }))
                }}
                inputMode="decimal"
                aria-invalid={Boolean(errors.electricityRate)}
                aria-describedby={
                  errors.electricityRate ? 'building-electricity-rate-error' : undefined
                }
                className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm font-mono text-amount tabular-nums text-text ${
                  errors.electricityRate
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              />
              {errors.electricityRate ? (
                <p id="building-electricity-rate-error" className="mt-xs text-caption text-danger">
                  {errors.electricityRate}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="building-garbage-fee" className="text-caption text-text-muted">
                Garbage Fee (KES/mo)
              </label>
              <input
                id="building-garbage-fee"
                value={garbageFee}
                onChange={(event) => {
                  setGarbageFee(event.target.value)
                  setErrors((current) => ({
                    ...current,
                    garbageFee: undefined,
                    form: undefined,
                  }))
                }}
                inputMode="decimal"
                aria-invalid={Boolean(errors.garbageFee)}
                aria-describedby={errors.garbageFee ? 'building-garbage-fee-error' : undefined}
                className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm font-mono text-amount tabular-nums text-text ${
                  errors.garbageFee
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              />
              {errors.garbageFee ? (
                <p id="building-garbage-fee-error" className="mt-xs text-caption text-danger">
                  {errors.garbageFee}
                </p>
              ) : null}
            </div>
          </div>

          <p className="rounded-sm border border-border bg-background p-sm text-caption text-text-muted">
            The new building is added under {activeWorkspace.portfolioName} and becomes the active
            workspace focus.
          </p>

          {errors.form ? <p className="text-caption text-danger">{errors.form}</p> : null}

          <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Building
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  )
}
