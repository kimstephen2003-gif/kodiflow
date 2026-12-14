import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { FileText, Home, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'
import { supabase } from '../lib/supabase'
import {
  isValidKenyanPhone,
  isValidPersonName,
  parseAmountInput,
  sanitizeAmountInput,
  sanitizeDigitsInput,
  sanitizePhoneInput,
  splitPhoneList,
  validateDocumentUrl,
  validateKraPin,
  validateNationalId,
} from '../lib/validation'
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
  tenantPhone?: string
  secondaryPhones?: string
  nationalId?: string
  kraPin?: string
  tenantDocUrl?: string
  bankPayerName?: string
  securityDeposit?: string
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

const MAX_DOC_BYTES = 4 * 1024 * 1024
const TENANT_DOC_BUCKET = 'tenant-documents'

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

function documentLabelFromUrl(url: string): string {
  if (url.startsWith('data:')) {
    return 'Uploaded document'
  }

  try {
    const path = new URL(url).pathname
    const name = decodeURIComponent(path.split('/').pop() ?? '')
    return name || 'Tenant document'
  } catch {
    return 'Tenant document'
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'))
    reader.readAsDataURL(file)
  })
}

export function UnitFormModal({ unitId, onClose }: UnitFormModalProps) {
  const { activeProperty, activeWorkspace, addUnit, updateUnit, user } = useKodi()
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
  const [docFileName, setDocFileName] = useState(
    existing?.tenantDocUrl ? documentLabelFromUrl(existing.tenantDocUrl) : '',
  )
  const [docUploading, setDocUploading] = useState(false)
  const docInputRef = useRef<HTMLInputElement>(null)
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

  function clearError(...keys: (keyof UnitErrors)[]) {
    setErrors((current) => {
      const next = { ...current, form: undefined }

      for (const key of keys) {
        next[key] = undefined
      }

      return next
    })
  }

  async function handleDocFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file) {
      return
    }

    const isAllowed =
      file.type === 'application/pdf' ||
      file.type.startsWith('image/') ||
      /\.(pdf|jpe?g|png|webp)$/i.test(file.name)

    if (!isAllowed) {
      setErrors((current) => ({
        ...current,
        tenantDocUrl: 'Upload a PDF or image document.',
      }))
      return
    }

    if (file.size > MAX_DOC_BYTES) {
      setErrors((current) => ({
        ...current,
        tenantDocUrl: 'The document must be 4 MB or smaller.',
      }))
      return
    }

    setDocUploading(true)

    try {
      let url: string | null = null

      if (supabase && user) {
        const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_')
        const path = `${user.id}/${Date.now()}-${safeName}`
        const { error } = await supabase.storage
          .from(TENANT_DOC_BUCKET)
          .upload(path, file, { upsert: true, contentType: file.type })

        if (!error) {
          const { data } = supabase.storage.from(TENANT_DOC_BUCKET).getPublicUrl(path)
          url = data.publicUrl
        }
      }

      if (!url) {
        url = await readFileAsDataUrl(file)
      }

      setTenantDocUrl(url)
      setDocFileName(file.name)
      clearError('tenantDocUrl')
    } catch {
      setErrors((current) => ({
        ...current,
        tenantDocUrl: 'Could not read that file. Try another document.',
      }))
    } finally {
      setDocUploading(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: UnitErrors = {}
    const parsedRent = parseAmountInput(rent)
    const parsedDeposit = parseOptionalNumber(deposit)
    const parsedFloor = parseOptionalNumber(floor)
    const parsedWater = parseOptionalNumber(waterOpening)
    const parsedElectricity = parseOptionalNumber(electricityOpening)
    const parsedSecurityDeposit = parseOptionalNumber(securityDepositHeld)
    const parsedOpeningBalance = parseAmountInput(openingBalance, true)
    const secondaryEntries = secondaryPhones
      .split(/[,;\n]+/)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0)
    const secondaryPhoneList = splitPhoneList(secondaryPhones)

    if (!unitNumber.trim()) {
      nextErrors.unitNumber = 'Unit code is required.'
    }

    if (!type.trim()) {
      nextErrors.type = 'Select a unit type.'
    }

    if (parsedRent === null) {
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
    } else if (tenantName.trim() && !isValidPersonName(tenantName)) {
      nextErrors.tenantName =
        'Use letters, spaces, dots, apostrophes, or hyphens only.'
    }

    if (tenantPhone.trim() && !isValidKenyanPhone(tenantPhone)) {
      nextErrors.tenantPhone =
        'Enter a valid Kenyan mobile number, e.g. +254712345678 or 0712345678.'
    }

    const invalidSecondary = secondaryEntries.find(
      (entry) => !isValidKenyanPhone(entry),
    )

    if (invalidSecondary !== undefined) {
      nextErrors.secondaryPhones = `"${invalidSecondary}" is not a valid Kenyan mobile number.`
    }

    const nationalIdError = validateNationalId(nationalId)

    if (nationalIdError) {
      nextErrors.nationalId = nationalIdError
    }

    const kraPinError = validateKraPin(kraPin)

    if (kraPinError) {
      nextErrors.kraPin = kraPinError
    }

    if (bankPayerName.trim() && !isValidPersonName(bankPayerName)) {
      nextErrors.bankPayerName =
        'Use letters, spaces, dots, apostrophes, or hyphens only.'
    }

    const docError = validateDocumentUrl(tenantDocUrl)

    if (docError) {
      nextErrors.tenantDocUrl = docError
    }

    if (waterOpening.trim() !== '' && parsedWater === null) {
      nextErrors.waterOpening = 'Opening water reading must be zero or more.'
    }

    if (electricityOpening.trim() !== '' && parsedElectricity === null) {
      nextErrors.electricityOpening = 'Opening KPLC reading must be zero or more.'
    }

    if (securityDepositHeld.trim() !== '' && parsedSecurityDeposit === null) {
      nextErrors.securityDeposit = 'Security deposit must be zero or more.'
    }

    if (openingBalance.trim() !== '' && parsedOpeningBalance === null) {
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
          rentAmount: parsedRent ?? existing.rentAmount,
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
          openingBalance: parsedOpeningBalance ?? existing.openingBalance,
        })
      } else {
        addUnit({
          unitNumber,
          floor: parsedFloor ?? 1,
          type,
          rentAmount: parsedRent ?? 0,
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
          openingBalance: parsedOpeningBalance ?? 0,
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
                  clearError('unitNumber')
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
                  setFloor(sanitizeDigitsInput(event.target.value, 2))
                  clearError('floor')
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
                  clearError('type')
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
                  setRent(sanitizeAmountInput(event.target.value))
                  clearError('rent')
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
                  setDeposit(sanitizeAmountInput(event.target.value))
                  clearError('deposit')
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
                      clearError('tenantName', 'tenantPhone')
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
                  clearError('tenantName')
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
                Primary Phone
              </label>
              <input
                id="unit-tenant-phone"
                value={tenantPhone}
                onChange={(event) => {
                  setTenantPhone(sanitizePhoneInput(event.target.value))
                  clearError('tenantPhone')
                }}
                inputMode="tel"
                placeholder="e.g. +254712345601"
                aria-invalid={Boolean(errors.tenantPhone)}
                aria-describedby={errors.tenantPhone ? 'unit-tenant-phone-error' : undefined}
                className={`${inputBase} font-mono tabular-nums ${
                  errors.tenantPhone ? inputError : inputOk
                }`}
              />
              {errors.tenantPhone ? (
                <p id="unit-tenant-phone-error" className="mt-xs text-caption text-danger">
                  {errors.tenantPhone}
                </p>
              ) : null}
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
                    setSecurityDepositHeld(sanitizeAmountInput(event.target.value))
                    clearError('securityDeposit')
                  }}
                  inputMode="decimal"
                  placeholder="e.g. 12000"
                  aria-invalid={Boolean(errors.securityDeposit)}
                  aria-describedby={
                    errors.securityDeposit ? 'unit-security-deposit-error' : undefined
                  }
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.securityDeposit ? inputError : inputOk
                  }`}
                />
                {errors.securityDeposit ? (
                  <p id="unit-security-deposit-error" className="mt-xs text-caption text-danger">
                    {errors.securityDeposit}
                  </p>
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
                    setOpeningBalance(sanitizeAmountInput(event.target.value, true))
                    clearError('openingBalance')
                  }}
                  inputMode="decimal"
                  placeholder="Positive = arrears, negative = credit"
                  aria-invalid={Boolean(errors.openingBalance)}
                  aria-describedby={
                    errors.openingBalance ? 'unit-opening-balance-error' : undefined
                  }
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.openingBalance ? inputError : inputOk
                  }`}
                />
                {errors.openingBalance ? (
                  <p id="unit-opening-balance-error" className="mt-xs text-caption text-danger">
                    {errors.openingBalance}
                  </p>
                ) : (
                  <p className="mt-xs text-caption text-text-muted">
                    Positive carries arrears, negative keeps an overpayment credit.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="unit-national-id" className="text-caption text-text-muted">
                  National ID
                </label>
                <input
                  id="unit-national-id"
                  value={nationalId}
                  onChange={(event) => {
                    setNationalId(sanitizeDigitsInput(event.target.value, 9))
                    clearError('nationalId')
                  }}
                  inputMode="numeric"
                  placeholder="e.g. 12345678"
                  aria-invalid={Boolean(errors.nationalId)}
                  aria-describedby={errors.nationalId ? 'unit-national-id-error' : undefined}
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.nationalId ? inputError : inputOk
                  }`}
                />
                {errors.nationalId ? (
                  <p id="unit-national-id-error" className="mt-xs text-caption text-danger">
                    {errors.nationalId}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="unit-kra-pin" className="text-caption text-text-muted">
                  KRA PIN
                </label>
                <input
                  id="unit-kra-pin"
                  value={kraPin}
                  onChange={(event) => {
                    setKraPin(event.target.value.toUpperCase())
                    clearError('kraPin')
                  }}
                  placeholder="e.g. A001234567Z"
                  aria-invalid={Boolean(errors.kraPin)}
                  aria-describedby={errors.kraPin ? 'unit-kra-pin-error' : undefined}
                  className={`${inputBase} font-mono uppercase ${
                    errors.kraPin ? inputError : inputOk
                  }`}
                />
                {errors.kraPin ? (
                  <p id="unit-kra-pin-error" className="mt-xs text-caption text-danger">
                    {errors.kraPin}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="unit-bank-payer" className="text-caption text-text-muted">
                  Bank Payer Name
                </label>
                <input
                  id="unit-bank-payer"
                  value={bankPayerName}
                  onChange={(event) => {
                    setBankPayerName(event.target.value)
                    clearError('bankPayerName')
                  }}
                  placeholder="Name on bank payment"
                  aria-invalid={Boolean(errors.bankPayerName)}
                  aria-describedby={
                    errors.bankPayerName ? 'unit-bank-payer-error' : undefined
                  }
                  className={`${inputBase} ${errors.bankPayerName ? inputError : inputOk}`}
                />
                {errors.bankPayerName ? (
                  <p id="unit-bank-payer-error" className="mt-xs text-caption text-danger">
                    {errors.bankPayerName}
                  </p>
                ) : null}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="unit-tenant-doc" className="text-caption text-text-muted">
                  ID / Agreement Document
                </label>
                <input
                  ref={docInputRef}
                  id="unit-tenant-doc"
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(event) => {
                    void handleDocFile(event)
                  }}
                  className="sr-only"
                />
                {tenantDocUrl ? (
                  <div className="mt-xs flex flex-wrap items-center gap-sm rounded-sm border border-border bg-background px-sm py-sm">
                    <span className="inline-flex min-w-0 flex-1 items-center gap-xs text-label text-text">
                      <FileText className="size-4 shrink-0 text-accent" aria-hidden="true" />
                      <span className="truncate">
                        {docFileName || documentLabelFromUrl(tenantDocUrl)}
                      </span>
                    </span>
                    {tenantDocUrl.startsWith('https://') ? (
                      <a
                        href={tenantDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="focus-ring rounded-sm px-xs text-caption text-accent hover:underline"
                      >
                        View
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setTenantDocUrl('')
                        setDocFileName('')
                        clearError('tenantDocUrl')
                      }}
                      aria-label="Remove document"
                      className="focus-ring inline-flex size-7 items-center justify-center rounded-sm border border-border text-text-muted hover:border-danger/50 hover:text-danger"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    disabled={docUploading}
                    className={`focus-ring mt-xs inline-flex w-full items-center justify-center gap-xs rounded-sm border border-dashed bg-background px-sm py-sm text-label text-text-muted hover:border-accent/60 hover:text-accent-text disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] ${
                      errors.tenantDocUrl ? 'border-danger' : 'border-border'
                    }`}
                  >
                    <Upload className="size-4" aria-hidden="true" />
                    {docUploading ? 'Preparing document…' : 'Upload PDF or image'}
                  </button>
                )}
                <p className="mt-xs text-caption text-text-muted">
                  Accepted: PDF, JPG, PNG (max 4 MB).
                </p>
                {errors.tenantDocUrl ? (
                  <p className="mt-xs text-caption text-danger">{errors.tenantDocUrl}</p>
                ) : null}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="unit-secondary-phones" className="text-caption text-text-muted">
                  Secondary Phones
                </label>
                <input
                  id="unit-secondary-phones"
                  value={secondaryPhones}
                  onChange={(event) => {
                    setSecondaryPhones(event.target.value)
                    clearError('secondaryPhones')
                  }}
                  inputMode="tel"
                  placeholder="Comma-separated, e.g. +254700111222, +254733444555"
                  aria-invalid={Boolean(errors.secondaryPhones)}
                  aria-describedby={
                    errors.secondaryPhones ? 'unit-secondary-phones-error' : undefined
                  }
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.secondaryPhones ? inputError : inputOk
                  }`}
                />
                {errors.secondaryPhones ? (
                  <p id="unit-secondary-phones-error" className="mt-xs text-caption text-danger">
                    {errors.secondaryPhones}
                  </p>
                ) : null}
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
                  setWaterOpening(sanitizeAmountInput(event.target.value))
                  clearError('waterOpening')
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
                  setElectricityOpening(sanitizeAmountInput(event.target.value))
                  clearError('electricityOpening')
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
