import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Building2, Plus, Trash2, X } from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'
import {
  isValidKenyanPhone,
  parseAmountInput,
  sanitizeAmountInput,
  sanitizeDigitsInput,
  sanitizePhoneInput,
} from '../lib/validation'
import {
  KENYAN_BANKS,
  type CustomRecurringCharge,
  type SettlementType,
} from '../types/kodi'

interface AddPropertyModalProps {
  propertyId?: string | null
  onClose: () => void
}

interface BuildingErrors {
  name?: string
  contactPhone?: string
  waterRate?: string
  electricityRate?: string
  garbageFee?: string
  accountOrShortcode?: string
  latePenalty?: string
  form?: string
}

function parseRate(value: string): number | null {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function createChargeId(): string {
  return `charge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function AddPropertyModal({ propertyId, onClose }: AddPropertyModalProps) {
  const { addProperty, updateProperty, activeWorkspace, ownerDisplayName, workspaces } =
    useKodi()
  const existing = propertyId
    ? workspaces
        .flatMap((workspace) => workspace.properties)
        .find((property) => property.id === propertyId)
    : undefined
  const existingWorkspace = existing
    ? workspaces.find((workspace) =>
        workspace.properties.some((property) => property.id === existing.id),
      )
    : undefined
  const isEdit = Boolean(existing)
  const [ownerName, setOwnerName] = useState(
    existingWorkspace?.ownerName || ownerDisplayName,
  )
  const [name, setName] = useState(existing?.name ?? '')
  const [location, setLocation] = useState(existing?.location ?? activeWorkspace.location)
  const [plotOrBuildingNo, setPlotOrBuildingNo] = useState(existing?.plotOrBuildingNo ?? '')
  const [streetOrRoad, setStreetOrRoad] = useState(existing?.streetOrRoad ?? '')
  const [areaOrEstate, setAreaOrEstate] = useState(existing?.areaOrEstate ?? '')
  const [townAndCounty, setTownAndCounty] = useState(existing?.townAndCounty ?? '')
  const [contactPhone, setContactPhone] = useState(existing?.contactPhone ?? '')
  const [waterRate, setWaterRate] = useState(existing ? String(existing.waterRatePerCubicMeter) : '150')
  const [electricityRate, setElectricityRate] = useState(
    existing?.electricityRatePerKwh !== null && existing?.electricityRatePerKwh !== undefined
      ? String(existing.electricityRatePerKwh)
      : '28',
  )
  const [garbageFee, setGarbageFee] = useState(
    existing ? String(existing.garbageFeeMonthly) : '300',
  )
  const [customCharges, setCustomCharges] = useState<CustomRecurringCharge[]>(
    existing?.customRecurringCharges ?? [],
  )
  const [settlementType, setSettlementType] = useState<SettlementType>(
    existing?.settlementType ?? 'paybill',
  )
  const [payingBank, setPayingBank] = useState(existing?.payingBank ?? '')
  const [accountOrShortcode, setAccountOrShortcode] = useState(
    existing?.accountOrShortcode ?? '',
  )
  const [latePenaltyPercent, setLatePenaltyPercent] = useState(
    existing ? String(existing.latePenaltyPercent) : '0',
  )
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

  function updateCharge(id: string, patch: Partial<CustomRecurringCharge>) {
    setCustomCharges((current) =>
      current.map((charge) => (charge.id === id ? { ...charge, ...patch } : charge)),
    )
  }

  function addCharge() {
    setCustomCharges((current) => [...current, { id: createChargeId(), label: '', amount: 0 }])
  }

  function removeCharge(id: string) {
    setCustomCharges((current) => current.filter((charge) => charge.id !== id))
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: BuildingErrors = {}
    const water = parseRate(waterRate)
    const electricity = parseRate(electricityRate)
    const garbage = parseRate(garbageFee)
    const penalty = latePenaltyPercent.trim() === '' ? 0 : Number(latePenaltyPercent)

    if (!name.trim()) {
      nextErrors.name = 'Building name is required.'
    }

    if (contactPhone.trim() && !isValidKenyanPhone(contactPhone)) {
      nextErrors.contactPhone =
        'Enter a valid Kenyan mobile number, e.g. +254712345678 or 0712345678.'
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

    if (accountOrShortcode.trim()) {
      if (settlementType === 'bank') {
        if (!/^\d+$/.test(accountOrShortcode.trim())) {
          nextErrors.accountOrShortcode = 'Bank account numbers must be digits only.'
        }
      } else if (!/^\d{5,7}$/.test(accountOrShortcode.trim())) {
        nextErrors.accountOrShortcode =
          settlementType === 'paybill'
            ? 'Paybill numbers must be 5 to 7 digits.'
            : 'Till numbers must be 5 to 7 digits.'
      }
    }

    if (!Number.isFinite(penalty) || penalty < 0) {
      nextErrors.latePenalty = 'Late penalty must be zero or more.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const cleanCharges = customCharges
      .map((charge) => ({
        ...charge,
        label: charge.label.trim(),
        amount: Number.isFinite(charge.amount) ? Math.max(0, charge.amount) : 0,
      }))
      .filter((charge) => charge.label.length > 0)

    const payload = {
      name,
      ...(isEdit ? { ownerName: ownerName.trim() } : {}),
      location,
      waterRatePerCubicMeter: water ?? 0,
      electricityRatePerKwh: electricity,
      garbageFeeMonthly: garbage ?? 0,
      plotOrBuildingNo,
      streetOrRoad,
      areaOrEstate,
      townAndCounty,
      contactPhone,
      customRecurringCharges: cleanCharges,
      settlementType,
      payingBank,
      accountOrShortcode,
      latePenaltyPercent: Number.isFinite(penalty) ? Math.max(0, penalty) : 0,
    }

    try {
      if (existing) {
        updateProperty({ id: existing.id, ...payload })
      } else {
        addProperty(payload)
      }
      onClose()
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'Could not save building.',
      })
    }
  }

  const inputBase =
    'focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted'
  const inputOk = 'border-border hover:border-secondary/40'

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close building modal"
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
                {isEdit ? 'Edit Building' : 'Add Building'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close building modal"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-md space-y-md">
          {isEdit ? (
            <div>
              <label htmlFor="owner-name" className="text-caption text-text-muted">
                Owner / Company Name
              </label>
              <input
                id="owner-name"
                value={ownerName}
                onChange={(event) => {
                  setOwnerName(event.target.value)
                  setErrors((current) => ({ ...current, form: undefined }))
                }}
                placeholder="e.g. Murera Builders"
                className={`${inputBase} ${inputOk}`}
              />
              <p className="mt-xs text-caption text-text-muted">
                Brands your dashboard heading, portfolio badge, and owner statements.
              </p>
            </div>
          ) : null}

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
              className={`${inputBase} ${
                errors.name ? 'border-danger hover:border-danger focus-ring-danger' : inputOk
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
              Location (summary)
            </label>
            <input
              id="building-location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="e.g. Ruiru, Kiambu"
              className={`${inputBase} ${inputOk}`}
            />
          </div>

          <fieldset className="rounded-md border border-border p-sm">
            <legend className="px-xs text-caption uppercase tracking-wide text-text-muted">
              Physical Address
            </legend>
            <div className="grid gap-md sm:grid-cols-2">
              <div>
                <label htmlFor="building-plot" className="text-caption text-text-muted">
                  Plot / Building No.
                </label>
                <input
                  id="building-plot"
                  value={plotOrBuildingNo}
                  onChange={(event) => setPlotOrBuildingNo(event.target.value)}
                  placeholder="e.g. Plot 142"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>
              <div>
                <label htmlFor="building-street" className="text-caption text-text-muted">
                  Street / Road
                </label>
                <input
                  id="building-street"
                  value={streetOrRoad}
                  onChange={(event) => setStreetOrRoad(event.target.value)}
                  placeholder="e.g. Thika Road"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>
              <div>
                <label htmlFor="building-area" className="text-caption text-text-muted">
                  Area / Estate
                </label>
                <input
                  id="building-area"
                  value={areaOrEstate}
                  onChange={(event) => setAreaOrEstate(event.target.value)}
                  placeholder="e.g. Ruiru"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>
              <div>
                <label htmlFor="building-town" className="text-caption text-text-muted">
                  Town &amp; County
                </label>
                <input
                  id="building-town"
                  value={townAndCounty}
                  onChange={(event) => setTownAndCounty(event.target.value)}
                  placeholder="e.g. Kiambu County"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="building-contact-phone" className="text-caption text-text-muted">
                  Contact Phone
                </label>
                <input
                  id="building-contact-phone"
                  value={contactPhone}
                  onChange={(event) => {
                    setContactPhone(sanitizePhoneInput(event.target.value))
                    setErrors((current) => ({
                      ...current,
                      contactPhone: undefined,
                      form: undefined,
                    }))
                  }}
                  inputMode="tel"
                  placeholder="e.g. +254712345678"
                  aria-invalid={Boolean(errors.contactPhone)}
                  aria-describedby={
                    errors.contactPhone ? 'building-contact-phone-error' : undefined
                  }
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.contactPhone
                      ? 'border-danger hover:border-danger focus-ring-danger'
                      : inputOk
                  }`}
                />
                {errors.contactPhone ? (
                  <p id="building-contact-phone-error" className="mt-xs text-caption text-danger">
                    {errors.contactPhone}
                  </p>
                ) : null}
              </div>
            </div>
          </fieldset>

          <div className="grid gap-md sm:grid-cols-3">
            <div>
              <label htmlFor="building-water-rate" className="text-caption text-text-muted">
                Water Rate (KES/m³)
              </label>
              <input
                id="building-water-rate"
                value={waterRate}
                onChange={(event) => {
                  setWaterRate(sanitizeAmountInput(event.target.value))
                  setErrors((current) => ({ ...current, waterRate: undefined, form: undefined }))
                }}
                inputMode="decimal"
                aria-invalid={Boolean(errors.waterRate)}
                aria-describedby={errors.waterRate ? 'building-water-rate-error' : undefined}
                className={`${inputBase} font-mono text-amount tabular-nums ${
                  errors.waterRate
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : inputOk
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
                  setElectricityRate(sanitizeAmountInput(event.target.value))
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
                className={`${inputBase} font-mono text-amount tabular-nums ${
                  errors.electricityRate
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : inputOk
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
                  setGarbageFee(sanitizeAmountInput(event.target.value))
                  setErrors((current) => ({ ...current, garbageFee: undefined, form: undefined }))
                }}
                inputMode="decimal"
                aria-invalid={Boolean(errors.garbageFee)}
                aria-describedby={errors.garbageFee ? 'building-garbage-fee-error' : undefined}
                className={`${inputBase} font-mono text-amount tabular-nums ${
                  errors.garbageFee
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : inputOk
                }`}
              />
              {errors.garbageFee ? (
                <p id="building-garbage-fee-error" className="mt-xs text-caption text-danger">
                  {errors.garbageFee}
                </p>
              ) : null}
            </div>
          </div>

          <fieldset className="rounded-md border border-border p-sm">
            <legend className="px-xs text-caption uppercase tracking-wide text-text-muted">
              Custom Recurring Monthly Charges
            </legend>
            <p className="mb-sm text-caption text-text-muted">
              Added automatically every month alongside Base Rent and Garbage.
            </p>
            <div className="space-y-sm">
              {customCharges.length === 0 ? (
                <p className="text-caption text-text-muted">No custom charges yet.</p>
              ) : (
                customCharges.map((charge) => (
                  <div key={charge.id} className="flex items-end gap-sm">
                    <div className="flex-1">
                      <label
                        htmlFor={`charge-label-${charge.id}`}
                        className="text-caption text-text-muted"
                      >
                        Label
                      </label>
                      <input
                        id={`charge-label-${charge.id}`}
                        value={charge.label}
                        onChange={(event) =>
                          updateCharge(charge.id, { label: event.target.value })
                        }
                        placeholder="e.g. Security"
                        className={`${inputBase} ${inputOk}`}
                      />
                    </div>
                    <div className="w-32">
                      <label
                        htmlFor={`charge-amount-${charge.id}`}
                        className="text-caption text-text-muted"
                      >
                        KES/mo
                      </label>
                      <input
                        id={`charge-amount-${charge.id}`}
                        value={charge.amount === 0 ? '' : String(charge.amount)}
                        onChange={(event) =>
                          updateCharge(charge.id, {
                            amount:
                              parseAmountInput(sanitizeAmountInput(event.target.value)) ?? 0,
                          })
                        }
                        inputMode="decimal"
                        placeholder="0"
                        className={`${inputBase} font-mono tabular-nums ${inputOk}`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCharge(charge.id)}
                      aria-label={`Remove ${charge.label || 'charge'}`}
                      className="focus-ring mb-px inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border text-text-muted hover:border-danger/50 hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <button
              type="button"
              onClick={addCharge}
              className="focus-ring mt-sm inline-flex items-center gap-xs rounded-md border border-dashed border-border px-sm py-xs text-caption text-text-muted hover:border-secondary/40 hover:text-text"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add charge
            </button>
          </fieldset>

          <fieldset className="rounded-md border border-border p-sm">
            <legend className="px-xs text-caption uppercase tracking-wide text-text-muted">
              Settlement Settings
            </legend>
            <div className="grid gap-md sm:grid-cols-2">
              <div>
                <label htmlFor="building-settlement-type" className="text-caption text-text-muted">
                  Settlement Type
                </label>
                <select
                  id="building-settlement-type"
                  value={settlementType}
                  onChange={(event) => {
                    const nextType = event.target.value as SettlementType
                    setSettlementType(nextType)
                    if (nextType !== 'bank') {
                      setPayingBank('')
                    }
                  }}
                  className={`${inputBase} ${inputOk}`}
                >
                  <option value="bank">Bank Account</option>
                  <option value="paybill">M-Pesa Paybill</option>
                  <option value="till">M-Pesa Till</option>
                </select>
              </div>

              {settlementType === 'bank' ? (
                <div>
                  <label htmlFor="building-paying-bank" className="text-caption text-text-muted">
                    Paying Bank
                  </label>
                  <select
                    id="building-paying-bank"
                    value={payingBank}
                    onChange={(event) => setPayingBank(event.target.value)}
                    className={`${inputBase} ${inputOk}`}
                  >
                    <option value="">Select a bank</option>
                    {KENYAN_BANKS.map((bank) => (
                      <option key={bank.name} value={bank.name}>
                        {bank.name} · Paybill {bank.paybill}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <label htmlFor="building-account" className="text-caption text-text-muted">
                  {settlementType === 'bank'
                    ? 'Bank Account Number'
                    : settlementType === 'paybill'
                      ? 'M-Pesa Paybill Number'
                      : 'Buy Goods Till Number'}
                </label>
                <input
                  id="building-account"
                  value={accountOrShortcode}
                  onChange={(event) => {
                    setAccountOrShortcode(sanitizeDigitsInput(event.target.value, 20))
                    setErrors((current) => ({
                      ...current,
                      accountOrShortcode: undefined,
                      form: undefined,
                    }))
                  }}
                  inputMode="numeric"
                  placeholder={
                    settlementType === 'bank'
                      ? 'e.g. 1234567890'
                      : settlementType === 'paybill'
                        ? 'e.g. 4123456'
                        : 'e.g. 5678901'
                  }
                  aria-invalid={Boolean(errors.accountOrShortcode)}
                  aria-describedby={
                    errors.accountOrShortcode ? 'building-account-error' : undefined
                  }
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.accountOrShortcode
                      ? 'border-danger hover:border-danger focus-ring-danger'
                      : inputOk
                  }`}
                />
                {errors.accountOrShortcode ? (
                  <p id="building-account-error" className="mt-xs text-caption text-danger">
                    {errors.accountOrShortcode}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="building-penalty" className="text-caption text-text-muted">
                  Late Penalty (%)
                </label>
                <input
                  id="building-penalty"
                  value={latePenaltyPercent}
                  onChange={(event) => {
                    setLatePenaltyPercent(sanitizeAmountInput(event.target.value))
                    setErrors((current) => ({
                      ...current,
                      latePenalty: undefined,
                      form: undefined,
                    }))
                  }}
                  inputMode="decimal"
                  placeholder="e.g. 5"
                  aria-invalid={Boolean(errors.latePenalty)}
                  aria-describedby={errors.latePenalty ? 'building-penalty-error' : undefined}
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.latePenalty
                      ? 'border-danger hover:border-danger focus-ring-danger'
                      : inputOk
                  }`}
                />
                {errors.latePenalty ? (
                  <p id="building-penalty-error" className="mt-xs text-caption text-danger">
                    {errors.latePenalty}
                  </p>
                ) : null}
              </div>
            </div>
          </fieldset>

          <p className="rounded-sm border border-border bg-background p-sm text-caption text-text-muted">
            {isEdit
              ? `Changes apply to ${existing?.name ?? 'this building'} and its tenant billing.`
              : `The new building is added under ${activeWorkspace.portfolioName} and becomes the active workspace focus.`}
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
              {isEdit ? 'Save Building' : 'Add Building'}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  )
}
