import { useState } from 'react'
import { Check, MessageSquare, Send } from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { useKodi } from '../context/KodiContext'
import { formatKes } from '../lib/format'
import {
  normalizeKenyanPhone,
  normalizePersonName,
  sanitizePhoneInput,
} from '../lib/validation'
import type { PaymentMethod, Unit } from '../types/kodi'

interface SmsReconcilerModalProps {
  onClose: () => void
}

type MatchKey = 'account' | 'phone' | 'name'

interface ParsedSmsTransaction {
  raw: string
  transId: string
  amount: number
  senderPhone: string
  senderName: string
  accountCode: string
  method: PaymentMethod
}

interface ReconcilerRow extends ParsedSmsTransaction {
  rowId: string
  unitId: string
  matchKey: MatchKey | 'manual' | null
  posted: boolean
}

const MPESA_ID_PATTERN = /\bQ[A-Z0-9]{9}\b/i
const AMOUNT_PATTERN = /(?:KES|KSh|Ksh|Kshs)\.?\s*([\d,]+(?:\.\d{1,2})?)/i
const PHONE_PATTERN = /(?:\+?254|0)\s?[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/
const ACCOUNT_PATTERN = /\baccount\s+(?:no\.?\s*)?([A-Za-z0-9#/-]+)/i
const FROM_NAME_PATTERN = /\bfrom\s+([A-Za-z][A-Za-z .'-]{2,48})/i
const LABELLED_REF_PATTERN =
  /(?:ref|reference|transaction\s*(?:id|code|no\.?)|trans\s*id|receipt(?:\s*no\.?)?)[:\s#-]*([A-Z0-9][A-Z0-9-]{5,24})/i
const EXCLUDED_REF_TOKENS = new Set([
  'CONFIRMED',
  'BALANCE',
  'TRANSACTION',
  'PAYBILL',
  'ACCOUNT',
  'MPESA',
  'CREDIT',
  'DEBIT',
])

function extractAmount(text: string): number {
  const match = text.match(AMOUNT_PATTERN)

  if (!match) {
    return 0
  }

  const parsed = Number(match[1].replace(/,/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

function extractTransId(text: string): string {
  const mpesa = text.match(MPESA_ID_PATTERN)

  if (mpesa) {
    return mpesa[0].toUpperCase()
  }

  const labelled = text.match(LABELLED_REF_PATTERN)

  if (labelled) {
    return labelled[1].toUpperCase()
  }

  const tokens = text.toUpperCase().match(/\b[A-Z0-9]{8,24}\b/g) ?? []

  return (
    tokens.find(
      (token) =>
        /\d/.test(token) &&
        /[A-Z]/.test(token) &&
        !EXCLUDED_REF_TOKENS.has(token) &&
        !/^\d+$/.test(token),
    ) ?? ''
  )
}

function extractSenderPhone(text: string): string {
  const match = text.match(PHONE_PATTERN)
  return match ? sanitizePhoneInput(match[0]) : ''
}

function extractSenderName(text: string): string {
  const match = text.match(FROM_NAME_PATTERN)
  return match ? match[1].replace(/\s+/g, ' ').trim() : ''
}

function extractAccountCode(text: string): string {
  const match = text.match(ACCOUNT_PATTERN)
  return match ? match[1] : ''
}

function detectMethod(text: string): PaymentMethod {
  return /\bbank\b|credit of|debit of|\beft\b|\brtgs\b|pesalink/i.test(text)
    ? 'Bank Transfer'
    : 'M-Pesa'
}

function splitMessageBlocks(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const blocks: string[] = []
  let current = ''

  for (const line of lines) {
    const startsNew = MPESA_ID_PATTERN.test(line) || /^confirmed\b/i.test(line)

    if (current && startsNew) {
      blocks.push(current)
      current = line
    } else {
      current = current ? `${current} ${line}` : line
    }
  }

  if (current) {
    blocks.push(current)
  }

  return blocks
}

function parseSmsMessages(text: string): ParsedSmsTransaction[] {
  return splitMessageBlocks(text).map((block) => ({
    raw: block,
    transId: extractTransId(block),
    amount: extractAmount(block),
    senderPhone: extractSenderPhone(block),
    senderName: extractSenderName(block),
    accountCode: extractAccountCode(block),
    method: detectMethod(block),
  }))
}

function matchUnitToTransaction(
  transaction: ParsedSmsTransaction,
  units: Unit[],
): { unitId: string; key: MatchKey } | null {
  const accountCode = transaction.accountCode.split('#').pop()?.trim().toUpperCase()

  if (accountCode) {
    const byAccount = units.find(
      (unit) => unit.unitNumber.toUpperCase() === accountCode,
    )

    if (byAccount) {
      return { unitId: byAccount.id, key: 'account' }
    }
  }

  const phone = normalizeKenyanPhone(transaction.senderPhone)

  if (phone) {
    const byPhone = units.find((unit) =>
      [unit.tenantPhone, ...unit.secondaryPhones].some(
        (candidate) => normalizeKenyanPhone(candidate) === phone,
      ),
    )

    if (byPhone) {
      return { unitId: byPhone.id, key: 'phone' }
    }
  }

  const name = normalizePersonName(transaction.senderName)

  if (name.length >= 3) {
    const byName = units.find((unit) =>
      [unit.bankPayerName, unit.tenantName].some(
        (candidate) => candidate && normalizePersonName(candidate) === name,
      ),
    )

    if (byName) {
      return { unitId: byName.id, key: 'name' }
    }
  }

  return null
}

const matchKeyLabels: Record<MatchKey | 'manual', string> = {
  account: 'Unit account code',
  phone: 'Phone number',
  name: 'Payer name',
  manual: 'Manual',
}

export function SmsReconcilerModal({ onClose }: SmsReconcilerModalProps) {
  const { activeProperty, payments, recordPayment, logAudit } = useKodi()
  const units = activeProperty.units
  const [rawText, setRawText] = useState('')
  const [rows, setRows] = useState<ReconcilerRow[]>([])
  const [parseError, setParseError] = useState('')
  const [postErrors, setPostErrors] = useState<string[]>([])
  const [postedCount, setPostedCount] = useState(0)

  function handleParse() {
    setParseError('')
    setPostErrors([])
    setPostedCount(0)

    if (!rawText.trim()) {
      setParseError('Paste at least one M-Pesa or bank confirmation message.')
      setRows([])
      return
    }

    const parsed = parseSmsMessages(rawText)

    if (parsed.length === 0) {
      setParseError('No transactions could be read from that text.')
      setRows([])
      return
    }

    setRows(
      parsed.map((transaction, index) => {
        const match = matchUnitToTransaction(transaction, units)

        return {
          ...transaction,
          rowId: `sms-${index}-${transaction.transId || 'unknown'}`,
          unitId: match?.unitId ?? '',
          matchKey: match?.key ?? null,
          posted: false,
        }
      }),
    )
  }

  function updateRow(rowId: string, patch: Partial<ReconcilerRow>) {
    setRows((current) =>
      current.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)),
    )
  }

  function handlePost() {
    const errors: string[] = []
    const seenRefs = new Set(
      payments.map((payment) => payment.reference.trim().toLowerCase()),
    )
    let posted = 0
    let postedTotal = 0
    const nextRows = rows.map((row) => {
      if (row.posted || !row.unitId || row.amount <= 0) {
        return row
      }

      if (!row.transId) {
        errors.push('A transaction is missing its transaction ID and was skipped.')
        return row
      }

      const refKey = row.transId.toLowerCase()

      if (seenRefs.has(refKey)) {
        errors.push(`${row.transId} has already been recorded and was skipped.`)
        return row
      }

      try {
        recordPayment({
          unitId: row.unitId,
          amount: row.amount,
          reference: row.transId,
          method: row.method,
        })
        seenRefs.add(refKey)
        posted += 1
        postedTotal += row.amount
        return { ...row, posted: true }
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `Could not post ${row.transId}.`,
        )
        return row
      }
    })

    setRows(nextRows)
    setPostedCount(posted)
    setPostErrors(errors)

    if (posted > 0) {
      logAudit({
        buildingId: activeProperty.id,
        actionType: 'sms_batch',
        summary: `SMS reconciliation posted ${posted} ${
          posted === 1 ? 'payment' : 'payments'
        } totalling ${formatKes(postedTotal)}.`,
      })
    }
  }

  const postableCount = rows.filter(
    (row) => !row.posted && row.unitId && row.amount > 0 && row.transId,
  ).length
  const matchedTotal = rows
    .filter((row) => row.unitId && row.amount > 0)
    .reduce((sum, row) => sum + row.amount, 0)

  return (
    <ModalShell
      titleId="sms-reconciler-title"
      kicker={`${activeProperty.name} · payment reconciliation`}
      title="Paste M-Pesa / Bank SMS"
      icon={MessageSquare}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="mt-md space-y-md">
        <div>
          <label htmlFor="sms-paste" className="text-caption text-text-muted">
            Confirmation messages (one or many)
          </label>
          <textarea
            id="sms-paste"
            value={rawText}
            onChange={(event) => setRawText(event.target.value)}
            rows={7}
            placeholder={
              'Paste M-Pesa or bank messages, e.g.\nQH12ABC34D Confirmed. Ksh1,500.00 sent to KAMAU PROPERTIES 522522 account A1 on 12/5/26 at 10:30 AM.\n\nFT23ABC123 Credit of KES 5,000.00 from JOHN DOE 0712345678 on 12/05/2026.'
            }
            className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm font-mono text-caption text-text placeholder:text-text-muted hover:border-secondary/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <Button onClick={handleParse}>
            <MessageSquare className="size-4" aria-hidden="true" />
            Parse Messages
          </Button>
          {rows.length > 0 ? (
            <p className="text-caption text-text-muted">
              {rows.length} {rows.length === 1 ? 'transaction' : 'transactions'} parsed ·{' '}
              {formatKes(matchedTotal)} matched
            </p>
          ) : null}
        </div>

        {parseError ? <p className="text-caption text-danger">{parseError}</p> : null}

        {rows.length > 0 ? (
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[52rem] border-collapse text-left">
              <thead>
                <tr className="bg-surface-subtle">
                  {['Trans ID', 'Amount (KES)', 'Sender', 'Matched By', 'Unit', 'Status'].map(
                    (heading) => (
                      <th
                        key={heading}
                        className="px-sm py-xs text-caption uppercase tracking-wide text-text-muted"
                      >
                        {heading}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.rowId} className="border-t border-border align-top">
                    <td className="px-sm py-sm">
                      <p className="font-mono text-caption text-text">
                        {row.transId || 'No ID found'}
                      </p>
                      <p className="mt-xs max-w-[16rem] truncate text-caption text-text-muted">
                        {row.raw}
                      </p>
                    </td>
                    <td className="px-sm py-sm font-mono text-amount tabular-nums text-text">
                      {row.amount > 0 ? formatKes(row.amount) : '—'}
                    </td>
                    <td className="px-sm py-sm text-caption text-text-muted">
                      <p className="text-label text-text">{row.senderName || 'Unknown'}</p>
                      <p>{row.senderPhone || 'No phone in SMS'}</p>
                      {row.accountCode ? (
                        <p className="font-mono">Acct {row.accountCode}</p>
                      ) : null}
                    </td>
                    <td className="px-sm py-sm">
                      {row.matchKey ? (
                        <span className="inline-flex rounded-full border border-accent/30 bg-accent-soft px-sm py-xs text-caption text-accent-text">
                          {matchKeyLabels[row.matchKey]}
                        </span>
                      ) : (
                        <span className="text-caption text-danger">Unmatched</span>
                      )}
                    </td>
                    <td className="px-sm py-sm">
                      <select
                        aria-label={`Match unit for ${row.transId || 'transaction'}`}
                        value={row.unitId}
                        disabled={row.posted}
                        onChange={(event) =>
                          updateRow(row.rowId, {
                            unitId: event.target.value,
                            matchKey: event.target.value ? 'manual' : null,
                          })
                        }
                        className="focus-ring w-full min-w-[10rem] rounded-sm border border-border bg-background px-sm py-xs text-caption text-text hover:border-secondary/40"
                      >
                        <option value="">Select unit…</option>
                        {units.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.unitNumber} · {unit.tenantName ?? 'Vacant'}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-sm py-sm">
                      {row.posted ? (
                        <span className="inline-flex items-center gap-xs text-caption text-success">
                          <Check className="size-3.5" aria-hidden="true" />
                          Posted
                        </span>
                      ) : (
                        <span className="text-caption text-text-muted">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {postErrors.length > 0 ? (
          <ul className="space-y-xs rounded-sm border border-danger/30 bg-danger/10 p-sm text-caption text-danger">
            {postErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : null}

        {postedCount > 0 ? (
          <p className="rounded-sm border border-success/30 bg-success/10 px-sm py-xs text-caption text-success">
            Posted {postedCount} {postedCount === 1 ? 'payment' : 'payments'} to the
            ledger.
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            onClick={handlePost}
            disabled={postableCount === 0}
            className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            <Send className="size-4" aria-hidden="true" />
            Post Verified Payments ({postableCount})
          </Button>
        </div>
      </div>
    </ModalShell>
  )
}
