import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Camera,
  Check,
  Copy,
  FilePenLine,
  LogOut,
  MessageCircle,
  Pencil,
  Printer,
  Trash2,
  X,
} from 'lucide-react'
import { PopIn, SwingHover } from './AttentionSeekers'
import { Button } from './Button'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { MagneticButton } from './MotionPrimitives'
import { MeterPhotoLightbox } from './MeterPhotoLightbox'
import { MoveOutSettlementModal } from './MoveOutSettlementModal'
import { ReceiptPrintModal } from './ReceiptPrintModal'
import { StatusBadge } from './StatusBadge'
import { TenancyAgreementModal } from './TenancyAgreementModal'
import { UnitFormModal } from './UnitFormModal'
import { UnitPhotosManager } from './UnitPhotosManager'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import type { MeterPhotoProof, Payment, PaymentMethod } from '../types/kodi'

interface InvoiceDrawerProps {
  unitId: string
  focusSection?: 'photos' | null
  onClose: () => void
}

interface InvoiceDrawerShellProps {
  unitId: string | null
  focusSection?: 'photos' | null
  onClose: () => void
}

interface PaymentErrors {
  amount?: string
  reference?: string
  form?: string
}

const methodOptions: { value: PaymentMethod; label: string }[] = [
  { value: 'M-Pesa', label: 'M-Pesa' },
  { value: 'Bank Transfer', label: 'Bank' },
  { value: 'Cash', label: 'Cash' },
]

function normalizeKenyanPhone(raw: string | null | undefined): string {
  const digits = (raw ?? '').replace(/\D/g, '')

  if (!digits) {
    return ''
  }

  const national = digits.startsWith('00254') ? digits.slice(2) : digits

  if (national.startsWith('254')) {
    return national.length === 12 ? national : ''
  }

  if (national.startsWith('0') && national.length === 10) {
    return `254${national.slice(1)}`
  }

  if ((national.startsWith('7') || national.startsWith('1')) && national.length === 9) {
    return `254${national}`
  }

  return ''
}

export function InvoiceDrawer({ unitId, focusSection, onClose }: InvoiceDrawerShellProps) {
  return (
    <AnimatePresence>
      {unitId ? (
        <InvoiceDrawerContent
          key={unitId}
          unitId={unitId}
          focusSection={focusSection}
          onClose={onClose}
        />
      ) : null}
    </AnimatePresence>
  )
}

