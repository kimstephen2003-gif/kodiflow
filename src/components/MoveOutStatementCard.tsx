import { useEffect, useState } from 'react'
import {
  BadgeCheck,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  PenLine,
  Send,
} from 'lucide-react'
import { StatusBadge, type BadgeTone } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { supabase } from '../lib/supabase'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import {
  downloadMoveOutSettlementPdf,
  moveOutSettlementFromRow,
  type MoveOutSettlementRow,
} from '../lib/moveOutSettlement'
import {
  MOVE_IN_CONDITION_LABELS,
  type MoveOutSettlement,
} from '../types/kodi'

interface MoveOutStatementCardProps {
  unitId: string
  tenantPhone: string | null
  propertyAddress: string
  ownerName: string
}

const statusMeta: Record<string, { label: string; tone: BadgeTone }> = {
  finalized: { label: 'Awaiting Your Review', tone: 'warning' },
  acknowledged: { label: 'Acknowledged', tone: 'success' },
  completed: { label: 'Completed', tone: 'neutral' },
}

function dateTimeLabel(value: string | null): string {
  if (!value) {
    return ''
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return `${formatDate(value)} at ${date.toLocaleTimeString('en-KE', {
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

export function MoveOutStatementCard({
  unitId,
  tenantPhone,
  propertyAddress,
  ownerName,
}: MoveOutStatementCardProps) {
  const { moveOutSettlements, acknowledgeMoveOutSettlement } = useKodi()
  const [liveSettlement, setLiveSettlement] = useState<MoveOutSettlement | null>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const [ackName, setAckName] = useState('')
  const [ackNote, setAckNote] = useState('')
  const [ackError, setAckError] = useState('')
  const [acking, setAcking] = useState(false)
  const demoSettlement = !supabase
    ? ([...moveOutSettlements]
        .filter(
          (entry) => entry.unitId === unitId && Boolean(entry.sentToTenantAt),
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null)
    : null
  const settlement = supabase ? liveSettlement : demoSettlement

  useEffect(() => {
    if (!supabase) {
      return
    }

    let active = true

    void (async () => {
      const { data, error } = await supabase.rpc('get_tenant_move_out_settlement', {
        p_unit_id: unitId,
        p_tenant_phone: tenantPhone,
      })

      if (!active) {
        return
      }

      if (error) {
        setLiveSettlement(null)
      } else {
        const rows = (data ?? []) as MoveOutSettlementRow[]
        setLiveSettlement(rows[0] ? moveOutSettlementFromRow(rows[0]) : null)
      }
    })()

    return () => {
      active = false
    }
  }, [tenantPhone, unitId])

  if (!settlement) {
    return null
  }

  const meta = statusMeta[settlement.status] ?? {
    label: 'Awaiting Your Review',
    tone: 'warning' as BadgeTone,
  }
  const isAcknowledged = Boolean(settlement.tenantAcknowledgedAt)
  const waterUsed = Math.max(
    0,
    settlement.closingWaterReading - settlement.openingWaterReading,
  )
  const kplcUsed = Math.max(
    0,
    settlement.closingKplcReading - settlement.openingKplcReading,
  )

  async function handleDownload() {
    if (!settlement) {
      return
    }

    setPdfBusy(true)
    setPdfError('')

    try {
      await downloadMoveOutSettlementPdf(settlement, propertyAddress, ownerName)
    } catch (error) {
      setPdfError(
        error instanceof Error ? error.message : 'Could not generate the statement PDF.',
      )
    } finally {
      setPdfBusy(false)
    }
  }

  async function handleAcknowledge() {
    if (!settlement) {
      return
    }

    const name = ackName.trim()

    if (name.length < 2) {
      setAckError('Enter your full legal name to acknowledge the statement.')
      return
    }

    setAcking(true)
    setAckError('')

    try {
      const updated = await acknowledgeMoveOutSettlement(
        settlement.id,
        settlement.unitId,
        name,
        ackNote,
      )

      if (updated && supabase) {
        setLiveSettlement(updated)
      }

      setAckName('')
      setAckNote('')
    } catch (error) {
      setAckError(
        error instanceof Error ? error.message : 'Could not acknowledge the statement.',
      )
    } finally {
      setAcking(false)
    }
  }

  return (
    <section
      aria-labelledby={`move-out-statement-${settlement.unitId}`}
      className="pulse-box rounded-lg border border-border bg-surface p-lg shadow-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <div className="flex items-center gap-sm">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-royal/10 text-royal">
            <FileText className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-caption uppercase tracking-wide text-royal">Move-out</p>
            <h2
              id={`move-out-statement-${settlement.unitId}`}
              className="text-label text-primary"
            >
              Move-Out &amp; Deposit Refund Statement
            </h2>
          </div>
        </div>
        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
      </div>

      <p className="mt-sm text-caption font-normal text-text-muted">
        {settlement.propertyName} · Unit {settlement.unitLabel} · Move-out{' '}
        {formatDate(settlement.moveOutDate)}
      </p>

      <div className="mt-md grid gap-sm sm:grid-cols-2">
        <div className="rounded-md border border-border bg-background p-md">
          <p className="text-caption uppercase tracking-wide text-text-muted">
            Water (m³)
          </p>
          <p className="mt-xs text-amount text-text">
            {formatNumber(settlement.openingWaterReading)} →{' '}
            {formatNumber(settlement.closingWaterReading)}
          </p>
          <p className="mt-xs text-caption font-normal text-text-muted">
            {formatNumber(waterUsed)} m³ used
          </p>
        </div>
        <div className="rounded-md border border-border bg-background p-md">
          <p className="text-caption uppercase tracking-wide text-text-muted">
            KPLC (kWh)
          </p>
          <p className="mt-xs text-amount text-text">
            {formatNumber(settlement.openingKplcReading)} →{' '}
            {formatNumber(settlement.closingKplcReading)}
          </p>
          <p className="mt-xs text-caption font-normal text-text-muted">
            {formatNumber(kplcUsed)} kWh used
          </p>
        </div>
      </div>

      {settlement.checklist.length > 0 ? (
        <div className="mt-md">
          <p className="text-caption uppercase tracking-wide text-text-muted">
            Condition comparison
          </p>
          <ul className="mt-sm divide-y divide-border rounded-md border border-border">
            {settlement.checklist.map((item) => (
              <li key={item.key} className="p-sm">
                <div className="flex flex-wrap items-center justify-between gap-xs">
                  <span className="text-label text-text">{item.label}</span>
                  <span className="flex flex-wrap items-center gap-xs text-caption">
                    <span className="rounded-full border border-border bg-background px-sm py-xs text-text-muted">
                      Move-in: {MOVE_IN_CONDITION_LABELS[item.moveInStatus]}
                    </span>
                    <span
                      className={`rounded-full border px-sm py-xs ${
                        item.moveOutStatus === 'good'
                          ? 'border-success/30 bg-success-soft text-success'
                          : item.moveOutStatus === 'minor_wear'
                            ? 'border-warning/30 bg-warning-soft text-warning'
                            : 'border-danger/30 bg-danger-soft text-danger'
                      }`}
                    >
                      Move-out: {MOVE_IN_CONDITION_LABELS[item.moveOutStatus]}
                    </span>
                  </span>
                </div>
                {item.moveOutNotes ? (
                  <p className="mt-xs text-caption font-normal text-text-muted">
                    {item.moveOutNotes}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <dl className="mt-md space-y-xs rounded-md border border-border bg-background p-md text-caption">
        <div className="flex items-center justify-between gap-sm">
          <dt className="text-text-muted">Security deposit</dt>
          <dd className="text-amount text-text">{formatKes(settlement.securityDeposit)}</dd>
        </div>
        <div className="flex items-center justify-between gap-sm">
          <dt className="text-text-muted">Less rent arrears</dt>
          <dd className="text-amount text-text">{formatKes(settlement.arrearsDeduction)}</dd>
        </div>
        <div className="flex items-center justify-between gap-sm">
          <dt className="text-text-muted">Less unpaid utilities</dt>
          <dd className="text-amount text-text">{formatKes(settlement.utilityDeduction)}</dd>
        </div>
        <div className="flex items-center justify-between gap-sm">
          <dt className="text-text-muted">Less damages</dt>
          <dd className="text-amount text-text">{formatKes(settlement.damageDeduction)}</dd>
        </div>
        <div className="flex items-center justify-between gap-sm">
          <dt className="text-text-muted">Less cleaning / painting</dt>
          <dd className="text-amount text-text">{formatKes(settlement.cleaningDeduction)}</dd>
        </div>
        <div className="flex items-center justify-between gap-sm border-t border-border pt-xs">
          <dt className="text-text">Total deductions</dt>
          <dd className="text-amount text-text">
            {formatKes(settlement.totalDeductions)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-sm">
          <dt className="text-text">
            {settlement.netRefund >= 0
              ? 'Net deposit refund'
              : 'Balance payable by tenant'}
          </dt>
          <dd
            className={`text-amount ${
              settlement.netRefund >= 0 ? 'text-success' : 'text-danger'
            }`}
          >
            {formatKes(Math.abs(settlement.netRefund))}
          </dd>
        </div>
        {settlement.deductionNotes ? (
          <p className="border-t border-border pt-xs text-caption font-normal text-text-muted">
            Notes: {settlement.deductionNotes}
          </p>
        ) : null}
      </dl>

      <button
        type="button"
        onClick={() => void handleDownload()}
        disabled={pdfBusy}
        className="focus-ring mt-md inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-label text-text hover:border-royal hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] sm:w-auto"
      >
        {pdfBusy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="size-4" aria-hidden="true" />
        )}
        Download Statement PDF
      </button>
      {pdfError ? <p className="mt-xs text-caption text-danger">{pdfError}</p> : null}

      {isAcknowledged ? (
        <div className="mt-md rounded-md border border-success/30 bg-success-soft p-md">
          <p className="inline-flex items-center gap-xs text-label text-success">
            <BadgeCheck className="size-4" aria-hidden="true" />
            Acknowledged
          </p>
          <p className="mt-xs text-caption font-normal text-text">
            {settlement.tenantAcknowledgedName || 'Tenant'} acknowledged this statement{' '}
            {settlement.tenantAcknowledgedAt
              ? `on ${dateTimeLabel(settlement.tenantAcknowledgedAt)}`
              : ''}
            .
          </p>
          {settlement.tenantNote ? (
            <p className="mt-xs text-caption font-normal text-text-muted">
              Your note: {settlement.tenantNote}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="mt-md rounded-md border border-royal/30 bg-royal/5 p-md">
          <p className="inline-flex items-center gap-xs text-label text-royal">
            <PenLine className="size-4" aria-hidden="true" />
            Acknowledge Statement
          </p>
          <p className="mt-xs text-caption font-normal text-text-muted">
            Acknowledging confirms you received and reviewed these figures. Add a note if
            you have a query.
          </p>
          <div className="mt-sm grid gap-sm sm:grid-cols-2">
            <div>
              <label
                htmlFor={`move-out-ack-name-${settlement.unitId}`}
                className="text-caption text-text-muted"
              >
                Full Legal Name
              </label>
              <input
                id={`move-out-ack-name-${settlement.unitId}`}
                value={ackName}
                onChange={(event) => {
                  setAckName(event.target.value)
                  setAckError('')
                }}
                maxLength={120}
                placeholder="e.g. Jane Wanjiku Kamau"
                className="mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring hover:border-royal/40"
              />
            </div>
            <div>
              <label
                htmlFor={`move-out-ack-note-${settlement.unitId}`}
                className="text-caption text-text-muted"
              >
                Note or Query (optional)
              </label>
              <input
                id={`move-out-ack-note-${settlement.unitId}`}
                value={ackNote}
                onChange={(event) => setAckNote(event.target.value)}
                maxLength={1000}
                placeholder="Anything you want the landlord to know"
                className="mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring hover:border-royal/40"
              />
            </div>
          </div>
          {ackError ? <p className="mt-xs text-caption text-danger">{ackError}</p> : null}
          <button
            type="button"
            onClick={() => void handleAcknowledge()}
            disabled={acking}
            className="focus-ring mt-sm inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md bg-electric px-md py-sm text-label font-semibold text-white shadow-card hover:bg-electric-deep disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] sm:w-auto"
          >
            {acking ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            {acking ? 'Acknowledging…' : 'Acknowledge Statement'}
          </button>
        </div>
      )}

      {settlement.status === 'completed' ? (
        <p className="mt-md inline-flex items-center gap-xs rounded-sm border border-border bg-background px-sm py-xs text-caption text-text-muted">
          <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
          The handover is complete. Keep this statement for your records.
        </p>
      ) : null}
    </section>
  )
}
