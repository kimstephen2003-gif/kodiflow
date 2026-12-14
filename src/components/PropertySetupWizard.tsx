import { useMemo, useState, type ChangeEvent } from 'react'
import {
  Building2,
  Check,
  Download,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { useKodi } from '../context/KodiContext'
import { formatKes } from '../lib/format'
import {
  isValidKenyanPhone,
  parseAmountInput,
  sanitizeAmountInput,
  sanitizeDigitsInput,
  sanitizePhoneInput,
} from '../lib/validation'
import {
  KENYAN_BANKS,
  type AddUnitInput,
  type BillingMode,
  type SettlementType,
} from '../types/kodi'

interface PropertySetupWizardProps {
  onClose: () => void
}

interface DraftCharge {
  id: string
  label: string
  amount: string
}

interface FloorRow {
  id: string
  floor: string
  prefix: string
  start: string
  end: string
  unitType: string
  rent: string
}

interface CsvIssue {
  line: number
  message: string
}

interface CsvUnitResult {
  units: AddUnitInput[]
  issues: CsvIssue[]
}

const unitTypeOptions = [
  'Bedsitter',
  '1 Bedroom',
  '2 Bedroom',
  '3 Bedroom',
  'Shop',
  'Hostel Room',
]

const SAMPLE_CSV = [
  'unitCode,floor,unitType,rent,tenantName,phone,secondaryPhone,securityDeposit,openingBalance',
  'A1,1,Bedsitter,8500,Grace Mwangi,+254712345601,+254733444555,8500,0',
  'A2,1,Bedsitter,8500,,,,8500,-500',
  'A3,2,1 Bedroom,14500,Peter Otieno,0712345602,,14500,1200',
].join('\r\n')

const fieldBase =
  'focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted'
const fieldOk = 'border-border hover:border-secondary/40'
const fieldError = 'border-danger hover:border-danger focus-ring-danger'

function fieldClass(hasError: boolean): string {
  return `${fieldBase} ${hasError ? fieldError : fieldOk}`
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="mt-xs text-caption text-danger">
      {message}
    </p>
  ) : null
}

function createRowId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function emptyFloorRow(): FloorRow {
  return {
    id: createRowId('floor'),
    floor: '1',
    prefix: 'A',
    start: '1',
    end: '10',
    unitType: 'Bedsitter',
    rent: '8500',
  }
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
    } else if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (char !== '\r') {
      field += char
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((entry) => entry.some((cell) => cell.trim() !== ''))
}

function parseCsvNumber(raw: string, allowNegative = false): number | null {
  const trimmed = raw.trim()

  if (!trimmed) {
    return null
  }

  if (!/^-?\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return null
  }

  const parsed = Number(trimmed)

  if (!Number.isFinite(parsed)) {
    return null
  }

  if (!allowNegative && parsed < 0) {
    return null
  }

  return parsed
}

