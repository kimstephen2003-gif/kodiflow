import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import {
  Droplets,
  FileText,
  Home,
  LogOut,
  Pencil,
  Plus,
  Printer,
  Send,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react'
import { Button } from './Button'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { useKodi } from '../context/KodiContext'
import { supabase } from '../lib/supabase'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import {
  isValidKenyanPhone,
  isValidPersonName,
  normalizeKenyanPhone,
  parseAmountInput,
  sanitizeAmountInput,
  sanitizeDigitsInput,
  sanitizePhoneInput,
  splitPhoneList,
  validateDocumentUrl,
  validateIdNumber,
  validateKraPin,
} from '../lib/validation'
import type { Unit, UnitStatus, VacateSettlementResult } from '../types/kodi'

interface UnitFormModalProps {
  unitId?: string | null
  prefill?: { tenantName?: string; tenantPhone?: string }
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

export function UnitFormModal({ unitId, prefill, onClose }: UnitFormModalProps) {
  const {
    activeProperty,
    activeWorkspace,
    addUnit,
    updateUnit,
    vacateUnit,
    getUnitBilling,
    resetTenantAccount,
    user,
  } = useKodi()
  const existing = unitId
    ? findUnitInPortfolio(activeWorkspace.properties, unitId) ??
      findUnitInPortfolio([activeProperty], unitId)
    : undefined
  const existingProperty = existing
    ? (activeWorkspace.properties.find((property) =>
        property.units.some((unit) => unit.id === existing.id),
      ) ?? activeProperty)
    : null
  const isEdit = Boolean(existing)
  const [unitNumber, setUnitNumber] = useState(existing?.unitNumber ?? '')
  const [floor, setFloor] = useState(existing ? String(existing.floor) : '1')
  const [type, setType] = useState(existing?.type ?? 'Bedsitter')
  const [rent, setRent] = useState(existing ? String(existing.rentAmount) : '')
  const [deposit, setDeposit] = useState(existing ? String(existing.depositAmount) : '')
  const [status, setStatus] = useState<UnitStatus>(
    prefill?.tenantName ? 'occupied' : (existing?.status ?? 'vacant'),
  )
  const [tenantName, setTenantName] = useState(
    existing?.tenantName ?? prefill?.tenantName ?? '',
  )
  const [tenantPhone, setTenantPhone] = useState(
    existing?.tenantPhone ?? prefill?.tenantPhone ?? '',
  )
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
  const existingBilling = existing ? getUnitBilling(existing.id) : undefined
  const isOccupied = Boolean(existing) && (existing?.status === 'occupied' || Boolean(existing?.tenantName))
  const [settlementOpen, setSettlementOpen] = useState(false)
  const [settlementConfirmed, setSettlementConfirmed] =
    useState<VacateSettlementResult | null>(null)
  const [moveOutDate, setMoveOutDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [finalWaterReading, setFinalWaterReading] = useState(
    existing ? String(existing.waterMeterCurrent) : '',
  )
  const [finalElectricityReading, setFinalElectricityReading] = useState(
    existing ? String(existing.electricityMeterCurrent) : '',
  )
  const [outstandingRent, setOutstandingRent] = useState(
    existingBilling ? String(Math.round(existingBilling.balanceDue)) : existing ? String(existing.arrears) : '',
  )
  const [repairDeductions, setRepairDeductions] = useState('')
  const [deductionNotes, setDeductionNotes] = useState('')
  const [depositHeld, setDepositHeld] = useState(
    existing ? String(existing.securityDepositHeld) : '',
  )
  const [settlementError, setSettlementError] = useState('')
  const [accountResetMessage, setAccountResetMessage] = useState('')
  const [accountResetError, setAccountResetError] = useState('')
  const [accountResetBusy, setAccountResetBusy] = useState(false)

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

  const waterBaseline = existing?.waterMeterPrevious ?? 0
  const electricityBaseline = existing?.electricityMeterPrevious ?? 0
  const parsedFinalWater = parseOptionalNumber(finalWaterReading)
  const parsedFinalElectricity = parseOptionalNumber(finalElectricityReading)
  const waterConsumed =
    parsedFinalWater !== null ? Math.max(0, parsedFinalWater - waterBaseline) : 0
  const electricityConsumed =
    parsedFinalElectricity !== null
      ? Math.max(0, parsedFinalElectricity - electricityBaseline)
      : 0
  const waterCharge = waterConsumed * activeProperty.waterRatePerCubicMeter
  const electricityCharge =
    activeProperty.electricityBillingMode === 'metered'
      ? electricityConsumed * (activeProperty.electricityRatePerKwh ?? 0)
      : activeProperty.electricityBillingMode === 'fixed'
        ? (activeProperty.fixedElectricityFee ?? 0)
        : 0
  const parsedOutstanding = parseAmountInput(outstandingRent, true) ?? 0
  const parsedDeductions = parseAmountInput(repairDeductions) ?? 0
  const parsedDepositHeld = parseAmountInput(depositHeld) ?? 0
  const totalCharges = waterCharge + electricityCharge + parsedOutstanding + parsedDeductions
  const netSettlement = parsedDepositHeld - totalCharges

  function handleSettle() {
    if (!existing) {
      return
    }

    setSettlementError('')

    if (parsedFinalWater === null) {
      setSettlementError('Enter the final water reading.')
      return
    }

    if (parsedFinalElectricity === null) {
      setSettlementError('Enter the final KPLC reading.')
      return
    }

    if (parsedFinalWater < waterBaseline) {
      setSettlementError(
        `Final water reading cannot be below the previous reading (${formatNumber(waterBaseline)} m³).`,
      )
      return
    }

    if (parsedFinalElectricity < electricityBaseline) {
      setSettlementError(
        `Final KPLC reading cannot be below the previous reading (${formatNumber(electricityBaseline)} kWh).`,
      )
      return
    }

    try {
      const result = vacateUnit(existing.id, {
        moveOutDate,
        finalWaterReading: parsedFinalWater,
        finalElectricityReading: parsedFinalElectricity,
        waterCharge,
        electricityCharge,
        outstandingRent: parsedOutstanding,
        deductions: parsedDeductions,
        deductionNotes,
        securityDepositHeld: parsedDepositHeld,
      })
      setSettlementConfirmed(result)
      setSettlementOpen(false)
    } catch (error) {
      setSettlementError(
        error instanceof Error ? error.message : 'Could not settle the deposit.',
      )
    }
  }

  async function handleResetTenantAccount() {
    if (!existing) {
      return
    }

    setAccountResetMessage('')
    setAccountResetError('')
    setAccountResetBusy(true)

    try {
      await resetTenantAccount({
        phone: tenantPhone,
        unitId: existing.id,
        unitCode: existing.unitNumber,
        buildingId: existingProperty?.id ?? activeProperty.id,
      })
      setAccountResetMessage(
        'Tenant account reset. The tenant can now create a new PIN / password.',
      )
    } catch (resetError) {
      setAccountResetError(
        resetError instanceof Error
          ? resetError.message
          : 'Could not reset the tenant account.',
      )
    } finally {
      setAccountResetBusy(false)
    }
  }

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

    const nationalIdError = validateIdNumber(nationalId)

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

  const clearanceWhatsAppHref = (() => {
    if (!settlementConfirmed) {
      return null
    }

    const phone = normalizeKenyanPhone(settlementConfirmed.tenantPhone)
    const summary = settlementConfirmed
    const settlementLine =
      summary.netSettlement > 0
        ? `Refund due to tenant: ${formatKes(summary.netSettlement)}`
        : summary.netSettlement < 0
          ? `Balance owed by tenant: ${formatKes(-summary.netSettlement)}`
          : 'Settled in full: KES 0'
    const message = [
      '*TENANCY CLEARANCE & DEPOSIT SETTLEMENT*',
      `${activeWorkspace.ownerName} · ${activeProperty.name}`,
      `Unit ${summary.unitNumber} · ${summary.tenantName}`,
      `Move-out: ${formatDate(summary.moveOutDate)}`,
      `Clearance No: ${summary.clearanceReference}`,
      '',
      `Water: ${formatNumber(summary.waterReadingPrevious)} → ${formatNumber(summary.waterReadingFinal)} m³ = ${formatKes(summary.waterCharge)}`,
      `KPLC: ${formatNumber(summary.electricityReadingPrevious)} → ${formatNumber(summary.electricityReadingFinal)} kWh = ${formatKes(summary.electricityCharge)}`,
      `Outstanding rent: ${formatKes(summary.outstandingRent)}`,
      `Repairs / cleaning: ${formatKes(summary.deductions)}${summary.deductionNotes ? ` (${summary.deductionNotes})` : ''}`,
      `Total charges: ${formatKes(summary.totalCharges)}`,
      `Less deposit held: -${formatKes(summary.depositHeld)}`,
      '',
      `*${settlementLine}*`,
    ].join('\n')

    return `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(message)}`
  })()

  const inputBase =
    'focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted'
  const inputOk = 'border-border hover:border-secondary/40'
  const inputError = 'border-danger hover:border-danger focus-ring-danger'
  const liveNationalIdError = validateIdNumber(nationalId)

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
          <div className="flex shrink-0 items-center gap-xs">
            {isOccupied && !settlementConfirmed ? (
              <button
                type="button"
                onClick={() => {
                  setSettlementOpen((current) => !current)
                  setSettlementError('')
                }}
                aria-expanded={settlementOpen}
                aria-controls="move-out-settlement"
                className="focus-ring inline-flex items-center gap-xs rounded-md border border-warning/50 bg-warning/10 px-sm py-xs text-caption text-warning hover:border-warning hover:bg-warning/15"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                Vacate Unit &amp; Settle Deposit
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close unit form modal"
              className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {settlementOpen && !settlementConfirmed ? (
          <section
            id="move-out-settlement"
            aria-label="Move-out settlement"
            className="mt-md rounded-md border border-warning/40 bg-warning/5 p-md"
          >
            <div className="flex items-start justify-between gap-sm">
              <div>
                <h3 className="text-label text-text">Move-Out Settlement</h3>
                <p className="mt-xs text-caption text-text-muted">
                  {existing?.tenantName ?? 'Tenant'} · Unit {existing?.unitNumber} · deposit{' '}
                  {formatKes(parsedDepositHeld)} held
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettlementOpen(false)}
                aria-label="Close settlement panel"
                className="focus-ring inline-flex size-8 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:text-text"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-md grid gap-md sm:grid-cols-2">
              <div>
                <label htmlFor="settle-move-out-date" className="text-caption text-text-muted">
                  Move-Out Date
                </label>
                <input
                  id="settle-move-out-date"
                  type="date"
                  value={moveOutDate}
                  onChange={(event) => setMoveOutDate(event.target.value)}
                  className={`${inputBase} ${inputOk}`}
                />
              </div>

              <div>
                <label htmlFor="settle-deposit" className="text-caption text-text-muted">
                  Less Security Deposit Held (KES)
                </label>
                <input
                  id="settle-deposit"
                  value={depositHeld}
                  onChange={(event) => setDepositHeld(sanitizeAmountInput(event.target.value))}
                  inputMode="decimal"
                  className={`${inputBase} font-mono tabular-nums ${inputOk}`}
                />
              </div>

              <div>
                <label htmlFor="settle-water" className="text-caption text-text-muted">
                  <Droplets className="mr-1 inline size-3.5 text-accent" aria-hidden="true" />
                  Final Water Reading (m³)
                </label>
                <input
                  id="settle-water"
                  value={finalWaterReading}
                  onChange={(event) => setFinalWaterReading(sanitizeAmountInput(event.target.value))}
                  inputMode="decimal"
                  aria-invalid={parsedFinalWater !== null && parsedFinalWater < waterBaseline}
                  className={`${inputBase} font-mono tabular-nums ${
                    parsedFinalWater !== null && parsedFinalWater < waterBaseline
                      ? inputError
                      : inputOk
                  }`}
                />
                <p className="mt-xs text-caption text-text-muted">
                  Prev {formatNumber(waterBaseline)} m³ · used {formatNumber(waterConsumed)} m³ @{' '}
                  {formatKes(activeProperty.waterRatePerCubicMeter)}/m³ = {formatKes(waterCharge)}
                </p>
              </div>

              <div>
                <label htmlFor="settle-electricity" className="text-caption text-text-muted">
                  <Zap className="mr-1 inline size-3.5 text-warning" aria-hidden="true" />
                  Final KPLC Reading (kWh)
                </label>
                <input
                  id="settle-electricity"
                  value={finalElectricityReading}
                  onChange={(event) =>
                    setFinalElectricityReading(sanitizeAmountInput(event.target.value))
                  }
                  inputMode="decimal"
                  aria-invalid={
                    parsedFinalElectricity !== null && parsedFinalElectricity < electricityBaseline
                  }
                  className={`${inputBase} font-mono tabular-nums ${
                    parsedFinalElectricity !== null && parsedFinalElectricity < electricityBaseline
                      ? inputError
                      : inputOk
                  }`}
                />
                <p className="mt-xs text-caption text-text-muted">
                  {activeProperty.electricityBillingMode === 'metered'
                    ? `Prev ${formatNumber(electricityBaseline)} kWh · used ${formatNumber(electricityConsumed)} kWh @ ${formatKes(activeProperty.electricityRatePerKwh ?? 0)}/kWh = ${formatKes(electricityCharge)}`
                    : activeProperty.electricityBillingMode === 'fixed'
                      ? `Flat fee = ${formatKes(electricityCharge)}`
                      : 'Direct KPLC tokens · no charge to settle'}
                </p>
              </div>

              <div>
                <label htmlFor="settle-arrears" className="text-caption text-text-muted">
                  Outstanding Rent / Arrears (KES)
                </label>
                <input
                  id="settle-arrears"
                  value={outstandingRent}
                  onChange={(event) =>
                    setOutstandingRent(sanitizeAmountInput(event.target.value, true))
                  }
                  inputMode="decimal"
                  className={`${inputBase} font-mono tabular-nums ${inputOk}`}
                />
                <p className="mt-xs text-caption text-text-muted">
                  Adjust for a mid-month exit or pro-rated rent.
                </p>
              </div>

              <div>
                <label htmlFor="settle-deductions" className="text-caption text-text-muted">
                  Repair / Cleaning Deductions (KES)
                </label>
                <input
                  id="settle-deductions"
                  value={repairDeductions}
                  onChange={(event) => setRepairDeductions(sanitizeAmountInput(event.target.value))}
                  inputMode="decimal"
                  placeholder="e.g. 2500"
                  className={`${inputBase} font-mono tabular-nums ${inputOk}`}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="settle-notes" className="text-caption text-text-muted">
                  Deduction Notes
                </label>
                <input
                  id="settle-notes"
                  value={deductionNotes}
                  onChange={(event) => setDeductionNotes(event.target.value)}
                  placeholder="e.g. Repainting & broken sink tap"
                  className={`${inputBase} ${inputOk}`}
                />
              </div>
            </div>

            <dl className="mt-md space-y-xs rounded-md border border-border bg-surface p-sm font-mono text-caption tabular-nums">
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Water charge</dt>
                <dd className="text-text">{formatKes(waterCharge)}</dd>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Electricity charge</dt>
                <dd className="text-text">{formatKes(electricityCharge)}</dd>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Outstanding rent</dt>
                <dd className="text-text">{formatKes(parsedOutstanding)}</dd>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Repairs / cleaning</dt>
                <dd className="text-text">{formatKes(parsedDeductions)}</dd>
              </div>
              <div className="flex items-center justify-between gap-sm border-t border-border pt-xs">
                <dt className="font-sans text-text">Total charges</dt>
                <dd className="text-text">{formatKes(totalCharges)}</dd>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Less deposit held</dt>
                <dd className="text-success">-{formatKes(parsedDepositHeld)}</dd>
              </div>
            </dl>

            <div
              role="status"
              aria-live="polite"
              className={`mt-md rounded-md border p-md text-label ${
                netSettlement > 0
                  ? 'border-success/50 bg-success/10 text-success'
                  : netSettlement < 0
                    ? 'border-danger/50 bg-danger/10 text-danger'
                    : 'border-success/50 bg-success/10 text-success'
              }`}
            >
              {netSettlement > 0
                ? `Refund Due to Tenant: ${formatKes(netSettlement)}`
                : netSettlement < 0
                  ? `Final Balance Owed by Tenant: ${formatKes(-netSettlement)}`
                  : 'Settled in Full · KES 0'}
            </div>

            {settlementError ? (
              <p className="mt-sm text-caption text-danger">{settlementError}</p>
            ) : null}

            <div className="mt-md flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setSettlementOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleSettle}
                className="border border-warning bg-warning text-text hover:bg-warning/90"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Confirm Vacate &amp; Settle
              </Button>
            </div>
          </section>
        ) : null}

        {settlementConfirmed ? (
          <div className="mt-md space-y-md">
            <section
              aria-label="Tenancy clearance summary"
              className="rounded-md border border-success/40 bg-success/5 p-md"
            >
              <div className="flex flex-wrap items-start justify-between gap-sm">
                <div>
                  <p className="text-caption uppercase tracking-wide text-success">
                    Tenancy clearance &amp; deposit settlement
                  </p>
                  <h3 className="mt-xs text-section text-primary">
                    Unit {settlementConfirmed.unitNumber} cleared
                  </h3>
                </div>
                <span className="rounded-full border border-success/50 bg-surface px-sm py-xs font-mono text-caption text-success">
                  {settlementConfirmed.clearanceReference}
                </span>
              </div>

              <dl className="mt-md space-y-xs font-mono text-caption tabular-nums">
                <div className="flex justify-between gap-sm">
                  <dt className="text-text-muted">Tenant</dt>
                  <dd className="text-right text-text">{settlementConfirmed.tenantName}</dd>
                </div>
                <div className="flex justify-between gap-sm">
                  <dt className="text-text-muted">Move-out date</dt>
                  <dd className="text-right text-text">{formatDate(settlementConfirmed.moveOutDate)}</dd>
                </div>
                <div className="flex justify-between gap-sm">
                  <dt className="text-text-muted">Water</dt>
                  <dd className="text-right text-text">
                    {formatNumber(settlementConfirmed.waterReadingPrevious)} →{' '}
                    {formatNumber(settlementConfirmed.waterReadingFinal)} m³ ·{' '}
                    {formatKes(settlementConfirmed.waterCharge)}
                  </dd>
                </div>
                <div className="flex justify-between gap-sm">
                  <dt className="text-text-muted">KPLC</dt>
                  <dd className="text-right text-text">
                    {formatNumber(settlementConfirmed.electricityReadingPrevious)} →{' '}
                    {formatNumber(settlementConfirmed.electricityReadingFinal)} kWh ·{' '}
                    {formatKes(settlementConfirmed.electricityCharge)}
                  </dd>
                </div>
                <div className="flex justify-between gap-sm">
                  <dt className="text-text-muted">Outstanding rent</dt>
                  <dd className="text-right text-text">
                    {formatKes(settlementConfirmed.outstandingRent)}
                  </dd>
                </div>
                <div className="flex justify-between gap-sm">
                  <dt className="text-text-muted">
                    Deductions{settlementConfirmed.deductionNotes ? ` (${settlementConfirmed.deductionNotes})` : ''}
                  </dt>
                  <dd className="text-right text-text">
                    {formatKes(settlementConfirmed.deductions)}
                  </dd>
                </div>
                <div className="flex justify-between gap-sm border-t border-border pt-xs">
                  <dt className="text-text-muted">Total charges</dt>
                  <dd className="text-right text-text">
                    {formatKes(settlementConfirmed.totalCharges)}
                  </dd>
                </div>
                <div className="flex justify-between gap-sm">
                  <dt className="text-text-muted">Deposit held</dt>
                  <dd className="text-right text-success">
                    -{formatKes(settlementConfirmed.depositHeld)}
                  </dd>
                </div>
              </dl>

              <div
                className={`mt-md rounded-md border p-md text-label ${
                  settlementConfirmed.netSettlement >= 0
                    ? 'border-success/50 bg-success/10 text-success'
                    : 'border-danger/50 bg-danger/10 text-danger'
                }`}
              >
                {settlementConfirmed.netSettlement > 0
                  ? `Refund Due to Tenant: ${formatKes(settlementConfirmed.netSettlement)}`
                  : settlementConfirmed.netSettlement < 0
                    ? `Final Balance Owed by Tenant: ${formatKes(-settlementConfirmed.netSettlement)}`
                    : 'Settled in Full · KES 0'}
              </div>

              <div className="mt-md flex flex-wrap gap-sm">
                <Button variant="secondary" onClick={() => window.print()}>
                  <Printer className="size-4" aria-hidden="true" />
                  Print Clearance
                </Button>
                <a
                  href={clearanceWhatsAppHref ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!clearanceWhatsAppHref}
                  className={`focus-ring inline-flex items-center justify-center gap-sm rounded-md px-md py-sm text-label font-semibold ${
                    clearanceWhatsAppHref
                      ? 'bg-primary text-primary-contrast shadow-card hover:bg-primary-hover'
                      : 'pointer-events-none bg-primary text-primary-contrast opacity-[var(--opacity-disabled)]'
                  }`}
                >
                  <Send className="size-4" aria-hidden="true" />
                  Share on WhatsApp
                </a>
                <Button variant="ghost" onClick={onClose}>
                  Close
                </Button>
              </div>
            </section>

            {createPortal(
              <article className="owner-statement-print print-paper bg-white text-black">
                <header className="flex items-start justify-between gap-lg border-b-2 border-black pb-md">
                  <div>
                    <p className="text-caption uppercase tracking-wide">
                      KodiFlow · Tenancy clearance &amp; deposit settlement
                    </p>
                    <h1 className="mt-xs font-display text-2xl font-semibold">
                      {activeWorkspace.ownerName}
                    </h1>
                    <p className="mt-xs text-label">
                      {activeProperty.name}
                      {activeProperty.location ? ` · ${activeProperty.location}` : ''}
                    </p>
                  </div>
                  <dl className="shrink-0 space-y-xs text-right font-mono text-caption tabular-nums">
                    <div>
                      <dt className="uppercase tracking-wide">Clearance No.</dt>
                      <dd>{settlementConfirmed.clearanceReference}</dd>
                    </div>
                    <div>
                      <dt className="uppercase tracking-wide">Move-out</dt>
                      <dd>{formatDate(settlementConfirmed.moveOutDate)}</dd>
                    </div>
                    <div>
                      <dt className="uppercase tracking-wide">Issued</dt>
                      <dd>{formatDate(settlementConfirmed.settledAt)}</dd>
                    </div>
                  </dl>
                </header>

                <section className="mt-md grid gap-sm text-caption sm:grid-cols-2">
                  <dl>
                    <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
                      <dt>Unit</dt>
                      <dd className="font-semibold">{settlementConfirmed.unitNumber}</dd>
                    </div>
                    <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
                      <dt>Tenant</dt>
                      <dd>{settlementConfirmed.tenantName}</dd>
                    </div>
                    <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
                      <dt>Phone</dt>
                      <dd>{settlementConfirmed.tenantPhone || '—'}</dd>
                    </div>
                  </dl>
                  <dl>
                    <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
                      <dt>Water</dt>
                      <dd>
                        {formatNumber(settlementConfirmed.waterReadingPrevious)} →{' '}
                        {formatNumber(settlementConfirmed.waterReadingFinal)} m³
                      </dd>
                    </div>
                    <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
                      <dt>KPLC</dt>
                      <dd>
                        {formatNumber(settlementConfirmed.electricityReadingPrevious)} →{' '}
                        {formatNumber(settlementConfirmed.electricityReadingFinal)} kWh
                      </dd>
                    </div>
                    <div className="flex justify-between gap-sm border-b border-black/30 py-xs">
                      <dt>Deposit held</dt>
                      <dd>{formatKes(settlementConfirmed.depositHeld)}</dd>
                    </div>
                  </dl>
                </section>

                <table className="mt-md w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b-2 border-black">
                      <th className="py-xs pr-sm">Item</th>
                      <th className="py-xs pr-sm text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    <tr className="border-b border-black/30">
                      <td className="py-xs pr-sm font-sans">Water charge</td>
                      <td className="py-xs pr-sm text-right">{formatKes(settlementConfirmed.waterCharge)}</td>
                    </tr>
                    <tr className="border-b border-black/30">
                      <td className="py-xs pr-sm font-sans">Electricity charge</td>
                      <td className="py-xs pr-sm text-right">
                        {formatKes(settlementConfirmed.electricityCharge)}
                      </td>
                    </tr>
                    <tr className="border-b border-black/30">
                      <td className="py-xs pr-sm font-sans">Outstanding rent / arrears</td>
                      <td className="py-xs pr-sm text-right">
                        {formatKes(settlementConfirmed.outstandingRent)}
                      </td>
                    </tr>
                    <tr className="border-b border-black/30">
                      <td className="py-xs pr-sm font-sans">
                        Repairs / cleaning
                        {settlementConfirmed.deductionNotes
                          ? ` · ${settlementConfirmed.deductionNotes}`
                          : ''}
                      </td>
                      <td className="py-xs pr-sm text-right">
                        {formatKes(settlementConfirmed.deductions)}
                      </td>
                    </tr>
                    <tr className="border-b border-black/30 font-semibold">
                      <td className="py-xs pr-sm font-sans">Total charges</td>
                      <td className="py-xs pr-sm text-right">
                        {formatKes(settlementConfirmed.totalCharges)}
                      </td>
                    </tr>
                    <tr className="border-b border-black/30">
                      <td className="py-xs pr-sm font-sans">Less deposit held</td>
                      <td className="py-xs pr-sm text-right">
                        -{formatKes(settlementConfirmed.depositHeld)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <section className="mt-md flex items-end justify-between gap-md border-t-2 border-black pt-md">
                  <p className="text-caption">
                    The unit has been cleared and returned to the roster as vacant. Meter
                    baselines were reset to the final readings above.
                  </p>
                  <div className="rounded-sm border-2 border-black px-md py-sm text-center">
                    <p className="text-caption uppercase tracking-wide">
                      {settlementConfirmed.netSettlement >= 0 ? 'Refund due' : 'Balance owed'}
                    </p>
                    <p className="font-mono text-lg font-semibold tabular-nums">
                      {settlementConfirmed.netSettlement === 0
                        ? 'SETTLED · KES 0'
                        : formatKes(Math.abs(settlementConfirmed.netSettlement))}
                    </p>
                  </div>
                </section>

                <footer className="mt-md border-t border-black/30 pt-sm text-caption">
                  Computer-generated clearance from KodiFlow · {activeWorkspace.ownerName} ·{' '}
                  {formatDate(settlementConfirmed.settledAt)}
                </footer>
              </article>,
              document.body,
            )}
          </div>
        ) : null}

        {settlementConfirmed ? null : (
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

          {isEdit && existing ? (
            <div className="rounded-md border border-border bg-background p-sm">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <div className="min-w-0">
                  <p className="text-label text-text">Tenant sign-in account</p>
                  <p className="text-caption font-normal text-text-muted">
                    {normalizeKenyanPhone(tenantPhone)
                      ? `Reset the PIN / password for ${tenantPhone.trim()}. The tenant can create a fresh one right away.`
                      : 'Add a valid primary tenant phone to manage their sign-in account.'}
                  </p>
                </div>
                {normalizeKenyanPhone(tenantPhone) ? (
                  <ConfirmDeleteButton
                    onConfirm={() => {
                      void handleResetTenantAccount()
                    }}
                    label="Reset Tenant Account"
                    confirmLabel="Confirm Reset?"
                    ariaLabel={`Reset tenant account for unit ${existing.unitNumber}`}
                    className="shrink-0"
                  />
                ) : null}
              </div>
              {accountResetBusy ? (
                <p className="mt-xs text-caption text-text-muted">Resetting…</p>
              ) : null}
              {accountResetMessage ? (
                <p className="mt-xs text-caption text-success">{accountResetMessage}</p>
              ) : null}
              {accountResetError ? (
                <p className="mt-xs text-caption text-danger">{accountResetError}</p>
              ) : null}
            </div>
          ) : null}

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
                    setNationalId(event.target.value)
                    clearError('nationalId')
                  }}
                  inputMode="numeric"
                  maxLength={10}
                  autoComplete="off"
                  placeholder="e.g. 12345678"
                  aria-invalid={Boolean(liveNationalIdError || errors.nationalId)}
                  aria-describedby={
                    liveNationalIdError || errors.nationalId
                      ? 'unit-national-id-error'
                      : undefined
                  }
                  className={`${inputBase} font-mono tabular-nums ${
                    liveNationalIdError || errors.nationalId ? inputError : inputOk
                  }`}
                />
                {liveNationalIdError || errors.nationalId ? (
                  <p id="unit-national-id-error" className="mt-xs text-caption text-danger">
                    {liveNationalIdError ?? errors.nationalId}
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
        )}
      </motion.div>
    </div>
  )
}
