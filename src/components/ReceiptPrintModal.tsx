import { forwardRef, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { Check, Copy, Download, ImageDown, Loader2, Share2, X } from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import {
  downloadReceipt,
  receiptFileName,
  type ReceiptExportFormat,
} from '../lib/receiptExport'
import {
  formatBuildingPhysicalAddress,
  type Payment,
  type Property,
  type Unit,
  type UnitBilling,
  type Workspace,
} from '../types/kodi'

interface ReceiptRow {
  key: string
  label: string
  previous: string
  current: string
  consumed: string
  rate: string
  amount: number
}

const periodFormatter = new Intl.DateTimeFormat('en-KE', {
  month: 'long',
  year: 'numeric',
})

function billingPeriodLabel(property: Property): string {
  const [year, month] = (property.currentBillingPeriod || '').split('-').map(Number)

  if (year && month) {
    return periodFormatter.format(new Date(year, month - 1, 1))
  }

  return property.billingCycleStartedAt
    ? `Since ${formatDate(property.billingCycleStartedAt)}`
    : 'Current billing period'
}

function buildReceiptRows(billing: UnitBilling, property: Property): ReceiptRow[] {
  const { unit } = billing

  return billing.lineItems.map((item) => {
    if (item.type === 'water') {
      const consumed =
        item.quantity ?? Math.max(0, unit.waterMeterCurrent - unit.waterMeterPrevious)

      return {
        key: item.id,
        label: 'Water (sub-metered)',
        previous: formatNumber(unit.waterMeterPrevious),
        current: formatNumber(unit.waterMeterCurrent),
        consumed: `${formatNumber(consumed)} m³`,
        rate: `${formatKes(item.rate ?? property.waterRatePerCubicMeter)}/m³`,
        amount: item.amount,
      }
    }

    if (item.type === 'electricity') {
      const metered = property.electricityBillingMode === 'metered'
      const consumed =
        item.quantity ??
        Math.max(0, unit.electricityMeterCurrent - unit.electricityMeterPrevious)

      return {
        key: item.id,
        label: metered ? 'KPLC electricity (sub-metered)' : 'KPLC electricity',
        previous: metered ? formatNumber(unit.electricityMeterPrevious) : '—',
        current: metered ? formatNumber(unit.electricityMeterCurrent) : '—',
        consumed: metered ? `${formatNumber(consumed)} kWh` : 'Flat monthly',
        rate: metered
          ? `${formatKes(item.rate ?? property.electricityRatePerKwh ?? 0)}/kWh`
          : formatKes(item.amount),
        amount: item.amount,
      }
    }

    if (item.type === 'garbage') {
      return {
        key: item.id,
        label: 'Garbage collection',
        previous: '—',
        current: '—',
        consumed: 'Monthly',
        rate: formatKes(item.rate ?? item.amount),
        amount: item.amount,
      }
    }

    if (item.type === 'arrears') {
      return {
        key: item.id,
        label: 'Opening arrears',
        previous: '—',
        current: '—',
        consumed: 'Carried forward',
        rate: '—',
        amount: item.amount,
      }
    }

    if (item.type === 'custom') {
      return {
        key: item.id,
        label: item.description,
        previous: '—',
        current: '—',
        consumed: 'Monthly',
        rate: formatKes(item.amount),
        amount: item.amount,
      }
    }

    return {
      key: item.id,
      label: 'Base rent',
      previous: '—',
      current: '—',
      consumed: '1 month',
      rate: formatKes(item.amount),
      amount: item.amount,
    }
  })
}

function sortedUnitPayments(payments: Payment[], unit: Unit): Payment[] {
  return payments
    .filter((payment) => payment.unitId === unit.id)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
}

function latestPaymentFor(
  billing: UnitBilling,
  unitPayments: Payment[],
  paymentId?: string,
): Payment | null {
  if (paymentId) {
    const focused = unitPayments.find((payment) => payment.id === paymentId)

    if (focused) {
      return focused
    }
  }

  return billing.lastPayment ?? unitPayments[unitPayments.length - 1] ?? null
}

/* ------------------------------------------------------------------ */
/* Printable receipt document (reused by the modal and tenant portal)  */
/* ------------------------------------------------------------------ */

export interface ReceiptDocumentProps {
  unitId: string
  paymentId?: string
  property: Property
  workspace: Workspace
  issuedAt: string
}

export const ReceiptDocument = forwardRef<HTMLElement, ReceiptDocumentProps>(
  function ReceiptDocument({ unitId, paymentId, property, workspace, issuedAt }, ref) {
    const { getUnitBillingFor, payments } = useKodi()
    const billing = getUnitBillingFor(unitId)

    if (!billing) {
      return null
    }

    const { unit } = billing
    const unitPayments = sortedUnitPayments(payments, unit)
    const rows = buildReceiptRows(billing, property)
    const cycle = issuedAt.slice(0, 7).replace('-', '')
    const latestPayment = latestPaymentFor(billing, unitPayments, paymentId)
    const receiptNumber = latestPayment
      ? `KF-${latestPayment.reference}`
      : `KF-${unit.unitNumber}-${cycle}`
    const issueDate = formatDate(issuedAt)
    const physicalAddress = formatBuildingPhysicalAddress(property) || 'Kenya'
    const isCleared = billing.balanceDue <= 0

    return (
      <article
        ref={ref}
        className="receipt-print-document mx-auto w-full rounded-md border border-border bg-surface p-lg text-text"
      >
        <header className="flex flex-col gap-md border-b-2 border-primary pb-md sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-caption uppercase tracking-wide text-accent">
              KodiFlow · Official rent receipt
            </p>
            <h3 className="mt-xs text-title text-primary">{workspace.ownerName}</h3>
            <p className="mt-xs text-label text-text-muted">
              {workspace.portfolioName} ·{' '}
              {workspace.location || property.location || 'Kenya'}
            </p>
          </div>
          <dl className="shrink-0 space-y-xs font-mono text-caption tabular-nums sm:text-right">
            <div>
              <dt className="text-text-muted">Receipt No.</dt>
              <dd className="text-text">{receiptNumber}</dd>
            </div>
            <div>
              <dt className="text-text-muted">Issue Date</dt>
              <dd className="text-text">{issueDate}</dd>
            </div>
          </dl>
        </header>

        <section aria-label="Billing details" className="mt-md grid gap-md sm:grid-cols-2">
          <dl className="space-y-xs font-mono text-caption tabular-nums">
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Building</dt>
              <dd className="text-right text-text">{property.name}</dd>
            </div>
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Physical Address</dt>
              <dd className="text-right text-text">{physicalAddress}</dd>
            </div>
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Contact</dt>
              <dd className="text-right text-text">
                {property.contactPhone || workspace.phone || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Unit</dt>
              <dd className="text-right text-text">
                {unit.unitNumber} · {unit.type} · Floor {unit.floor}
              </dd>
            </div>
          </dl>
          <dl className="space-y-xs font-mono text-caption tabular-nums">
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Tenant</dt>
              <dd className="text-right text-text">{unit.tenantName ?? 'Vacant'}</dd>
            </div>
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Phone</dt>
              <dd className="text-right text-text">{unit.tenantPhone ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Billing Period</dt>
              <dd className="text-right text-text">{billingPeriodLabel(property)}</dd>
            </div>
            <div className="flex justify-between gap-sm">
              <dt className="text-text-muted">Account Status</dt>
              <dd className="text-right text-text">{billing.status}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="receipt-items" className="mt-lg">
          <h4 id="receipt-items" className="text-label text-primary">
            Rent & sub-metered utilities
          </h4>
          <div className="mt-sm overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse text-left font-mono text-caption tabular-nums">
              <thead>
                <tr className="border-b-2 border-border text-text-muted">
                  <th className="py-xs pr-sm font-sans">Item</th>
                  <th className="py-xs pr-sm text-right">Prev</th>
                  <th className="py-xs pr-sm text-right">Curr</th>
                  <th className="py-xs pr-sm text-right">Used</th>
                  <th className="py-xs pr-sm text-right">Rate</th>
                  <th className="py-xs text-right">KES</th>
                </tr>
              </thead>
              <tbody>
                {rows.length > 0 ? (
                  rows.map((row) => (
                    <tr key={row.key} className="border-b border-border">
                      <td className="py-xs pr-sm font-sans text-text">{row.label}</td>
                      <td className="py-xs pr-sm text-right text-text-muted">
                        {row.previous}
                      </td>
                      <td className="py-xs pr-sm text-right text-text-muted">
                        {row.current}
                      </td>
                      <td className="py-xs pr-sm text-right text-text-muted">
                        {row.consumed}
                      </td>
                      <td className="py-xs pr-sm text-right text-text-muted">{row.rate}</td>
                      <td className="py-xs text-right text-text">
                        {formatNumber(row.amount)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="border-b border-border">
                    <td colSpan={6} className="py-sm text-center font-sans text-text-muted">
                      No billable items for this unit.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="receipt-payments" className="mt-lg">
          <h4 id="receipt-payments" className="text-label text-primary">
            Recorded payments
          </h4>
          <div className="mt-sm overflow-x-auto">
            <table className="w-full min-w-[30rem] border-collapse text-left font-mono text-caption tabular-nums">
              <thead>
                <tr className="border-b-2 border-border text-text-muted">
                  <th className="py-xs pr-sm font-sans">Date</th>
                  <th className="py-xs pr-sm font-sans">Method</th>
                  <th className="py-xs pr-sm font-sans">M-Pesa / Bank Ref</th>
                  <th className="py-xs text-right font-sans">KES</th>
                </tr>
              </thead>
              <tbody>
                {unitPayments.length > 0 ? (
                  unitPayments.map((payment) => (
                    <tr key={payment.id} className="border-b border-border">
                      <td className="py-xs pr-sm text-text">{formatDate(payment.date)}</td>
                      <td className="py-xs pr-sm text-text-muted">{payment.method}</td>
                      <td className="py-xs pr-sm text-text-muted">{payment.reference}</td>
                      <td className="py-xs text-right text-text">
                        {formatNumber(payment.amount)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="border-b border-border">
                    <td colSpan={4} className="py-sm text-center font-sans text-text-muted">
                      No payments recorded for this unit.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-label="Receipt totals"
          className="mt-lg flex flex-col gap-md border-t-2 border-primary pt-md sm:flex-row sm:items-end sm:justify-between"
        >
          <dl className="space-y-xs font-mono text-caption tabular-nums">
            <div className="flex justify-between gap-lg">
              <dt className="text-text-muted">Total Billed</dt>
              <dd className="text-text">{formatKes(billing.totalBilled)}</dd>
            </div>
            <div className="flex justify-between gap-lg">
              <dt className="text-text-muted">Total Paid</dt>
              <dd className="text-success">{formatKes(billing.totalPaid)}</dd>
            </div>
            <div className="flex justify-between gap-lg">
              <dt className="text-text-muted">Amount Paid (latest)</dt>
              <dd className="text-text">
                {latestPayment ? formatKes(latestPayment.amount) : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-lg">
              <dt className="text-text-muted">M-Pesa / Bank Ref</dt>
              <dd className="text-text">
                {latestPayment
                  ? `${latestPayment.method} · ${latestPayment.reference}`
                  : '—'}
              </dd>
            </div>
          </dl>

          <div
            className={`print-stamp rounded-md border-2 px-md py-sm text-center ${
              isCleared ? 'border-success text-success' : 'border-danger text-danger'
            }`}
          >
            <p className="text-caption uppercase tracking-wide">
              {isCleared ? 'Cleared' : 'Balance Due'}
            </p>
            <p className="text-kpi">
              {isCleared ? 'CLEARED · KES 0' : formatKes(billing.balanceDue)}
            </p>
          </div>
        </section>

        <footer className="mt-lg border-t border-border pt-sm text-caption text-text-muted">
          Computer-generated receipt from KodiFlow · {workspace.ownerName} · {issueDate}.
          M-Pesa payments are acknowledged with the reference codes listed above.
        </footer>
      </article>
    )
  },
)

/* ------------------------------------------------------------------ */
/* Receipt preview modal with direct PDF / PNG downloads               */
/* ------------------------------------------------------------------ */

interface ReceiptPrintModalProps {
  unitId: string
  paymentId?: string
  onClose: () => void
}

export function ReceiptPrintModal({ unitId, paymentId, onClose }: ReceiptPrintModalProps) {
  const { activeProperty, activeWorkspace, getUnitBilling, payments } = useKodi()
  const billing = getUnitBilling(unitId)
  const [issuedAt] = useState(() => new Date().toISOString())
  const [copied, setCopied] = useState(false)
  const [exporting, setExporting] = useState<ReceiptExportFormat | null>(null)
  const [exportError, setExportError] = useState('')
  const receiptCardRef = useRef<HTMLElement>(null)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  if (!billing) {
    return null
  }

  const { unit } = billing
  const unitPayments = sortedUnitPayments(payments, unit)
  const latestPayment = latestPaymentFor(billing, unitPayments, paymentId)
  const referenceOrId = latestPayment?.reference ?? latestPayment?.id ?? unit.unitNumber
  const receiptLink = latestPayment
    ? `${window.location.origin}/?receipt=${latestPayment.id}`
    : ''
  const receiptNumber = latestPayment
    ? `KF-${latestPayment.reference}`
    : `KF-${unit.unitNumber}-${issuedAt.slice(0, 7).replace('-', '')}`

  async function handleCopyLink() {
    if (!receiptLink) {
      return
    }

    try {
      await navigator.clipboard.writeText(receiptLink)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  function handleWhatsApp() {
    if (!receiptLink) {
      return
    }

    const message = `Rent receipt ${receiptNumber} · Unit ${unit.unitNumber} · ${formatKes(
      latestPayment?.amount ?? 0,
    )}. View: ${receiptLink}`
    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      '_blank',
      'noopener,noreferrer',
    )
  }

  async function handleDownload(format: ReceiptExportFormat) {
    const node = receiptCardRef.current

    if (!node || exporting) {
      return
    }

    setExporting(format)
    setExportError('')

    try {
      await downloadReceipt(
        node,
        receiptFileName(unit.unitNumber, referenceOrId, format),
        format,
      )
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : 'Could not generate the receipt file. Try again.',
      )
    } finally {
      setExporting(null)
    }
  }

  return createPortal(
    <div className="receipt-print-portal fixed inset-0 z-[80] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close receipt preview"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="receipt-print-backdrop absolute inset-0 bg-background/80"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-print-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="receipt-print-dialog pulse-box relative flex max-h-screen w-full max-w-copy flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevated"
      >
        <header className="print-hidden flex items-start justify-between gap-sm border-b border-border p-md">
          <div>
            <p className="text-caption uppercase tracking-wide text-primary">Official receipt</p>
            <h2 id="receipt-print-title" className="mt-xs text-section text-primary">
              Receipt preview
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt preview"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="receipt-print-scroll flex-1 overflow-y-auto bg-background p-md">
          <ReceiptDocument
            ref={receiptCardRef}
            unitId={unitId}
            paymentId={paymentId}
            property={activeProperty}
            workspace={activeWorkspace}
            issuedAt={issuedAt}
          />
        </div>

        {exportError ? (
          <p
            role="alert"
            className="print-hidden border-t border-danger/30 bg-danger/10 px-md py-xs text-caption text-danger"
          >
            {exportError}
          </p>
        ) : null}

        <footer className="print-hidden flex flex-col-reverse gap-sm border-t border-border bg-surface p-md sm:flex-row sm:items-center sm:justify-between">
          <p className="text-caption text-text-muted">
            Downloads directly to your device as PDF or PNG. Share the link or send it on
            WhatsApp.
          </p>
          <div className="flex flex-wrap gap-sm">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="secondary"
              onClick={handleCopyLink}
              disabled={!receiptLink}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              {copied ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                <Copy className="size-4" aria-hidden="true" />
              )}
              {copied ? 'Link Copied' : 'Copy Receipt Link'}
            </Button>
            <Button
              variant="secondary"
              onClick={handleWhatsApp}
              disabled={!receiptLink}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <Share2 className="size-4" aria-hidden="true" />
              Share on WhatsApp
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void handleDownload('png')
              }}
              disabled={exporting !== null}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              {exporting === 'png' ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <ImageDown className="size-4" aria-hidden="true" />
              )}
              {exporting === 'png' ? 'Saving PNG…' : 'Save Image (PNG)'}
            </Button>
            <Button
              onClick={() => {
                void handleDownload('pdf')
              }}
              disabled={exporting !== null}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              {exporting === 'pdf' ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              {exporting === 'pdf' ? 'Generating PDF…' : 'Download PDF Receipt'}
            </Button>
          </div>
        </footer>
      </motion.div>
    </div>,
    document.body,
  )
}
