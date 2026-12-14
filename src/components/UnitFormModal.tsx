import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Home, Pencil, Plus, X } from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'
import type { Unit, UnitStatus } from '../types/kodi'

interface UnitFormModalProps {
  unitId?: string | null
  onClose: () => void
}

interface UnitErrors {
  unitNumber?: string
  type?: string
  rent?: string
  deposit?: string
  floor?: string
  tenantName?: string
  waterOpening?: string
  electricityOpening?: string
  openingBalance?: string
  form?: string
}

const unitTypeOptions = [
  'Bedsitter',
  '1 Bedroom',
  '2 Bedroom',
  '3 Bedroom',
  'Shop',
  'Hostel Room',
]

const statusOptions: { value: UnitStatus; label: string }[] = [
  { value: 'occupied', label: 'Occupied' },
  { value: 'vacant', label: 'Vacant' },
  { value: 'maintenance', label: 'Maintenance' },
]

function parseOptionalNumber(value: string): number | null {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function findUnitInPortfolio(
  properties: { units: Unit[] }[],
  unitId: string,
): Unit | undefined {
  for (const property of properties) {
    const match = property.units.find((unit) => unit.id === unitId)

    if (match) {
      return match
    }
  }

  return undefined
}

export function UnitFormModal({ unitId, onClose }: UnitFormModalProps) {
  const { activeProperty, activeWorkspace, addUnit, updateUnit } = useKodi()
  const existing = unitId
    ? findUnitInPortfolio(activeWorkspace.properties, unitId) ??
      findUnitInPortfolio([activeProperty], unitId)
    : undefined
  const isEdit = Boolean(existing)
  const [unitNumber, setUnitNumber] = useState(existing?.unitNumber ?? '')
  const [floor, setFloor] = useState(existing ? String(existing.floor) : '1')
  const [type, setType] = useState(existing?.type ?? 'Bedsitter')
  const [rent, setRent] = useState(existing ? String(existing.rentAmount) : '')
  const [deposit, setDeposit] = useState(existing ? String(existing.depositAmount) : '')
  const [status, setStatus] = useState<UnitStatus>(existing?.status ?? 'vacant')
  const [tenantName, setTenantName] = useState(existing?.tenantName ?? '')
  const [tenantPhone, setTenantPhone] = useState(existing?.tenantPhone ?? '')
  const [secondaryPhones, setSecondaryPhones] = useState(
    existing?.secondaryPhones.join(', ') ?? '',
  )
  const [bankPayerName, setBankPayerName] = useState(existing?.bankPayerName ?? '')
  const [nationalId, setNationalId] = useState(existing?.nationalId ?? '')
  const [kraPin, setKraPin] = useState(existing?.kraPin ?? '')
  const [tenantDocUrl, setTenantDocUrl] = useState(existing?.tenantDocUrl ?? '')
  const [securityDepositHeld, setSecurityDepositHeld] = useState(
    existing ? String(existing.securityDepositHeld) : '',
  )
  const [openingBalance, setOpeningBalance] = useState(
    existing ? String(existing.openingBalance) : '',
  )
  const [waterOpening, setWaterOpening] = useState(
    existing ? String(existing.waterMeterPrevious) : '',
  )
  const [electricityOpening, setElectricityOpening] = useState(
    existing ? String(existing.electricityMeterPrevious) : '',
  )
  const [errors, setErrors] = useState<UnitErrors>({})

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const canSubmit = Boolean(unitNumber.trim() && type.trim() && rent.trim())

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: UnitErrors = {}
    const parsedRent = Number(rent)
    const parsedDeposit = parseOptionalNumber(deposit)
    const parsedFloor = parseOptionalNumber(floor)
    const parsedWater = parseOptionalNumber(waterOpening)
    const parsedElectricity = parseOptionalNumber(electricityOpening)
    const parsedSecurityDeposit = parseOptionalNumber(securityDepositHeld)
    const parsedOpeningBalance = openingBalance.trim() === '' ? 0 : Number(openingBalance)
    const secondaryPhoneList = secondaryPhones
      .split(/[,;\n]+/)
      .map((phone) => phone.trim())
      .filter((phone) => phone.length > 0)

    if (!unitNumber.trim()) {
      nextErrors.unitNumber = 'Unit code is required.'
    }

    if (!type.trim()) {
      nextErrors.type = 'Select a unit type.'
    }

    if (!rent.trim() || !Number.isFinite(parsedRent) || parsedRent < 0) {
      nextErrors.rent = 'Enter a rent of zero or more.'
    }

    if (deposit.trim() !== '' && parsedDeposit === null) {
      nextErrors.deposit = 'Deposit must be zero or more.'
    }

    if (floor.trim() !== '' && (parsedFloor === null || parsedFloor < 1)) {
      nextErrors.floor = 'Floor must be one or more.'
    }

    if (status === 'occupied' && !tenantName.trim()) {
      nextErrors.tenantName = 'Occupied units need a tenant name.'
    }

    if (waterOpening.trim() !== '' && parsedWater === null) {
      nextErrors.waterOpening = 'Opening water reading must be zero or more.'
    }

    if (electricityOpening.trim() !== '' && parsedElectricity === null) {
      nextErrors.electricityOpening = 'Opening KPLC reading must be zero or more.'
    }

    if (securityDepositHeld.trim() !== '' && parsedSecurityDeposit === null) {
      nextErrors.deposit = 'Security deposit must be zero or more.'
    }

    if (openingBalance.trim() !== '' && !Number.isFinite(parsedOpeningBalance)) {
      nextErrors.openingBalance = 'Opening balance must be a valid number.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    try {
      if (existing) {
        updateUnit(existing.id, {
          unitNumber,
          floor: parsedFloor ?? existing.floor,
          type,
          rentAmount: parsedRent,
          depositAmount: parsedDeposit ?? existing.depositAmount,
          status,
          tenantName: status === 'occupied' ? tenantName : null,
          tenantPhone: status === 'occupied' ? tenantPhone : null,
          waterMeterBaseline: parsedWater ?? undefined,
          electricityMeterBaseline: parsedElectricity ?? undefined,
          securityDepositHeld: parsedSecurityDeposit ?? undefined,
          nationalId,
          kraPin,
          tenantDocUrl,
          secondaryPhones: secondaryPhoneList,
          bankPayerName,
          openingBalance: parsedOpeningBalance,
        })
      } else {
        addUnit({
          unitNumber,
          floor: parsedFloor ?? 1,
          type,
          rentAmount: parsedRent,
          depositAmount: parsedDeposit ?? 0,
          status,
          tenantName,
          tenantPhone,
          waterMeterOpening: parsedWater ?? 0,
          electricityMeterOpening: parsedElectricity ?? 0,
          securityDepositHeld: parsedSecurityDeposit ?? 0,
          nationalId,
          kraPin,
          tenantDocUrl,
          secondaryPhones: secondaryPhoneList,
          bankPayerName,
          openingBalance: parsedOpeningBalance,
        })
      }

      onClose()
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'Could not save unit.',
      })
    }
  }

  const inputBase =
    'focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted'
  const inputOk = 'border-border hover:border-secondary/40'
  const inputError = 'border-danger hover:border-danger focus-ring-danger'

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close unit form modal"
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
        aria-labelledby="unit-form-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative max-h-screen w-full max-w-copy overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated"
      >
        <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div className="flex items-center gap-sm">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
              <Home className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-caption uppercase tracking-wide text-primary">
                {activeProperty.name} · unit roster
              </p>
              <h2 id="unit-form-title" className="mt-xs text-section text-primary">
                {isEdit ? 'Edit Unit & Tenant' : 'Add Unit'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close unit form modal"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-md space-y-md">
          <div className="grid gap-md sm:grid-cols-3">
            <div>
              <label htmlFor="unit-number" className="text-caption text-text-muted">
                Unit Code / Label
              </label>
              <input
                id="unit-number"
                value={unitNumber}
                onChange={(event) => {
                  setUnitNumber(event.target.value)
                  setErrors((current) => ({ ...current, unitNumber: undefined, form: undefined }))
                }}
                placeholder="e.g. A1 or 204"
                autoFocus
                aria-invalid={Boolean(errors.unitNumber)}
                aria-describedby={errors.unitNumber ? 'unit-number-error' : undefined}
                className={`${inputBase} ${errors.unitNumber ? inputError : inputOk}`}
              />
              {errors.unitNumber ? (
                <p id="unit-number-error" className="mt-xs text-caption text-danger">
                  {errors.unitNumber}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="unit-floor" className="text-caption text-text-muted">
                Floor
              </label>
              <input
                id="unit-floor"
                value={floor}
                onChange={(event) => {
                  setFloor(event.target.value)
                  setErrors((current) => ({ ...current, floor: undefined, form: undefined }))
                }}
                inputMode="numeric"
                aria-invalid={Boolean(errors.floor)}
                aria-describedby={errors.floor ? 'unit-floor-error' : undefined}
                className={`${inputBase} font-mono tabular-nums ${errors.floor ? inputError : inputOk}`}
              />
              {errors.floor ? (
                <p id="unit-floor-error" className="mt-xs text-caption text-danger">
                  {errors.floor}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="unit-type" className="text-caption text-text-muted">
                Unit Type
              </label>
              <select
                id="unit-type"
                value={type}
                onChange={(event) => {
                  setType(event.target.value)
                  setErrors((current) => ({ ...current, type: undefined, form: undefined }))
                }}
                aria-invalid={Boolean(errors.type)}
                aria-describedby={errors.type ? 'unit-type-error' : undefined}
                className={`${inputBase} ${errors.type ? inputError : inputOk}`}
              >
                {unitTypeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {errors.type ? (
                <p id="unit-type-error" className="mt-xs text-caption text-danger">
                  {errors.type}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="unit-rent" className="text-caption text-text-muted">
                Base Rent (KES)
              </label>
              <input
                id="unit-rent"
                value={rent}
                onChange={(event) => {
                  setRent(event.target.value)
                  setErrors((current) => ({ ...current, rent: undefined, form: undefined }))
                }}
                inputMode="decimal"
                placeholder="e.g. 12000"
                aria-invalid={Boolean(errors.rent)}
                aria-describedby={errors.rent ? 'unit-rent-error' : undefined}
                className={`${inputBase} font-mono text-amount tabular-nums ${
                  errors.rent ? inputError : inputOk
                }`}
              />
              {errors.rent ? (
                <p id="unit-rent-error" className="mt-xs text-caption text-danger">
                  {errors.rent}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="unit-deposit" className="text-caption text-text-muted">
                Deposit Held (KES)
              </label>
              <input
                id="unit-deposit"
                value={deposit}
                onChange={(event) => {
                  setDeposit(event.target.value)
                  setErrors((current) => ({ ...current, deposit: undefined, form: undefined }))
                }}
                inputMode="decimal"
                placeholder="e.g. 12000"
                aria-invalid={Boolean(errors.deposit)}
                aria-describedby={errors.deposit ? 'unit-deposit-error' : undefined}
                className={`${inputBase} font-mono text-amount tabular-nums ${
                  errors.deposit ? inputError : inputOk
                }`}
              />
              {errors.deposit ? (
                <p id="unit-deposit-error" className="mt-xs text-caption text-danger">
                  {errors.deposit}
                </p>
              ) : null}
            </div>
          </div>

          <fieldset>
            <legend className="text-caption text-text-muted">Occupancy Status</legend>
            <div className="mt-xs grid grid-cols-3 gap-xs" role="group" aria-label="Occupancy status">
              {statusOptions.map((option) => {
                const isActive = status === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setStatus(option.value)
                      setErrors((current) => ({ ...current, tenantName: undefined }))
                    }}
                    className={`focus-ring rounded-full border px-sm py-xs text-caption ${
                      isActive
                        ? 'border-transparent bg-primary text-primary-contrast'
                        : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="unit-tenant-name" className="text-caption text-text-muted">
                Tenant Name
              </label>
              <input
                id="unit-tenant-name"
                value={tenantName}
                onChange={(event) => {
                  setTenantName(event.target.value)
                  setErrors((current) => ({ ...current, tenantName: undefined, form: undefined }))
                }}
                placeholder="e.g. Grace Mwangi"
                aria-invalid={Boolean(errors.tenantName)}
                aria-describedby={errors.tenantName ? 'unit-tenant-name-error' : undefined}
                className={`${inputBase} ${errors.tenantName ? inputError : inputOk}`}
              />
              {errors.tenantName ? (
                <p id="unit-tenant-name-error" className="mt-xs text-caption text-danger">
                  {errors.tenantName}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="unit-tenant-phone" className="text-caption text-text-muted">
                Tenant Phone
              </label>
              <input
                id="unit-tenant-phone"
                value={tenantPhone}
                onChange={(event) => setTenantPhone(event.target.value)}
                placeholder="e.g. +254 712 345 601"
                className={`${inputBase} ${inputOk}`}
              />
            </div>
          </div>

          <fieldset className="rounded-md border border-border p-sm">
            <legend className="px-xs text-caption uppercase tracking-wide text-text-muted">
              Tenant KYC &amp; Deposit Vault
            </legend>
            <div className="grid gap-md sm:grid-cols-2">
              <div>
                <label htmlFor="unit-security-deposit" className="text-caption text-text-muted">
                  Security Deposit Held (KES)
                </label>
                <input
                  id="unit-security-deposit"
                  value={securityDepositHeld}
                  onChange={(event) => {
                    setSecurityDepositHeld(event.target.value)
                    setErrors((current) => ({ ...current, deposit: undefined, form: undefined }))
                  }}
                  inputMode="decimal"
                  placeholder="e.g. 12000"
                  aria-invalid={Boolean(errors.deposit)}
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.deposit ? inputError : inputOk
                  }`}
                />
                {errors.deposit ? (
                  <p className="mt-xs text-caption text-danger">{errors.deposit}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="unit-opening-balance" className="text-caption text-text-muted">
                  Opening Balance (KES)
                </label>
                <input
                  id="unit-opening-balance"
                  value={openingBalance}
                  onChange={(event) => {
                    setOpeningBalance(event.target.value)
                    setErrors((current) => ({
                      ...current,
                      openingBalance: undefined,
                      form: undefined,
                    }))
                  }}
                  inputMode="decimal"
                  placeholder="Positive = arrears, negative = credit"
                  aria-invalid={Boolean(errors.openingBalance)}
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.openingBalance ? inputError : inputOk
                  }`}
                />
                <p className="mt-xs text-caption text-text-muted">
                  Positive carries arrears, negative keeps an overpayment credit.
                </p>
              </div>

              <div>
                <label htmlFor="unit-national-id" className="text-caption text-text-muted">
                  National ID
                </label>
                <input
                  id="unit-national-id"
                  value={nationalId}
                  onChange={(event) => setNationalId(event.target.value)}
                  placeholder="e.g. 12345678"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>

              <div>
                <label htmlFor="unit-kra-pin" className="text-caption text-text-muted">
                  KRA PIN
                </label>
                <input
                  id="unit-kra-pin"
                  value={kraPin}
                  onChange={(event) => setKraPin(event.target.value.toUpperCase())}
                  placeholder="e.g. A123456789Z"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>

              <div>
                <label htmlFor="unit-bank-payer" className="text-caption text-text-muted">
                  Bank Payer Name
                </label>
                <input
                  id="unit-bank-payer"
                  value={bankPayerName}
                  onChange={(event) => setBankPayerName(event.target.value)}
                  placeholder="Name on bank payment"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>

              <div>
                <label htmlFor="unit-tenant-doc" className="text-caption text-text-muted">
                  ID / Agreement Document
                </label>
                <input
                  id="unit-tenant-doc"
                  value={tenantDocUrl}
                  onChange={(event) => setTenantDocUrl(event.target.value)}
                  placeholder="Paste a document URL or upload link"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="unit-secondary-phones" className="text-caption text-text-muted">
                  Secondary Phones
                </label>
                <input
                  id="unit-secondary-phones"
                  value={secondaryPhones}
                  onChange={(event) => setSecondaryPhones(event.target.value)}
                  placeholder="Comma-separated, e.g. +254 700 111 222, +254 733 444 555"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>
            </div>
          </fieldset>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="unit-water-opening" className="text-caption text-text-muted">
                {isEdit ? 'Water Meter Baseline (m³)' : 'Opening Water Reading (m³)'}
              </label>
              <input
                id="unit-water-opening"
                value={waterOpening}
                onChange={(event) => {
                  setWaterOpening(event.target.value)
                  setErrors((current) => ({
                    ...current,
                    waterOpening: undefined,
                    form: undefined,
                  }))
                }}
                inputMode="decimal"
                placeholder="e.g. 1240"
                aria-invalid={Boolean(errors.waterOpening)}
                aria-describedby={errors.waterOpening ? 'unit-water-opening-error' : undefined}
                className={`${inputBase} font-mono text-amount tabular-nums ${
                  errors.waterOpening ? inputError : inputOk
                }`}
              />
              {errors.waterOpening ? (
                <p id="unit-water-opening-error" className="mt-xs text-caption text-danger">
                  {errors.waterOpening}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="unit-electricity-opening" className="text-caption text-text-muted">
                {isEdit ? 'KPLC Baseline (kWh)' : 'Opening KPLC Reading (kWh)'}
              </label>
              <input
                id="unit-electricity-opening"
                value={electricityOpening}
                onChange={(event) => {
                  setElectricityOpening(event.target.value)
                  setErrors((current) => ({
                    ...current,
                    electricityOpening: undefined,
                    form: undefined,
                  }))
                }}
                inputMode="decimal"
                placeholder="e.g. 8640"
                aria-invalid={Boolean(errors.electricityOpening)}
                aria-describedby={
                  errors.electricityOpening ? 'unit-electricity-opening-error' : undefined
                }
                className={`${inputBase} font-mono text-amount tabular-nums ${
                  errors.electricityOpening ? inputError : inputOk
                }`}
              />
              {errors.electricityOpening ? (
                <p id="unit-electricity-opening-error" className="mt-xs text-caption text-danger">
                  {errors.electricityOpening}
                </p>
              ) : null}
            </div>
          </div>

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
              {isEdit ? (
                <Pencil className="size-4" aria-hidden="true" />
              ) : (
                <Plus className="size-4" aria-hidden="true" />
              )}
              {isEdit ? 'Save Changes' : 'Add Unit'}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  )
}