function parseUnitCsv(text: string): CsvUnitResult {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''))

  if (rows.length === 0) {
    return { units: [], issues: [{ line: 0, message: 'The CSV is empty.' }] }
  }

  const header = rows[0].map((cell) => cell.trim().toLowerCase())
  const missing = ['unitcode', 'rent'].filter((column) => !header.includes(column))

  if (missing.length > 0) {
    return {
      units: [],
      issues: [
        {
          line: 1,
          message: `Missing required column(s): ${missing.join(', ')}.`,
        },
      ],
    }
  }

  const columnIndex = (key: string) => header.indexOf(key)
  const units: AddUnitInput[] = []
  const issues: CsvIssue[] = []
  const seenCodes = new Set<string>()

  rows.slice(1).forEach((row, offset) => {
    const line = offset + 2
    const cell = (key: string) => {
      const index = columnIndex(key)
      return index >= 0 ? (row[index] ?? '').trim() : ''
    }

    const unitCode = cell('unitcode')

    if (!unitCode) {
      issues.push({ line, message: 'Unit code is required.' })
      return
    }

    if (seenCodes.has(unitCode.toUpperCase())) {
      issues.push({ line, message: `Duplicate unit code ${unitCode}.` })
      return
    }

    const rent = parseCsvNumber(cell('rent'))

    if (rent === null) {
      issues.push({ line, message: 'Rent must be a number of zero or more.' })
      return
    }

    const floorRaw = cell('floor')
    const floor = floorRaw ? Number.parseInt(floorRaw, 10) : 1

    if (!Number.isInteger(floor) || floor < 0) {
      issues.push({ line, message: 'Floor must be a whole number of zero or more.' })
      return
    }

    const phone = sanitizePhoneInput(cell('phone'))

    if (phone && !isValidKenyanPhone(phone)) {
      issues.push({ line, message: `"${cell('phone')}" is not a valid Kenyan phone.` })
      return
    }

    const secondaryPhones = cell('secondaryphone')
      .split(/[;|]/)
      .map((entry) => sanitizePhoneInput(entry.trim()))
      .filter(Boolean)
    const invalidSecondary = secondaryPhones.find((entry) => !isValidKenyanPhone(entry))

    if (invalidSecondary) {
      issues.push({
        line,
        message: `"${invalidSecondary}" is not a valid Kenyan phone.`,
      })
      return
    }

    const securityRaw = cell('securitydeposit')
    const securityDeposit = securityRaw ? parseCsvNumber(securityRaw) : 0

    if (securityDeposit === null) {
      issues.push({ line, message: 'Security deposit must be zero or more.' })
      return
    }

    const openingRaw = cell('openingbalance')
    const openingBalance = openingRaw ? parseCsvNumber(openingRaw, true) : 0

    if (openingBalance === null) {
      issues.push({ line, message: 'Opening balance must be a valid number.' })
      return
    }

    const tenantName = cell('tenantname')
    seenCodes.add(unitCode.toUpperCase())
    units.push({
      unitNumber: unitCode,
      floor,
      type: cell('unittype') || 'Bedsitter',
      rentAmount: rent,
      status: tenantName ? 'occupied' : 'vacant',
      tenantName: tenantName || undefined,
      tenantPhone: phone || undefined,
      secondaryPhones,
      securityDepositHeld: securityDeposit,
      depositAmount: securityDeposit,
      openingBalance,
      waterMeterOpening: 0,
      electricityMeterOpening: 0,
    })
  })

  return { units, issues }
}

function buildBulkUnits(rows: FloorRow[]): { units: AddUnitInput[]; error: string | null } {
  const units: AddUnitInput[] = []
  const seen = new Set<string>()

  for (const row of rows) {
    const prefix = row.prefix.trim().toUpperCase()
    const start = Number.parseInt(row.start, 10)
    const end = Number.parseInt(row.end, 10)
    const floor = Number.parseInt(row.floor, 10)
    const rent = parseAmountInput(sanitizeAmountInput(row.rent))

    if (!prefix) {
      return { units: [], error: 'Each floor needs a unit prefix, e.g. A.' }
    }

    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
      return { units: [], error: 'Enter a valid unit number range (end must be at least start).' }
    }

    if (!Number.isInteger(floor) || floor < 0) {
      return { units: [], error: 'Floor must be a whole number of zero or more.' }
    }

    if (rent === null) {
      return { units: [], error: 'Rent must be zero or more.' }
    }

    for (let number = start; number <= end; number += 1) {
      const code = `${prefix}${number}`

      if (seen.has(code)) {
        return { units: [], error: `Unit ${code} would be created twice.` }
      }

      seen.add(code)
      units.push({
        unitNumber: code,
        floor,
        type: row.unitType || 'Bedsitter',
        rentAmount: rent,
        status: 'vacant',
        waterMeterOpening: 0,
        electricityMeterOpening: 0,
      })
    }
  }

  if (units.length === 0) {
    return { units: [], error: 'Add at least one unit.' }
  }

  if (units.length > 500) {
    return { units: [], error: 'Create at most 500 units in one import.' }
  }

  return { units, error: null }
}