function InvoiceDrawerContent({ unitId, focusSection, onClose }: InvoiceDrawerProps) {
  const {
    activeProperty,
    activeWorkspace,
    getUnitBilling,
    getMeterPhoto,
    payments,
    recordPayment,
    deletePayment,
    vacateUnit,
    deleteUnit,
  } = useKodi()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('M-Pesa')
  const [reference, setReference] = useState('')
  const [errors, setErrors] = useState<PaymentErrors>({})
  const [successMessage, setSuccessMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  const [unitFormOpen, setUnitFormOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [tenancyOpen, setTenancyOpen] = useState(false)
  const [moveOutOpen, setMoveOutOpen] = useState(false)
  const [meterPhoto, setMeterPhoto] = useState<{
    photo: MeterPhotoProof
    label: string
  } | null>(null)
  const [pendingAction, setPendingAction] = useState<'vacate' | 'delete' | null>(null)
  const [actionError, setActionError] = useState('')
  const photosSectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (focusSection !== 'photos') {
      return
    }

    const timer = window.setTimeout(() => {
      photosSectionRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }, 260)

    return () => window.clearTimeout(timer)
  }, [focusSection])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !unitFormOpen &&
        !receiptOpen &&
        !tenancyOpen &&
        !moveOutOpen &&
        !meterPhoto
      ) {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [meterPhoto, moveOutOpen, onClose, receiptOpen, tenancyOpen, unitFormOpen])

  const billing = getUnitBilling(unitId)

  if (!billing) {
    return null
  }

  const { unit } = billing
  const unitBalanceDue = billing.balanceDue
  const waterPhoto = getMeterPhoto(unit.id, 'water')
  const electricityPhoto = getMeterPhoto(unit.id, 'electricity')
  const unitPayments = payments
    .filter((payment) => payment.unitId === unit.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const rentLine = billing.lineItems.find((item) => item.type === 'rent')
  const waterLine = billing.lineItems.find((item) => item.type === 'water')
  const electricityLine = billing.lineItems.find((item) => item.type === 'electricity')
  const garbageLine = billing.lineItems.find((item) => item.type === 'garbage')
  const arrearsLine = billing.lineItems.find((item) => item.type === 'arrears')

  const electricityDetail =
    activeProperty.electricityBillingMode === 'direct_token'
      ? 'Direct KPLC prepaid token'
      : activeProperty.electricityBillingMode === 'fixed'
        ? `Flat fee · ${formatKes(activeProperty.fixedElectricityFee ?? 0)}/month`
        : `${formatNumber(unit.electricityMeterPrevious)} → ${formatNumber(unit.electricityMeterCurrent)} kWh @ ${formatKes(activeProperty.electricityRatePerKwh ?? 0)}/kWh`

  const electricityStatementLine =
    activeProperty.electricityBillingMode === 'metered'
      ? `KPLC Electricity: ${formatNumber(unit.electricityMeterPrevious)} → ${formatNumber(unit.electricityMeterCurrent)} kWh @ ${formatKes(activeProperty.electricityRatePerKwh ?? 0)}/kWh = ${formatKes(electricityLine?.amount ?? 0)}`
      : `KPLC Electricity (${activeProperty.electricityBillingMode === 'fixed' ? 'fixed fee' : 'prepaid token'}): ${formatKes(electricityLine?.amount ?? 0)}`

  const statementText = [
    '*KODIFLOW RENT STATEMENT*',
    `Owner: ${activeWorkspace.ownerName}`,
    `Building: ${activeProperty.name} · ${activeProperty.location || activeProperty.address || 'Location not set'}`,
    `Unit: ${unit.unitNumber} · Tenant: ${unit.tenantName ?? 'Vacant'}`,
    '',
    '*ITEMIZED BREAKDOWN*',
    `Base Rent: ${formatKes(rentLine?.amount ?? unit.rentAmount)}`,
    `Water: ${formatNumber(unit.waterMeterPrevious)} → ${formatNumber(unit.waterMeterCurrent)} m³ @ ${formatKes(activeProperty.waterRatePerCubicMeter)}/m³ = ${formatKes(waterLine?.amount ?? 0)}`,
    electricityStatementLine,
    `Garbage Fee: ${formatKes(garbageLine?.amount ?? activeProperty.garbageFeeMonthly)}`,
    `Arrears: ${formatKes(arrearsLine?.amount ?? 0)}`,
    '',
    `*Total Billed:* ${formatKes(billing.totalBilled)}`,
    `*Total Paid:* ${formatKes(billing.totalPaid)}`,
    ...(unitPayments.length > 0
      ? unitPayments.map(
          (payment) =>
            `  • ${formatDate(payment.date)} · ${payment.method} · Ref ${payment.reference} · ${formatKes(payment.amount)}`,
        )
      : ['  • No payments received yet']),
    `*Balance Due:* ${formatKes(billing.balanceDue)}`,
    '',
    billing.balanceDue > 0
      ? 'Please pay via M-Pesa and share the confirmation code.'
      : 'Your account is fully settled. Thank you!',
  ].join('\n')

  const phoneDigits = normalizeKenyanPhone(unit.tenantPhone)
  const whatsappStatementUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(statementText)}`
  const submitDisabled = !amount.trim() || !reference.trim()

  const paymentWhatsAppUrl = (payment: Payment): string => {
    const message = [
      `Hello ${unit.tenantName ?? 'tenant'},`,
      `This is ${activeWorkspace.ownerName} from ${activeProperty.name}.`,
      `Payment received: ${formatKes(payment.amount)} on ${formatDate(payment.date)} via ${payment.method} (Ref: ${payment.reference}).`,
      billing.balanceDue > 0
        ? `Balance due: ${formatKes(billing.balanceDue)}.`
        : 'Your account is fully settled.',
      'Thank you!',
    ].join('\n')

    return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`
  }

  function handleCopy() {
    setCopyError('')

    if (!navigator.clipboard) {
      setCopyError('Clipboard is unavailable in this browser.')
      return
    }

    navigator.clipboard
      .writeText(statementText)
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => setCopyError('Could not copy the receipt. Try again.'))
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: PaymentErrors = {}
    const parsedAmount = Number(amount)

    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = 'Enter a payment amount greater than zero.'
    }

    if (!reference.trim()) {
      nextErrors.reference = 'Reference code is required.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    try {
      recordPayment({
        unitId: unit.id,
        amount: parsedAmount,
        reference,
        method,
      })
      setAmount('')
      setReference('')
      setErrors({})
      setSuccessMessage('Payment recorded and balances updated.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not record payment.'
      if (message.toLowerCase().includes('reference')) {
        setErrors({ reference: message })
      } else {
        setErrors({ form: message })
      }
    }
  }

  function handleVacate() {
    if (pendingAction !== 'vacate') {
      setPendingAction('vacate')
      setActionError('')
      return
    }

    try {
      const today = new Date().toISOString().slice(0, 10)
      const waterConsumed = Math.max(0, unit.waterMeterCurrent - unit.waterMeterPrevious)
      const electricityConsumed = Math.max(
        0,
        unit.electricityMeterCurrent - unit.electricityMeterPrevious,
      )

      vacateUnit(unit.id, {
        moveOutDate: today,
        finalWaterReading: unit.waterMeterCurrent,
        finalElectricityReading: unit.electricityMeterCurrent,
        waterCharge: waterConsumed * activeProperty.waterRatePerCubicMeter,
        electricityCharge:
          activeProperty.electricityBillingMode === 'metered'
            ? electricityConsumed * (activeProperty.electricityRatePerKwh ?? 0)
            : (activeProperty.fixedElectricityFee ?? 0),
        outstandingRent: unitBalanceDue,
        deductions: 0,
        deductionNotes: '',
        securityDepositHeld: unit.securityDepositHeld,
      })
      setPendingAction(null)
      onClose()
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not mark unit vacant.')
      setPendingAction(null)
    }
  }

  function handleDelete() {
    if (pendingAction !== 'delete') {
      setPendingAction('delete')
      setActionError('')
      return
    }

    try {
      deleteUnit(unit.id)
      setPendingAction(null)
      onClose()
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not delete unit.')
      setPendingAction(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex justify-end">
      <motion.button
        type="button"
        aria-label="Close invoice drawer"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-background/80"
      />

      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-drawer-title"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 360, damping: 34 }}
        className="relative flex h-full w-full max-w-copy flex-col overflow-y-auto overflow-x-hidden border-l border-border bg-surface shadow-elevated"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-sm border-b border-border bg-surface p-lg">
          <div>
            <p className="text-caption uppercase tracking-wide text-primary">Unit statement</p>
            <h2 id="invoice-drawer-title" className="mt-xs text-section text-primary">
              {unit.unitNumber} · {unit.type}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice drawer"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-lg p-lg">
          <section aria-labelledby="tenant-summary">
            <h3 id="tenant-summary" className="text-label text-primary">
              Unit & tenant summary
            </h3>
            <dl className="pulse-box mt-sm grid grid-cols-2 gap-sm rounded-md border border-border bg-background p-md">
              <div className="min-w-0">
                <dt className="text-caption text-text-muted">Tenant</dt>
                <dd className="mt-xs break-words text-label text-text">
                  {unit.tenantName ?? 'Vacant'}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-caption text-text-muted">Phone</dt>
                <dd className="mt-xs break-words text-label text-text">
                  {unit.tenantPhone ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-text-muted">Unit type</dt>
                <dd className="mt-xs text-label text-text">{unit.type}</dd>
              </div>
              <div>
                <dt className="text-caption text-text-muted">Deposit held</dt>
                <dd className="mt-xs text-amount text-text">{formatKes(unit.depositAmount)}</dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="itemized-statement">
            <div className="flex items-center justify-between gap-sm">
              <h3 id="itemized-statement" className="text-label text-primary">
                Itemized statement
              </h3>
              <StatusBadge
                tone={
                  billing.status === 'Paid'
                    ? 'success'
                    : billing.status === 'Partial'
                      ? 'warning'
                      : 'danger'
                }
              >
                {billing.status}
              </StatusBadge>
            </div>

            <div className="pulse-box mt-sm rounded-md border border-border">
              <div className="space-y-xs p-md font-mono text-caption tabular-nums">
                <div className="flex items-start justify-between gap-sm">
                  <span className="text-text-muted">Base Rent</span>
                  <span className="text-text">{formatKes(rentLine?.amount ?? unit.rentAmount)}</span>
                </div>
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <span className="block text-text-muted">
                      Water · {formatNumber(unit.waterMeterPrevious)} →{' '}
                      {formatNumber(unit.waterMeterCurrent)} m³ @{' '}
                      {formatKes(activeProperty.waterRatePerCubicMeter)}/m³
                    </span>
                    {waterPhoto ? (
                      <button
                        type="button"
                        onClick={() =>
                          setMeterPhoto({ photo: waterPhoto, label: 'Water meter photo' })
                        }
                        className="focus-ring mt-xs inline-flex items-center gap-xs rounded-full border border-accent/50 bg-accent-soft px-sm py-xs text-caption text-accent-text hover:border-accent hover:bg-accent-soft/70"
                      >
                        <Camera className="size-3" aria-hidden="true" />
                        View Meter Photo
                      </button>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-text">{formatKes(waterLine?.amount ?? 0)}</span>
                </div>
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <span className="block text-text-muted">
                      Electricity · {electricityDetail}
                    </span>
                    {electricityPhoto ? (
                      <button
                        type="button"
                        onClick={() =>
                          setMeterPhoto({
                            photo: electricityPhoto,
                            label: 'Electricity meter photo',
                          })
                        }
                        className="focus-ring mt-xs inline-flex items-center gap-xs rounded-full border border-accent/50 bg-accent-soft px-sm py-xs text-caption text-accent-text hover:border-accent hover:bg-accent-soft/70"
                      >
                        <Camera className="size-3" aria-hidden="true" />
                        View Meter Photo
                      </button>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-text">
                    {formatKes(electricityLine?.amount ?? 0)}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-sm">
                  <span className="text-text-muted">Garbage</span>
                  <span className="text-text">
                    {formatKes(garbageLine?.amount ?? activeProperty.garbageFeeMonthly)}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-sm">
                  <span className="text-text-muted">Arrears</span>
                  <span className="text-text">{formatKes(arrearsLine?.amount ?? 0)}</span>
                </div>
              </div>

              <div className="space-y-xs border-t border-border bg-background p-md font-mono text-caption tabular-nums">
                <div className="flex items-center justify-between gap-sm">
                  <span className="text-text-muted">Total Billed</span>
                  <span className="text-text">{formatKes(billing.totalBilled)}</span>
                </div>
                <div className="flex items-center justify-between gap-sm">
                  <span className="text-text-muted">Total Paid</span>
                  <span className="text-success">{formatKes(billing.totalPaid)}</span>
                </div>
                <div className="flex items-center justify-between gap-sm text-label">
                  <span className="text-text">Balance Due</span>
                  <span className={billing.balanceDue > 0 ? 'text-danger' : 'text-success'}>
                    {formatKes(billing.balanceDue)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section aria-labelledby="recorded-payments">
            <h3 id="recorded-payments" className="text-label text-primary">
              Recorded payments
            </h3>
            {unitPayments.length > 0 ? (
              <ul className="mt-sm divide-y divide-border rounded-md border border-border">
                {unitPayments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-sm p-sm">
                    <div className="min-w-0">
                      <p className="text-label text-text">{formatDate(payment.date)}</p>
                      <p className="break-words text-caption text-text-muted">
                        {payment.method} · {payment.reference}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-sm">
                      <span className="text-amount text-text">{formatKes(payment.amount)}</span>
                      <ConfirmDeleteButton
                        onConfirm={() => deletePayment(payment.id)}
                        ariaLabel={`Void payment ${payment.reference}`}
                      />
                      {phoneDigits ? (
                        <a
                          href={paymentWhatsAppUrl(payment)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Acknowledge payment ${payment.reference} on WhatsApp`}
                          className="focus-ring inline-flex items-center gap-xs rounded-full border border-success/40 bg-success/10 px-sm py-xs text-caption text-success hover:border-success hover:bg-success/20"
                        >
                          <MessageCircle className="size-3.5" aria-hidden="true" />
                          WhatsApp
                        </a>
                      ) : (
                        <span
                          title="Add a tenant phone number in Edit Unit to enable WhatsApp"
                          className="inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted opacity-[var(--opacity-disabled)]"
                        >
                          <MessageCircle className="size-3.5" aria-hidden="true" />
                          WhatsApp
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-sm rounded-md border border-border bg-background p-sm text-caption text-text-muted">
                No payments recorded for this unit yet.
              </p>
            )}
          </section>

          <section aria-labelledby="record-payment">
            <h3 id="record-payment" className="text-label text-primary">
              Record payment
            </h3>
            <form onSubmit={handleSubmit} noValidate className="pulse-box mt-sm space-y-md">
              <div>
                <label htmlFor="payment-amount" className="text-caption text-text-muted">
                  Amount (KES)
                </label>
                <input
                  id="payment-amount"
                  value={amount}
                  onChange={(event) => {
                    setAmount(event.target.value)
                    setErrors((current) => ({ ...current, amount: undefined, form: undefined }))
                    setSuccessMessage('')
                  }}
                  inputMode="decimal"
                  placeholder="e.g. 14500"
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? 'payment-amount-error' : undefined}
                  className={`mt-xs w-full rounded-sm border bg-background px-sm py-sm text-amount text-text placeholder:text-text-muted focus-ring ${
                    errors.amount
                      ? 'border-danger hover:border-danger focus-ring-danger'
                      : 'border-border hover:border-secondary/40'
                  }`}
                />
                {errors.amount ? (
                  <p id="payment-amount-error" className="mt-xs text-caption text-danger">
                    {errors.amount}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-md sm:grid-cols-2">
                <div>
                  <label htmlFor="payment-method" className="text-caption text-text-muted">
                    Method
                  </label>
                  <select
                    id="payment-method"
                    value={method}
                    onChange={(event) => {
                      setMethod(event.target.value as PaymentMethod)
                      setSuccessMessage('')
                    }}
                    className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-secondary/40"
                  >
                    {methodOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="payment-reference" className="text-caption text-text-muted">
                    Reference Code
                  </label>
                  <input
                    id="payment-reference"
                    value={reference}
                    onChange={(event) => {
                      setReference(event.target.value)
                      setErrors((current) => ({
                        ...current,
                        reference: undefined,
                        form: undefined,
                      }))
                      setSuccessMessage('')
                    }}
                    placeholder="e.g. SLN814M9KP"
                    aria-invalid={Boolean(errors.reference)}
                    aria-describedby={errors.reference ? 'payment-reference-error' : undefined}
                    className={`mt-xs w-full rounded-sm border bg-background px-sm py-sm font-mono text-amount text-text placeholder:text-text-muted focus-ring ${
                      errors.reference
                        ? 'border-danger hover:border-danger focus-ring-danger'
                        : 'border-border hover:border-secondary/40'
                    }`}
                  />
                  {errors.reference ? (
                    <p id="payment-reference-error" className="mt-xs text-caption text-danger">
                      {errors.reference}
                    </p>
                  ) : null}
                </div>
              </div>

              {errors.form ? <p className="text-caption text-danger">{errors.form}</p> : null}
              {successMessage ? (
                <PopIn className="gap-xs text-caption text-success">
                  <Check className="size-3.5" aria-hidden="true" />
                  {successMessage}
                </PopIn>
              ) : null}

              <MagneticButton className="w-full">
                <Button
                  pressable
                  type="submit"
                  disabled={submitDisabled}
                  className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                >
                  Record Payment
                </Button>
              </MagneticButton>
            </form>
          </section>

          <section aria-labelledby="manage-unit">
            <h3 id="manage-unit" className="text-label text-primary">
              Manage unit & tenant
            </h3>
            <div className="pulse-box mt-sm space-y-sm rounded-md border border-border bg-background p-md">
              <button
                type="button"
                onClick={() => setUnitFormOpen(true)}
                className="focus-ring inline-flex w-full items-center justify-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-label text-text hover:border-accent hover:bg-surface-subtle"
              >
                <Pencil className="size-4" aria-hidden="true" />
                Edit Unit & Tenant
              </button>

              <div className="grid gap-sm sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleVacate}
                  onBlur={() => setPendingAction((current) => (current === 'vacate' ? null : current))}
                  className={`focus-ring inline-flex w-full items-center justify-center gap-sm rounded-md border px-md py-sm text-label ${
                    pendingAction === 'vacate'
                      ? 'border-warning bg-warning/10 text-warning'
                      : 'border-border bg-surface text-text-muted hover:border-warning/60 hover:text-text'
                  }`}
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {pendingAction === 'vacate' ? 'Confirm Mark Vacant?' : 'Mark Vacant'}
                </button>

                <button
                  type="button"
                  onClick={handleDelete}
                  onBlur={() => setPendingAction((current) => (current === 'delete' ? null : current))}
                  className={`focus-ring inline-flex w-full items-center justify-center gap-sm rounded-md border px-md py-sm text-label ${
                    pendingAction === 'delete'
                      ? 'border-danger bg-danger/10 text-danger'
                      : 'border-border bg-surface text-text-muted hover:border-danger/60 hover:text-danger'
                  }`}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {pendingAction === 'delete' ? 'Confirm Delete Unit?' : 'Delete Unit'}
                </button>
              </div>

              {pendingAction ? (
                <p className="text-caption text-text-muted">
                  {pendingAction === 'vacate'
                    ? 'Marking vacant clears the tenant, resets the current cycle, and keeps the unit in the roster.'
                    : 'Deleting removes this unit, its payments, and its statement permanently.'}
                </p>
              ) : null}

              {actionError ? <p className="text-caption text-danger">{actionError}</p> : null}
            </div>
          </section>

          <section aria-labelledby="tenancy-agreement">
            <h3 id="tenancy-agreement" className="text-label text-primary">
              Tenancy & move-in
            </h3>
            <div className="pulse-box mt-sm space-y-sm rounded-md border border-border bg-background p-md">
              <p className="text-caption font-normal text-text-muted">
                Prepare the digital tenancy agreement, record the move-in condition
                checklist and opening meter readings, then send it to the tenant for
                signature.
              </p>
              <div className="grid gap-sm sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTenancyOpen(true)}
                  className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md border border-accent/50 bg-accent-soft px-md py-sm text-label text-accent-text hover:border-accent hover:bg-accent-soft/70"
                >
                  <FilePenLine className="size-4" aria-hidden="true" />
                  Tenancy & Checklist
                </button>
                <button
                  type="button"
                  onClick={() => setMoveOutOpen(true)}
                  className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md border border-royal/40 bg-royal/5 px-md py-sm text-label text-royal hover:border-royal hover:bg-royal/10"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  Move-Out & Deposit
                </button>
              </div>
            </div>
          </section>

          <section ref={photosSectionRef} aria-labelledby="room-photos" className="scroll-mt-24">
            <h3 id="room-photos" className="text-label text-primary">
              Room photos
            </h3>
            <p className="mt-xs text-caption font-normal text-text-muted">
              Every room photo you add appears on your shared vacant-unit listing page.
            </p>
            <div className="pulse-box mt-sm rounded-md border border-border bg-background p-md">
              <UnitPhotosManager unitId={unit.id} />
            </div>
          </section>

          <section aria-labelledby="whatsapp-receipt">
            <div className="flex items-center justify-between gap-sm">
              <h3 id="whatsapp-receipt" className="text-label text-primary">
                WhatsApp statement & receipt
              </h3>
              <StatusBadge tone={phoneDigits ? 'success' : 'warning'}>
                {phoneDigits ? 'Ready to send' : 'No tenant phone'}
              </StatusBadge>
            </div>

            <pre className="pulse-box mt-sm max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-background p-md font-mono text-caption text-text-muted">
              {statementText}
            </pre>

            {copyError ? <p className="mt-xs text-caption text-danger">{copyError}</p> : null}

            <div className="mt-sm flex flex-col gap-sm sm:flex-row">
              {phoneDigits ? (
                <a
                  href={whatsappStatementUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring inline-flex flex-1 items-center justify-center gap-sm rounded-md bg-primary px-md py-sm text-label font-semibold text-primary-contrast shadow-card hover:bg-primary-hover"
                >
                  <SwingHover>
                    <MessageCircle className="size-4" aria-hidden="true" />
                  </SwingHover>
                  Send WhatsApp Statement
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-sm rounded-md bg-primary px-md py-sm text-label font-semibold text-primary-contrast opacity-[var(--opacity-disabled)]"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Send WhatsApp Statement
                </button>
              )}

              <button
                type="button"
                onClick={handleCopy}
                className="focus-ring inline-flex items-center justify-center gap-xs rounded-md border border-border bg-surface px-md py-sm text-label text-text-muted hover:border-accent hover:text-text"
              >
                {copied ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                {copied ? 'Copied' : 'Copy Receipt Text'}
              </button>
            </div>

            {!phoneDigits ? (
              <p className="mt-xs text-caption text-text-muted">
                Add a tenant phone number in Edit Unit to enable WhatsApp
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => setReceiptOpen(true)}
              className="focus-ring mt-sm inline-flex w-full items-center justify-center gap-sm rounded-md border border-accent/50 bg-accent-soft px-md py-sm text-label text-accent-text hover:border-accent hover:bg-accent-soft/70"
            >
              <Printer className="size-4" aria-hidden="true" />
              Print / Save PDF Receipt
            </button>
          </section>
        </div>
      </motion.aside>

      <AnimatePresence>
        {unitFormOpen ? (
          <UnitFormModal
            key={`unit-form-${unit.id}`}
            unitId={unit.id}
            onClose={() => setUnitFormOpen(false)}
          />
        ) : null}
        {receiptOpen ? (
          <ReceiptPrintModal
            key={`receipt-${unit.id}`}
            unitId={unit.id}
            onClose={() => setReceiptOpen(false)}
          />
        ) : null}
        {tenancyOpen ? (
          <TenancyAgreementModal
            key={`tenancy-${unit.id}`}
            unitId={unit.id}
            onClose={() => setTenancyOpen(false)}
          />
        ) : null}
        {moveOutOpen ? (
          <MoveOutSettlementModal
            key={`move-out-${unit.id}`}
            unitId={unit.id}
            onClose={() => setMoveOutOpen(false)}
          />
        ) : null}
        {meterPhoto ? (
          <MeterPhotoLightbox
            key={`meter-photo-${unit.id}`}
            photo={meterPhoto.photo}
            title={`Unit ${unit.unitNumber} · ${meterPhoto.label}`}
            onClose={() => setMeterPhoto(null)}
          />
        ) : null}
      </AnimatePresence>
    </div>
  )
}