export function PropertySetupWizard({ onClose }: PropertySetupWizardProps) {
  const { addProperty, activeWorkspace } = useKodi()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState('')
  const [plotOrBuildingNo, setPlotOrBuildingNo] = useState('')
  const [streetOrRoad, setStreetOrRoad] = useState('')
  const [areaOrEstate, setAreaOrEstate] = useState('')
  const [townAndCounty, setTownAndCounty] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [waterRate, setWaterRate] = useState('150')
  const [kplcMode, setKplcMode] = useState<BillingMode>('metered')
  const [kplcRate, setKplcRate] = useState('28')
  const [fixedElectricityFee, setFixedElectricityFee] = useState('')
  const [garbageFee, setGarbageFee] = useState('300')
  const [draftCharges, setDraftCharges] = useState<DraftCharge[]>([])

  const [settlementType, setSettlementType] = useState<SettlementType>('paybill')
  const [payingBank, setPayingBank] = useState('')
  const [accountOrShortcode, setAccountOrShortcode] = useState('')
  const [latePenaltyPercent, setLatePenaltyPercent] = useState('0')

  const [unitMode, setUnitMode] = useState<'bulk' | 'csv'>('bulk')
  const [floorRows, setFloorRows] = useState<FloorRow[]>([emptyFloorRow()])
  const [csvText, setCsvText] = useState('')
  const [csvFileName, setCsvFileName] = useState('')

  const bulkResult = useMemo(() => buildBulkUnits(floorRows), [floorRows])
  const csvResult = useMemo(() => parseUnitCsv(csvText), [csvText])

  const cleanCharges = draftCharges
    .map((charge) => ({
      id: charge.id,
      label: charge.label.trim(),
      amount: parseAmountInput(sanitizeAmountInput(charge.amount)) ?? 0,
    }))
    .filter((charge) => charge.label.length > 0 && charge.amount > 0)

  function updateCharge(id: string, patch: Partial<DraftCharge>) {
    setDraftCharges((current) =>
      current.map((charge) => (charge.id === id ? { ...charge, ...patch } : charge)),
    )
  }

  function updateFloorRow(id: string, patch: Partial<FloorRow>) {
    setFloorRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    )
  }

  function validateStep1(): boolean {
    const next: Record<string, string> = {}

    if (!name.trim()) {
      next.name = 'Property name is required.'
    }

    if (contactPhone.trim() && !isValidKenyanPhone(contactPhone)) {
      next.contactPhone = 'Enter a valid Kenyan mobile number, e.g. +254712345678.'
    }

    if (parseAmountInput(waterRate) === null) {
      next.waterRate = 'Enter a valid water tariff (KES per m³).'
    }

    if (kplcMode === 'metered' && parseAmountInput(kplcRate) === null) {
      next.kplcRate = 'Enter a valid KPLC rate (KES per kWh).'
    }

    if (kplcMode === 'fixed' && parseAmountInput(fixedElectricityFee) === null) {
      next.fixedElectricityFee = 'Enter a valid fixed electricity fee.'
    }

    if (parseAmountInput(garbageFee) === null) {
      next.garbageFee = 'Enter a valid monthly garbage fee.'
    }

    for (const charge of draftCharges) {
      if (charge.label.trim() && parseAmountInput(sanitizeAmountInput(charge.amount)) === null) {
        next[`charge-${charge.id}`] = 'Enter a valid amount for this charge.'
      }
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  function validateStep2(): boolean {
    const next: Record<string, string> = {}

    if (accountOrShortcode.trim()) {
      if (settlementType === 'bank') {
        if (!/^\d+$/.test(accountOrShortcode.trim())) {
          next.accountOrShortcode = 'Bank account numbers must be digits only.'
        }
      } else if (!/^\d{5,7}$/.test(accountOrShortcode.trim())) {
        next.accountOrShortcode =
          settlementType === 'paybill'
            ? 'Paybill numbers must be 5 to 7 digits.'
            : 'Till numbers must be 5 to 7 digits.'
      }
    }

    const penalty = latePenaltyPercent.trim() === '' ? 0 : Number(latePenaltyPercent)

    if (!Number.isFinite(penalty) || penalty < 0) {
      next.latePenalty = 'Late penalty must be zero or more.'
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  function validateStep3(): boolean {
    const next: Record<string, string> = {}

    if (unitMode === 'bulk') {
      if (bulkResult.error) {
        next.units = bulkResult.error
      }
    } else if (!csvText.trim()) {
      next.csv = 'Upload or paste a CSV file.'
    } else if (csvResult.units.length === 0) {
      next.csv = csvResult.issues[0]?.message ?? 'No valid rows found in the CSV.'
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  function goNext() {
    setFormError('')

    if (step === 1 && !validateStep1()) {
      return
    }

    if (step === 2 && !validateStep2()) {
      return
    }

    setStep(step === 1 ? 2 : 3)
  }

  function handleFinish() {
    setFormError('')

    if (!validateStep3()) {
      return
    }

    const units = unitMode === 'bulk' ? bulkResult.units : csvResult.units
    const location =
      [areaOrEstate.trim(), townAndCounty.trim()].filter(Boolean).join(', ') ||
      activeWorkspace.location

    setBusy(true)

    try {
      addProperty(
        {
          name: name.trim(),
          location,
          waterRatePerCubicMeter: parseAmountInput(waterRate) ?? 0,
          electricityBillingMode: kplcMode,
          electricityRatePerKwh: kplcMode === 'metered' ? parseAmountInput(kplcRate) : null,
          fixedElectricityFee:
            kplcMode === 'fixed' ? parseAmountInput(fixedElectricityFee) : null,
          garbageFeeMonthly: parseAmountInput(garbageFee) ?? 0,
          plotOrBuildingNo,
          streetOrRoad,
          areaOrEstate,
          townAndCounty,
          contactPhone,
          customRecurringCharges: cleanCharges,
          settlementType,
          payingBank,
          accountOrShortcode,
          latePenaltyPercent:
            latePenaltyPercent.trim() === '' ? 0 : Number(latePenaltyPercent),
        },
        units,
      )
      onClose()
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not create the property.',
      )
      setBusy(false)
    }
  }

  function handleCsvFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    const reader = new FileReader()

    reader.onload = () => {
      setCsvText(typeof reader.result === 'string' ? reader.result : '')
      setCsvFileName(file.name)
      setErrors((current) => ({ ...current, csv: undefined }))
    }
    reader.readAsText(file)
    event.target.value = ''
  }

  function downloadSampleCsv() {
    const blob = new Blob([`\uFEFF${SAMPLE_CSV}`], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')

    anchor.href = url
    anchor.download = 'kodiflow-units-sample.csv'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  const stepLabels = ['Property & Tariffs', 'Settlement', 'Units']
  const plannedUnits =
    unitMode === 'bulk' ? bulkResult.units.length : csvResult.units.length

  return (
    <ModalShell
      titleId="property-wizard-title"
      kicker={`${activeWorkspace.portfolioName || 'New portfolio'} · 3-minute setup`}
      title="New Property Setup Wizard"
      icon={Building2}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <ol className="mt-md grid grid-cols-3 gap-xs" aria-label="Setup steps">
        {stepLabels.map((label, index) => {
          const value = (index + 1) as 1 | 2 | 3
          const isActive = step === value
          const isDone = step > value
          return (
            <li
              key={label}
              aria-current={isActive ? 'step' : undefined}
              className={`flex items-center gap-xs rounded-md border px-sm py-xs text-caption ${
                isActive
                  ? 'border-accent/50 bg-accent-soft text-accent-text'
                  : isDone
                    ? 'border-success/30 bg-success/10 text-success'
                    : 'border-border bg-background text-text-muted'
              }`}
            >
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full text-caption ${
                  isActive
                    ? 'bg-accent text-accent-text dark:text-primary-contrast'
                    : isDone
                      ? 'bg-success text-primary-contrast dark:text-accent-text'
                      : 'bg-surface-subtle text-text-muted'
                }`}
              >
                {isDone ? <Check className="size-3" aria-hidden="true" /> : value}
              </span>
              <span className="truncate">{label}</span>
            </li>
          )
        })}
      </ol>

      {step === 1 ? (
        <div className="mt-md space-y-md">
          <div className="grid gap-md sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="wizard-name" className="text-caption text-text-muted">
                Property Name
              </label>
              <input
                id="wizard-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setErrors((current) => ({ ...current, name: undefined }))
                }}
                placeholder="e.g. Acacia Heights"
                autoFocus
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'wizard-name-error' : undefined}
                className={fieldClass(Boolean(errors.name))}
              />
              <FieldError id="wizard-name-error" message={errors.name} />
            </div>

            <div>
              <label htmlFor="wizard-plot" className="text-caption text-text-muted">
                Plot / Building No.
              </label>
              <input
                id="wizard-plot"
                value={plotOrBuildingNo}
                onChange={(event) => setPlotOrBuildingNo(event.target.value)}
                placeholder="e.g. Plot 142"
                className={fieldClass(false)}
              />
            </div>
            <div>
              <label htmlFor="wizard-street" className="text-caption text-text-muted">
                Street / Road
              </label>
              <input
                id="wizard-street"
                value={streetOrRoad}
                onChange={(event) => setStreetOrRoad(event.target.value)}
                placeholder="e.g. Thika Road"
                className={fieldClass(false)}
              />
            </div>
            <div>
              <label htmlFor="wizard-area" className="text-caption text-text-muted">
                Area / Estate
              </label>
              <input
                id="wizard-area"
                value={areaOrEstate}
                onChange={(event) => setAreaOrEstate(event.target.value)}
                placeholder="e.g. Ruiru"
                className={fieldClass(false)}
              />
            </div>
            <div>
              <label htmlFor="wizard-town" className="text-caption text-text-muted">
                Town &amp; County
              </label>
              <input
                id="wizard-town"
                value={townAndCounty}
                onChange={(event) => setTownAndCounty(event.target.value)}
                placeholder="e.g. Kiambu County"
                className={fieldClass(false)}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="wizard-contact" className="text-caption text-text-muted">
                Contact Phone
              </label>
              <input
                id="wizard-contact"
                value={contactPhone}
                onChange={(event) => {
                  setContactPhone(sanitizePhoneInput(event.target.value))
                  setErrors((current) => ({ ...current, contactPhone: undefined }))
                }}
                inputMode="tel"
                placeholder="e.g. +254712345678"
                aria-invalid={Boolean(errors.contactPhone)}
                aria-describedby={
                  errors.contactPhone ? 'wizard-contact-error' : undefined
                }
                className={`${fieldClass(Boolean(errors.contactPhone))} font-mono tabular-nums`}
              />
              <FieldError id="wizard-contact-error" message={errors.contactPhone} />
            </div>
          </div>

          <fieldset className="rounded-md border border-border p-sm">
            <legend className="px-xs text-caption uppercase tracking-wide text-text-muted">
              Utility Tariffs
            </legend>
            <div className="grid gap-md sm:grid-cols-3">
              <div>
                <label htmlFor="wizard-water" className="text-caption text-text-muted">
                  Water (KES/m³)
                </label>
                <input
                  id="wizard-water"
                  value={waterRate}
                  onChange={(event) => {
                    setWaterRate(sanitizeAmountInput(event.target.value))
                    setErrors((current) => ({ ...current, waterRate: undefined }))
                  }}
                  inputMode="decimal"
                  aria-invalid={Boolean(errors.waterRate)}
                  className={`${fieldClass(Boolean(errors.waterRate))} font-mono tabular-nums`}
                />
                <FieldError id="wizard-water-error" message={errors.waterRate} />
              </div>
              <div>
                <label htmlFor="wizard-garbage" className="text-caption text-text-muted">
                  Garbage (KES/mo)
                </label>
                <input
                  id="wizard-garbage"
                  value={garbageFee}
                  onChange={(event) => {
                    setGarbageFee(sanitizeAmountInput(event.target.value))
                    setErrors((current) => ({ ...current, garbageFee: undefined }))
                  }}
                  inputMode="decimal"
                  aria-invalid={Boolean(errors.garbageFee)}
                  className={`${fieldClass(Boolean(errors.garbageFee))} font-mono tabular-nums`}
                />
                <FieldError id="wizard-garbage-error" message={errors.garbageFee} />
              </div>
              <div>
                <label htmlFor="wizard-kplc-mode" className="text-caption text-text-muted">
                  KPLC Mode
                </label>
                <select
                  id="wizard-kplc-mode"
                  value={kplcMode}
                  onChange={(event) => setKplcMode(event.target.value as BillingMode)}
                  className={fieldClass(false)}
                >
                  <option value="metered">Sub-metered (per kWh)</option>
                  <option value="fixed">Fixed flat fee</option>
                  <option value="direct_token">Direct KPLC tokens</option>
                </select>
              </div>
              {kplcMode === 'metered' ? (
                <div>
                  <label htmlFor="wizard-kplc-rate" className="text-caption text-text-muted">
                    KPLC Rate (KES/kWh)
                  </label>
                  <input
                    id="wizard-kplc-rate"
                    value={kplcRate}
                    onChange={(event) => {
                      setKplcRate(sanitizeAmountInput(event.target.value))
                      setErrors((current) => ({ ...current, kplcRate: undefined }))
                    }}
                    inputMode="decimal"
                    aria-invalid={Boolean(errors.kplcRate)}
                    className={`${fieldClass(Boolean(errors.kplcRate))} font-mono tabular-nums`}
                  />
                  <FieldError id="wizard-kplc-rate-error" message={errors.kplcRate} />
                </div>
              ) : null}
              {kplcMode === 'fixed' ? (
                <div>
                  <label htmlFor="wizard-fixed-fee" className="text-caption text-text-muted">
                    Fixed Electricity Fee (KES/mo)
                  </label>
                  <input
                    id="wizard-fixed-fee"
                    value={fixedElectricityFee}
                    onChange={(event) => {
                      setFixedElectricityFee(sanitizeAmountInput(event.target.value))
                      setErrors((current) => ({
                        ...current,
                        fixedElectricityFee: undefined,
                      }))
                    }}
                    inputMode="decimal"
                    aria-invalid={Boolean(errors.fixedElectricityFee)}
                    className={`${fieldClass(Boolean(errors.fixedElectricityFee))} font-mono tabular-nums`}
                  />
                  <FieldError
                    id="wizard-fixed-fee-error"
                    message={errors.fixedElectricityFee}
                  />
                </div>
              ) : null}
            </div>
          </fieldset>

          <fieldset className="rounded-md border border-border p-sm">
            <legend className="px-xs text-caption uppercase tracking-wide text-text-muted">
              Custom Recurring Charges
            </legend>
            {draftCharges.length === 0 ? (
              <p className="text-caption text-text-muted">No custom charges yet.</p>
            ) : (
              <div className="space-y-sm">
                {draftCharges.map((charge) => (
                  <div key={charge.id} className="flex items-end gap-sm">
                    <div className="flex-1">
                      <label
                        htmlFor={`wizard-charge-${charge.id}`}
                        className="text-caption text-text-muted"
                      >
                        Label
                      </label>
                      <input
                        id={`wizard-charge-${charge.id}`}
                        value={charge.label}
                        onChange={(event) =>
                          updateCharge(charge.id, { label: event.target.value })
                        }
                        placeholder="e.g. Security"
                        className={fieldClass(false)}
                      />
                    </div>
                    <div className="w-32">
                      <label
                        htmlFor={`wizard-charge-amount-${charge.id}`}
                        className="text-caption text-text-muted"
                      >
                        KES/mo
                      </label>
                      <input
                        id={`wizard-charge-amount-${charge.id}`}
                        value={charge.amount}
                        onChange={(event) =>
                          updateCharge(charge.id, {
                            amount: sanitizeAmountInput(event.target.value),
                          })
                        }
                        inputMode="decimal"
                        placeholder="0"
                        aria-invalid={Boolean(errors[`charge-${charge.id}`])}
                        className={`${fieldClass(Boolean(errors[`charge-${charge.id}`]))} font-mono tabular-nums`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftCharges((current) =>
                          current.filter((entry) => entry.id !== charge.id),
                        )
                      }
                      aria-label={`Remove ${charge.label || 'charge'}`}
                      className="focus-ring mb-px inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border text-text-muted hover:border-danger/50 hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                setDraftCharges((current) => [
                  ...current,
                  { id: createRowId('charge'), label: '', amount: '' },
                ])
              }
              className="focus-ring mt-sm inline-flex items-center gap-xs rounded-md border border-dashed border-border px-sm py-xs text-caption text-text-muted hover:border-secondary/40 hover:text-text"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add charge
            </button>
          </fieldset>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="mt-md space-y-md">
          <p className="text-body text-text-muted">
            Choose where tenants settle rent for this building. Account codes on the SMS
            reconciler are matched to unit codes automatically.
          </p>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="wizard-settlement" className="text-caption text-text-muted">
                Settlement Type
              </label>
              <select
                id="wizard-settlement"
                value={settlementType}
                onChange={(event) => {
                  const nextType = event.target.value as SettlementType
                  setSettlementType(nextType)
                  if (nextType !== 'bank') {
                    setPayingBank('')
                  }
                }}
                className={fieldClass(false)}
              >
                <option value="bank">Bank Account</option>
                <option value="paybill">M-Pesa Paybill</option>
                <option value="till">M-Pesa Till</option>
              </select>
            </div>

            {settlementType === 'bank' ? (
              <div>
                <label htmlFor="wizard-bank" className="text-caption text-text-muted">
                  Paying Bank
                </label>
                <select
                  id="wizard-bank"
                  value={payingBank}
                  onChange={(event) => setPayingBank(event.target.value)}
                  className={fieldClass(false)}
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
              <label htmlFor="wizard-account" className="text-caption text-text-muted">
                {settlementType === 'bank'
                  ? 'Bank Account Number'
                  : settlementType === 'paybill'
                    ? 'M-Pesa Paybill Number'
                    : 'Buy Goods Till Number'}
              </label>
              <input
                id="wizard-account"
                value={accountOrShortcode}
                onChange={(event) => {
                  setAccountOrShortcode(sanitizeDigitsInput(event.target.value, 20))
                  setErrors((current) => ({ ...current, accountOrShortcode: undefined }))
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
                  errors.accountOrShortcode ? 'wizard-account-error' : undefined
                }
                className={`${fieldClass(Boolean(errors.accountOrShortcode))} font-mono tabular-nums`}
              />
              <FieldError id="wizard-account-error" message={errors.accountOrShortcode} />
            </div>

            <div>
              <label htmlFor="wizard-penalty" className="text-caption text-text-muted">
                Late Penalty (%)
              </label>
              <input
                id="wizard-penalty"
                value={latePenaltyPercent}
                onChange={(event) => {
                  setLatePenaltyPercent(sanitizeAmountInput(event.target.value))
                  setErrors((current) => ({ ...current, latePenalty: undefined }))
                }}
                inputMode="decimal"
                placeholder="e.g. 5"
                aria-invalid={Boolean(errors.latePenalty)}
                aria-describedby={errors.latePenalty ? 'wizard-penalty-error' : undefined}
                className={`${fieldClass(Boolean(errors.latePenalty))} font-mono tabular-nums`}
              />
              <FieldError id="wizard-penalty-error" message={errors.latePenalty} />
            </div>
          </div>

          <p className="rounded-sm border border-border bg-background p-sm text-caption text-text-muted">
            Settlement details appear on tenant invoices and arrears reminders. You can change
            them later in Building Settings.
          </p>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="mt-md space-y-md">
          <div className="grid grid-cols-2 gap-xs" role="group" aria-label="Unit creation mode">
            {(
              [
                { value: 'bulk', label: 'Floor-by-Floor Creator' },
                { value: 'csv', label: 'Bulk CSV Migration' },
              ] as const
            ).map((option) => {
              const isActive = unitMode === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setUnitMode(option.value)
                    setErrors((current) => ({ ...current, units: undefined, csv: undefined }))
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

          {unitMode === 'bulk' ? (
            <div className="space-y-sm">
              {floorRows.map((row) => (
                <div
                  key={row.id}
                  className="rounded-md border border-border bg-background p-sm"
                >
                  <div className="grid gap-sm sm:grid-cols-7">
                    <div className="sm:col-span-1">
                      <label
                        htmlFor={`floor-${row.id}`}
                        className="text-caption text-text-muted"
                      >
                        Floor
                      </label>
                      <input
                        id={`floor-${row.id}`}
                        value={row.floor}
                        onChange={(event) =>
                          updateFloorRow(row.id, {
                            floor: sanitizeDigitsInput(event.target.value, 2),
                          })
                        }
                        inputMode="numeric"
                        className={`${fieldClass(false)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`prefix-${row.id}`}
                        className="text-caption text-text-muted"
                      >
                        Prefix
                      </label>
                      <input
                        id={`prefix-${row.id}`}
                        value={row.prefix}
                        onChange={(event) =>
                          updateFloorRow(row.id, { prefix: event.target.value.toUpperCase() })
                        }
                        placeholder="A"
                        className={`${fieldClass(false)} font-mono uppercase`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`start-${row.id}`}
                        className="text-caption text-text-muted"
                      >
                        From
                      </label>
                      <input
                        id={`start-${row.id}`}
                        value={row.start}
                        onChange={(event) =>
                          updateFloorRow(row.id, {
                            start: sanitizeDigitsInput(event.target.value, 3),
                          })
                        }
                        inputMode="numeric"
                        className={`${fieldClass(false)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor={`end-${row.id}`} className="text-caption text-text-muted">
                        To
                      </label>
                      <input
                        id={`end-${row.id}`}
                        value={row.end}
                        onChange={(event) =>
                          updateFloorRow(row.id, {
                            end: sanitizeDigitsInput(event.target.value, 3),
                          })
                        }
                        inputMode="numeric"
                        className={`${fieldClass(false)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`type-${row.id}`}
                        className="text-caption text-text-muted"
                      >
                        Type
                      </label>
                      <select
                        id={`type-${row.id}`}
                        value={row.unitType}
                        onChange={(event) =>
                          updateFloorRow(row.id, { unitType: event.target.value })
                        }
                        className={fieldClass(false)}
                      >
                        {unitTypeOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`rent-${row.id}`} className="text-caption text-text-muted">
                        Rent (KES)
                      </label>
                      <input
                        id={`rent-${row.id}`}
                        value={row.rent}
                        onChange={(event) =>
                          updateFloorRow(row.id, {
                            rent: sanitizeAmountInput(event.target.value),
                          })
                        }
                        inputMode="decimal"
                        className={`${fieldClass(false)} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() =>
                          setFloorRows((current) =>
                            current.length === 1
                              ? current
                              : current.filter((entry) => entry.id !== row.id),
                          )
                        }
                        disabled={floorRows.length === 1}
                        aria-label="Remove floor"
                        className="focus-ring inline-flex size-9 items-center justify-center rounded-md border border-border text-text-muted hover:border-danger/50 hover:text-danger disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => setFloorRows((current) => [...current, emptyFloorRow()])}
                className="focus-ring inline-flex items-center gap-xs rounded-md border border-dashed border-border px-sm py-xs text-caption text-text-muted hover:border-secondary/40 hover:text-text"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add another floor
              </button>

              <div
                aria-live="polite"
                className={`rounded-md border p-sm text-caption ${
                  bulkResult.error
                    ? 'border-danger/30 bg-danger/10 text-danger'
                    : 'border-success/30 bg-success/10 text-success'
                }`}
              >
                {bulkResult.error
                  ? bulkResult.error
                  : `${bulkResult.units.length} units ready · ${formatKes(
                      bulkResult.units.reduce((sum, unit) => sum + unit.rentAmount, 0),
                    )} expected monthly rent`}
              </div>
              <FieldError id="wizard-units-error" message={errors.units} />
            </div>
          ) : (
            <div className="space-y-sm">
              <div className="flex flex-wrap items-center gap-sm">
                <label
                  htmlFor="wizard-csv-file"
                  className="focus-ring inline-flex cursor-pointer items-center gap-xs rounded-md border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-secondary/40 hover:text-text"
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  Choose CSV file
                </label>
                <input
                  id="wizard-csv-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFile}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={downloadSampleCsv}
                  className="focus-ring inline-flex items-center gap-xs rounded-md border border-accent/50 bg-accent-soft px-sm py-xs text-caption text-accent-text hover:border-accent"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Download Sample CSV
                </button>
                {csvFileName ? (
                  <span className="text-caption text-text-muted">{csvFileName}</span>
                ) : null}
              </div>

              <div>
                <label htmlFor="wizard-csv-text" className="text-caption text-text-muted">
                  CSV contents
                </label>
                <textarea
                  id="wizard-csv-text"
                  value={csvText}
                  onChange={(event) => {
                    setCsvText(event.target.value)
                    setCsvFileName('')
                    setErrors((current) => ({ ...current, csv: undefined }))
                  }}
                  rows={6}
                  placeholder="unitCode,floor,unitType,rent,tenantName,phone,secondaryPhone,securityDeposit,openingBalance"
                  className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm font-mono text-caption text-text placeholder:text-text-muted hover:border-secondary/40"
                />
              </div>

              {csvText.trim() ? (
                <div
                  aria-live="polite"
                  className={`rounded-md border p-sm text-caption ${
                    csvResult.units.length > 0
                      ? 'border-success/30 bg-success/10 text-success'
                      : 'border-danger/30 bg-danger/10 text-danger'
                  }`}
                >
                  {csvResult.units.length > 0
                    ? `${csvResult.units.length} valid unit rows ready to import${
                        csvResult.issues.length > 0
                          ? ` · ${csvResult.issues.length} rows rejected`
                          : ''
                      }.`
                    : 'No valid rows found yet.'}
                </div>
              ) : null}

              {csvResult.issues.length > 0 ? (
                <ul className="max-h-40 space-y-xs overflow-y-auto rounded-sm border border-danger/30 bg-danger/10 p-sm text-caption text-danger">
                  {csvResult.issues.map((issue) => (
                    <li key={`${issue.line}-${issue.message}`}>
                      {issue.line > 0 ? `Line ${issue.line}: ` : ''}
                      {issue.message}
                    </li>
                  ))}
                </ul>
              ) : null}
              <FieldError id="wizard-csv-error" message={errors.csv} />
            </div>
          )}

          <div className="rounded-md border border-accent/40 bg-accent-soft p-sm text-caption text-accent-text">
            <p className="inline-flex items-center gap-xs">
              <Layers className="size-3.5" aria-hidden="true" />
              {plannedUnits} {plannedUnits === 1 ? 'unit' : 'units'} will be created under{' '}
              {name.trim() || 'the new property'}.
            </p>
          </div>
        </div>
      ) : null}

      {formError ? <p className="mt-sm text-caption text-danger">{formError}</p> : null}

      <div className="mt-md flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:items-center sm:justify-between">
        <Button
          variant="secondary"
          onClick={() => {
            if (step === 1) {
              onClose()
            } else {
              setStep(step === 3 ? 2 : 1)
              setErrors({})
            }
          }}
          disabled={busy}
        >
          {step === 1 ? 'Cancel' : 'Back'}
        </Button>
        {step < 3 ? (
          <Button onClick={goNext}>
            Next
          </Button>
        ) : (
          <Button
            onClick={handleFinish}
            disabled={busy}
            className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            <Check className="size-4" aria-hidden="true" />
            {busy ? 'Creating…' : `Create Property & ${plannedUnits} Units`}
          </Button>
        )}
      </div>
    </ModalShell>
  )
}
