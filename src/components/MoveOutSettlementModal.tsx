import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AlertCircle,
  BadgeCheck,
  Check,
  Download,
  Droplets,
  Gauge,
  ListChecks,
  Loader2,
  LogOut,
  MessageCircle,
  ReceiptText,
  Save,
  Send,
  Wallet,
} from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { StatusBadge, type BadgeTone } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import { normalizeKenyanPhone } from '../lib/validation'
import {
  buildMoveOutChecklist,
  computeMoveOutTotals,
  downloadMoveOutSettlementPdf,
  mergeMoveOutChecklist,
  roundSettlementMoney,
} from '../lib/moveOutSettlement'
import {
  MOVE_IN_CONDITION_LABELS,
  formatBuildingPhysicalAddress,
  type MoveInConditionStatus,
  type MoveOutChecklistItem,
  type MoveOutSettlement,
  type MoveOutSettlementStatus,
  type SaveMoveOutSettlementInput,
  type TenancyAgreement,
  type Workspace,
} from '../types/kodi'

interface MoveOutSettlementModalProps {
  unitId: string
  onClose: () => void
}

const conditionOptions: MoveInConditionStatus[] = ['good', 'minor_wear', 'needs_repair']
const settlementStages = ['Draft', 'Sent to Tenant', 'Acknowledged', 'Completed']
const settlementStatusMeta: Record<
  MoveOutSettlementStatus,
  { label: string; shortLabel: string; tone: BadgeTone; stage: number }
> = {
  draft: { label: 'Draft', shortLabel: 'Draft', tone: 'neutral', stage: 0 },
  finalized: {
    label: 'Sent to Tenant (Awaiting Review)',
    shortLabel: 'Sent',
    tone: 'warning',
    stage: 1,
  },
  acknowledged: {
    label: 'Acknowledged by Tenant',
    shortLabel: 'Acknowledged',
    tone: 'accent',
    stage: 2,
  },
  completed: {
    label: 'Completed (Unit Vacated)',
    shortLabel: 'Completed',
    tone: 'success',
    stage: 3,
  },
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

function fieldClass(hasError = false): string {
  return `mt-xs w-full rounded-sm border bg-surface px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-royal/40'
  }`
}

function findUnitContext(workspaces: Workspace[], unitId: string) {
  for (const workspace of workspaces) {
    for (const property of workspace.properties) {
      const unit = property.units.find((candidate) => candidate.id === unitId)

      if (unit) {
        return { unit, property, workspace }
      }
    }
  }

  return null
}

function conditionButtonClass(option: MoveInConditionStatus, isActive: boolean): string {
  if (!isActive) {
    return 'border-border bg-surface text-text-muted hover:border-royal/40 hover:bg-surface-subtle hover:text-text'
  }

  if (option === 'good') {
    return 'border-success bg-success-soft text-success'
  }

  if (option === 'minor_wear') {
    return 'border-warning bg-warning-soft text-warning'
  }

  return 'border-danger bg-danger-soft text-danger'
}

interface AmountFieldProps {
  id: string
  label: string
  hint?: string
  value: number
  disabled?: boolean
  action?: ReactNode
  onChange: (value: number) => void
}

function AmountField({
  id,
  label,
  hint,
  value,
  disabled,
  action,
  onChange,
}: AmountFieldProps) {
  return (
    <div className="rounded-md border border-border bg-surface p-sm">
      <div className="flex items-center justify-between gap-xs">
        <label htmlFor={id} className="text-caption text-text-muted">
          {label}
        </label>
        {action}
      </div>
      <input
        id={id}
        type="number"
        min={0}
        inputMode="decimal"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className={`${fieldClass()} text-amount`}
      />
      {hint ? <p className="mt-xs text-caption font-normal text-text-muted">{hint}</p> : null}
    </div>
  )
}

export function MoveOutSettlementModal({ unitId, onClose }: MoveOutSettlementModalProps) {
  const {
    activeProperty,
    activeWorkspace,
    ownerDisplayName,
    workspaces,
    getUnitBillingFor,
    getMoveOutSettlement,
    loadTenancyAgreement,
    loadMoveOutSettlement,
    saveMoveOutSettlement,
    finalizeMoveOutSettlement,
    completeMoveOutSettlement,
  } = useKodi()
  const match = findUnitContext(workspaces, unitId)
  const property = match?.property ?? activeProperty
  const unit = match?.unit
  const billing = getUnitBillingFor(unitId)
  const existing = getMoveOutSettlement(unitId)
  const landlordName =
    match?.workspace.ownerName || activeWorkspace.ownerName || ownerDisplayName

  const [draft, setDraft] = useState<MoveOutSettlement | null>(() => {
    if (!unit) {
      return null
    }

    if (existing) {
      return existing
    }

    const today = new Date().toISOString().slice(0, 10)
    const openingWaterReading = unit.waterMeterPrevious
    const openingKplcReading = unit.electricityMeterPrevious
    const closingWaterReading = unit.waterMeterCurrent
    const closingKplcReading = unit.electricityMeterCurrent
    const kplcUsed = Math.max(0, closingKplcReading - openingKplcReading)
    const kplcCharge =
      property.electricityBillingMode === 'metered'
        ? kplcUsed * (property.electricityRatePerKwh ?? 0)
        : property.electricityBillingMode === 'fixed'
          ? (property.fixedElectricityFee ?? 0)
          : 0
    const utilityDeduction = roundSettlementMoney(
      Math.max(0, closingWaterReading - openingWaterReading) *
        property.waterRatePerCubicMeter +
        kplcCharge,
    )
    const securityDeposit = unit.securityDepositHeld || unit.depositAmount
    const arrearsDeduction = Math.max(0, Math.round(billing?.balanceDue ?? 0))
    const totals = computeMoveOutTotals({
      securityDeposit,
      arrearsDeduction,
      utilityDeduction,
      damageDeduction: 0,
      cleaningDeduction: 0,
    })

    return {
      id: '',
      unitId,
      userId: null,
      agreementId: null,
      propertyName: property.name,
      unitLabel: unit.unitNumber,
      tenantName: unit.tenantName ?? '',
      tenantPhone: unit.tenantPhone ?? '',
      moveOutDate: today,
      securityDeposit,
      openingWaterReading,
      closingWaterReading,
      openingKplcReading,
      closingKplcReading,
      arrearsDeduction,
      utilityDeduction,
      damageDeduction: 0,
      cleaningDeduction: 0,
      deductionNotes: '',
      totalDeductions: totals.totalDeductions,
      netRefund: totals.netRefund,
      checklist: buildMoveOutChecklist(null),
      status: 'draft',
      sentToTenantAt: null,
      tenantAcknowledgedAt: null,
      tenantAcknowledgedName: '',
      tenantNote: '',
      createdAt: '',
      updatedAt: '',
    }
  })
  const [agreement, setAgreement] = useState<TenancyAgreement | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [confirmFinalize, setConfirmFinalize] = useState(false)
  const [utilityTouched, setUtilityTouched] = useState(() => Boolean(existing))
  const loadedUnitRef = useRef<string | null>(null)
  const loadedSettlementRef = useRef<string | null>(null)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    if (loadedUnitRef.current === unitId) {
      return
    }

    loadedUnitRef.current = unitId
    let active = true

    setLoading(true)
    setLoadError('')

    loadTenancyAgreement(unitId)
      .then((saved) => {
        if (!active || !saved) {
          return
        }

        setAgreement(saved)
        setDraft((current) => {
          if (!current || current.status === 'completed') {
            return current
          }

          if (current.id) {
            return {
              ...current,
              checklist: mergeMoveOutChecklist(current.checklist, saved.checklist),
            }
          }

          const openingWaterReading = saved.openingWaterReading
          const openingKplcReading = saved.openingElectricityReading
          const securityDeposit = saved.securityDeposit || current.securityDeposit
          const kplcUsed = Math.max(0, current.closingKplcReading - openingKplcReading)
          const kplcCharge =
            property.electricityBillingMode === 'metered'
              ? kplcUsed * (property.electricityRatePerKwh ?? 0)
              : property.electricityBillingMode === 'fixed'
                ? (property.fixedElectricityFee ?? 0)
                : 0
          const utilityDeduction = roundSettlementMoney(
            Math.max(0, current.closingWaterReading - openingWaterReading) *
              property.waterRatePerCubicMeter +
              kplcCharge,
          )
          const totals = computeMoveOutTotals({
            ...current,
            securityDeposit,
            utilityDeduction,
          })

          return {
            ...current,
            agreementId: saved.id,
            tenantName: current.tenantName || saved.tenantName,
            tenantPhone: current.tenantPhone || saved.tenantPhone,
            securityDeposit,
            openingWaterReading,
            openingKplcReading,
            utilityDeduction,
            totalDeductions: totals.totalDeductions,
            netRefund: totals.netRefund,
            checklist: buildMoveOutChecklist(saved.checklist),
          }
        })
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Could not load the saved agreement. You can still record this move-out.',
          )
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [
    loadTenancyAgreement,
    property.electricityBillingMode,
    property.electricityRatePerKwh,
    property.fixedElectricityFee,
    property.waterRatePerCubicMeter,
    unitId,
  ])

  // Pull the latest copy (including the tenant acknowledgment) when the modal
  // opens, so a statement acknowledged in the tenant portal shows up here.
  useEffect(() => {
    if (loadedSettlementRef.current === unitId) {
      return
    }

    loadedSettlementRef.current = unitId
    let active = true

    loadMoveOutSettlement(unitId)
      .then((loaded) => {
        if (active && loaded) {
          setDraft(loaded)
        }
      })
      .catch(() => {
        // Keep the local copy when the refresh fails.
      })

    return () => {
      active = false
    }
  }, [loadMoveOutSettlement, unitId])

  const waterUsed = draft
    ? Math.max(0, draft.closingWaterReading - draft.openingWaterReading)
    : 0
  const kplcUsed = draft
    ? Math.max(0, draft.closingKplcReading - draft.openingKplcReading)
    : 0
  const waterCharge = roundSettlementMoney(
    waterUsed * property.waterRatePerCubicMeter,
  )
  const kplcCharge = roundSettlementMoney(
    property.electricityBillingMode === 'metered'
      ? kplcUsed * (property.electricityRatePerKwh ?? 0)
      : property.electricityBillingMode === 'fixed'
        ? (property.fixedElectricityFee ?? 0)
        : 0,
  )
  const estimatedUtility = useMemo(
    () => roundSettlementMoney(waterCharge + kplcCharge),
    [kplcCharge, waterCharge],
  )
  const totals = draft
    ? computeMoveOutTotals(draft)
    : { totalDeductions: 0, netRefund: 0 }
  const locked = draft?.status === 'completed'
  const settlementStatus = draft?.status ?? 'draft'
  const statusMeta = settlementStatusMeta[settlementStatus]
  const canShare = Boolean(draft?.sentToTenantAt)
  const tenantPhone = normalizeKenyanPhone(draft?.tenantPhone)
  const whatsappHref = draft
    ? `https://wa.me/${tenantPhone ?? ''}?text=${encodeURIComponent(
        [
          `Hello ${draft.tenantName || 'tenant'},`,
          `${landlordName} from ${draft.propertyName} here.`,
          `Your move-out statement for Unit ${draft.unitLabel} is ready.`,
          `Move-out date: ${formatDate(draft.moveOutDate)}`,
          `Total deductions: ${formatKes(totals.totalDeductions)}`,
          totals.netRefund >= 0
            ? `Net deposit refund: ${formatKes(totals.netRefund)}`
            : `Balance payable by tenant: ${formatKes(Math.abs(totals.netRefund))}`,
          '',
          'Review, acknowledge and download it in your tenant portal:',
          'https://kodiflow-xi.vercel.app/?tenant=1',
        ].join('\n'),
      )}`
    : ''
  const [confirmComplete, setConfirmComplete] = useState(false)

  function updateReading(
    key:
      | 'openingWaterReading'
      | 'closingWaterReading'
      | 'openingKplcReading'
      | 'closingKplcReading',
    value: number,
  ) {
    setDraft((current) => {
      if (!current || current.status === 'completed') {
        return current
      }

      const next = { ...current, [key]: value }

      if (!utilityTouched) {
        const water = Math.max(0, next.closingWaterReading - next.openingWaterReading)
        const kplc = Math.max(0, next.closingKplcReading - next.openingKplcReading)
        const kplcCharge =
          property.electricityBillingMode === 'metered'
            ? kplc * (property.electricityRatePerKwh ?? 0)
            : property.electricityBillingMode === 'fixed'
              ? (property.fixedElectricityFee ?? 0)
              : 0

        next.utilityDeduction = roundSettlementMoney(
          water * property.waterRatePerCubicMeter + kplcCharge,
        )
      }

      return next
    })
    setSavedMessage('')
    setFormError('')
    setConfirmFinalize(false)
  }

  function updateField<K extends keyof MoveOutSettlement>(
    key: K,
    value: MoveOutSettlement[K],
  ) {
    setDraft((current) =>
      current && current.status !== 'completed' ? { ...current, [key]: value } : current,
    )
    setSavedMessage('')
    setFormError('')
    setConfirmFinalize(false)
  }

  function updateChecklistItem(key: string, patch: Partial<MoveOutChecklistItem>) {
    setDraft((current) =>
      current && current.status !== 'completed'
        ? {
            ...current,
            checklist: current.checklist.map((item) =>
              item.key === key ? { ...item, ...patch } : item,
            ),
          }
        : current,
    )
    setSavedMessage('')
    setConfirmFinalize(false)
  }

  function validate(): string | null {
    if (!draft) {
      return 'This unit is no longer in the active workspace.'
    }

    if (!draft.tenantName.trim()) {
      return 'Enter the tenant name for the handover statement.'
    }

    if (!draft.moveOutDate) {
      return 'Choose the move-out date.'
    }

    if (draft.closingWaterReading < draft.openingWaterReading) {
      return 'The final water reading cannot be below the opening reading.'
    }

    if (draft.closingKplcReading < draft.openingKplcReading) {
      return 'The final KPLC reading cannot be below the opening reading.'
    }

    return null
  }

  function buildInput(mode: 'draft' | 'finalized'): SaveMoveOutSettlementInput {
    if (!draft) {
      throw new Error('This unit is no longer in the active workspace.')
    }

    return {
      id: draft.id || undefined,
      unitId: draft.unitId,
      agreementId: draft.agreementId,
      tenantName: draft.tenantName,
      tenantPhone: draft.tenantPhone,
      moveOutDate: draft.moveOutDate,
      securityDeposit: draft.securityDeposit,
      openingWaterReading: draft.openingWaterReading,
      closingWaterReading: draft.closingWaterReading,
      openingKplcReading: draft.openingKplcReading,
      closingKplcReading: draft.closingKplcReading,
      arrearsDeduction: draft.arrearsDeduction,
      utilityDeduction: draft.utilityDeduction,
      damageDeduction: draft.damageDeduction,
      cleaningDeduction: draft.cleaningDeduction,
      deductionNotes: draft.deductionNotes,
      checklist: draft.checklist,
      status: mode,
    }
  }

  async function handleSave(mode: 'draft' | 'finalized') {
    const validation = validate()

    if (validation) {
      setFormError(validation)
      return
    }

    if (mode === 'finalized' && !confirmFinalize) {
      setConfirmFinalize(true)
      return
    }

    setSaving(true)
    setFormError('')
    const isResend = Boolean(draft?.sentToTenantAt)

    try {
      const input = buildInput(mode)
      const saved =
        mode === 'finalized'
          ? await finalizeMoveOutSettlement(input)
          : await saveMoveOutSettlement(input)

      setDraft(saved)
      setConfirmFinalize(false)
      setSavedMessage(
        mode === 'finalized'
          ? isResend
            ? 'Statement updated and re-sent. The tenant must review and acknowledge the new figures.'
            : `Statement sent to the tenant for review. Unit ${saved.unitLabel} stays occupied until you complete the move-out.`
          : 'Draft saved. It stays hidden from the tenant until you send it.',
      )
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not save the move-out settlement.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleComplete() {
    if (!draft) {
      return
    }

    if (!draft.id || !draft.sentToTenantAt) {
      setFormError('Send the statement to the tenant before completing the move-out.')
      return
    }

    if (!confirmComplete) {
      setConfirmComplete(true)
      return
    }

    setSaving(true)
    setFormError('')

    try {
      const saved = await completeMoveOutSettlement(draft.id, draft.unitId)
      setDraft(saved)
      setConfirmComplete(false)
      setSavedMessage(
        `Move-out completed. Unit ${saved.unitLabel} is now vacant; the settlement, payment history and signed lease were preserved.`,
      )
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not complete the move-out.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDownload() {
    if (!draft) {
      return
    }

    setPdfBusy(true)
    setFormError('')

    try {
      await downloadMoveOutSettlementPdf(
        { ...draft, totalDeductions: totals.totalDeductions, netRefund: totals.netRefund },
        formatBuildingPhysicalAddress(property),
        landlordName,
      )
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not generate the settlement PDF.',
      )
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <ModalShell
      titleId="move-out-settlement-title"
      kicker="Move-out & deposit"
      title="Deposit refund settlement"
      icon={LogOut}
      onClose={onClose}
      maxWidth="max-w-[54rem]"
    >
      {!draft ? (
        <p className="mt-md rounded-md border border-dashed border-border bg-background p-md text-label text-text-muted">
          This unit is no longer in the active workspace. Close this dialog and pick the
          unit again.
        </p>
      ) : (
        <div className="mt-md space-y-lg">
          <section
            aria-label="Settlement context"
            className="rounded-md border border-border bg-background p-md"
          >
            <div className="flex flex-wrap items-start justify-between gap-sm">
              <div className="min-w-0">
                <p className="text-caption uppercase tracking-wide text-royal">
                  {draft.propertyName} · Unit {draft.unitLabel}
                </p>
                <p className="mt-xs text-label text-text">
                  Deposit held: {formatKes(draft.securityDeposit)}
                  {billing ? ` · Outstanding balance: ${formatKes(billing.balanceDue)}` : ''}
                </p>
                <p className="text-caption font-normal text-text-muted">
                  Landlord: {landlordName}
                  {agreement ? ` · Agreement ${agreement.status === 'signed' ? 'signed' : 'on file'}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-xs">
                <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
                {loading ? (
                  <span className="inline-flex items-center gap-xs text-caption text-text-muted">
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    Loading agreement…
                  </span>
                ) : null}
              </div>
            </div>
            {loadError ? (
              <p className="mt-sm inline-flex items-start gap-xs text-caption text-warning">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {loadError}
              </p>
            ) : null}
            <div className="mt-md grid gap-md sm:grid-cols-3">
              <div>
                <label htmlFor="move-out-tenant" className="text-caption text-text-muted">
                  Tenant Name
                </label>
                <input
                  id="move-out-tenant"
                  value={draft.tenantName}
                  disabled={locked}
                  onChange={(event) => updateField('tenantName', event.target.value)}
                  className={fieldClass()}
                />
              </div>
              <div>
                <label htmlFor="move-out-phone" className="text-caption text-text-muted">
                  Tenant Phone
                </label>
                <input
                  id="move-out-phone"
                  value={draft.tenantPhone}
                  disabled={locked}
                  onChange={(event) => updateField('tenantPhone', event.target.value)}
                  placeholder="07… or +254…"
                  className={fieldClass()}
                />
              </div>
              <div>
                <label htmlFor="move-out-date" className="text-caption text-text-muted">
                  Move-Out Date
                </label>
                <input
                  id="move-out-date"
                  type="date"
                  value={draft.moveOutDate}
                  disabled={locked}
                  onChange={(event) => updateField('moveOutDate', event.target.value)}
                  className={fieldClass()}
                />
              </div>
            </div>
          </section>

          <section
            aria-label="Statement status"
            className="rounded-md border border-border bg-background p-md"
          >
            <div className="flex flex-wrap items-center gap-xs">
              {settlementStages.map((label, index) => {
                const reached = index <= statusMeta.stage

                return (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-xs rounded-full border px-sm py-xs text-caption ${
                      reached
                        ? 'border-royal/40 bg-royal/5 text-royal'
                        : 'border-border bg-surface text-text-muted'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-4 items-center justify-center rounded-full text-[10px] ${
                        reached ? 'bg-royal text-white' : 'bg-surface-subtle text-text-muted'
                      }`}
                    >
                      {index + 1}
                    </span>
                    {label}
                  </span>
                )
              })}
            </div>
            {settlementStatus === 'finalized' && draft.sentToTenantAt ? (
              <p className="mt-sm text-caption font-normal text-text-muted">
                Sent {dateTimeLabel(draft.sentToTenantAt)}. The tenant can review it in
                their portal; the unit stays occupied until you complete the move-out.
              </p>
            ) : null}
            {settlementStatus === 'acknowledged' ? (
              <div className="mt-sm rounded-sm border border-accent/30 bg-accent-soft p-sm text-caption text-accent-text">
                <p>
                  <span className="font-semibold">
                    {draft.tenantAcknowledgedName || 'Tenant'}
                  </span>{' '}
                  acknowledged this statement
                  {draft.tenantAcknowledgedAt
                    ? ` on ${dateTimeLabel(draft.tenantAcknowledgedAt)}`
                    : ''}
                  .
                </p>
                {draft.tenantNote ? (
                  <p className="mt-xs font-normal text-text">
                    Tenant note: {draft.tenantNote}
                  </p>
                ) : null}
              </div>
            ) : null}
            {settlementStatus === 'completed' ? (
              <p className="mt-sm text-caption font-normal text-success">
                Completed for {formatDate(draft.moveOutDate)}. The unit is vacant; this
                statement, the payment history and the signed lease are preserved.
              </p>
            ) : null}
            {settlementStatus === 'draft' ? (
              <p className="mt-sm text-caption font-normal text-text-muted">
                Drafts are private. Finalize and send when the figures are ready for the
                tenant to review.
              </p>
            ) : null}
          </section>

          <section
            aria-labelledby="move-out-meters-heading"
            className="rounded-lg border border-border bg-background p-md sm:p-lg"
          >
            <div className="flex items-center gap-sm">
              <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
                <Gauge className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 id="move-out-meters-heading" className="text-label text-text">
                  Final meter readings
                </h3>
                <p className="text-caption font-normal text-text-muted">
                  Opening readings come from the tenancy agreement. Enter the readings at
                  handover.
                </p>
              </div>
            </div>

            <div className="mt-md grid gap-md sm:grid-cols-2">
              <div className="rounded-md border border-border bg-surface p-sm">
                <p className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-royal">
                  <Droplets className="size-3.5" aria-hidden="true" />
                  Water (m³)
                </p>
                <div className="mt-sm grid grid-cols-2 gap-sm">
                  <div>
                    <label
                      htmlFor="move-out-opening-water"
                      className="text-caption text-text-muted"
                    >
                      Opening
                    </label>
                    <input
                      id="move-out-opening-water"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      disabled={locked}
                      value={draft.openingWaterReading}
                      onChange={(event) =>
                        updateReading('openingWaterReading', Number(event.target.value))
                      }
                      className={`${fieldClass()} text-amount`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="move-out-closing-water"
                      className="text-caption text-text-muted"
                    >
                      Closing
                    </label>
                    <input
                      id="move-out-closing-water"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      disabled={locked}
                      value={draft.closingWaterReading}
                      onChange={(event) =>
                        updateReading('closingWaterReading', Number(event.target.value))
                      }
                      className={`${fieldClass()} text-amount`}
                    />
                  </div>
                </div>
                <p className="mt-xs text-caption font-normal text-text-muted">
                  Used {formatNumber(waterUsed)} m³ ×{' '}
                  {formatKes(property.waterRatePerCubicMeter)}/m³ ={' '}
                  {formatKes(waterCharge)}
                </p>
              </div>

              <div className="rounded-md border border-border bg-surface p-sm">
                <p className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-royal">
                  <ReceiptText className="size-3.5" aria-hidden="true" />
                  KPLC (kWh)
                </p>
                <div className="mt-sm grid grid-cols-2 gap-sm">
                  <div>
                    <label
                      htmlFor="move-out-opening-kplc"
                      className="text-caption text-text-muted"
                    >
                      Opening
                    </label>
                    <input
                      id="move-out-opening-kplc"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      disabled={locked}
                      value={draft.openingKplcReading}
                      onChange={(event) =>
                        updateReading('openingKplcReading', Number(event.target.value))
                      }
                      className={`${fieldClass()} text-amount`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="move-out-closing-kplc"
                      className="text-caption text-text-muted"
                    >
                      Closing
                    </label>
                    <input
                      id="move-out-closing-kplc"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      disabled={locked}
                      value={draft.closingKplcReading}
                      onChange={(event) =>
                        updateReading('closingKplcReading', Number(event.target.value))
                      }
                      className={`${fieldClass()} text-amount`}
                    />
                  </div>
                </div>
                <p className="mt-xs text-caption font-normal text-text-muted">
                  {property.electricityBillingMode === 'metered'
                    ? `Used ${formatNumber(kplcUsed)} kWh × ${formatKes(property.electricityRatePerKwh ?? 0)}/kWh = ${formatKes(kplcCharge)}`
                    : property.electricityBillingMode === 'fixed'
                      ? `Flat electricity fee ${formatKes(property.fixedElectricityFee ?? 0)}`
                      : 'KPLC prepaid tokens: no electricity balance to deduct.'}
                </p>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="move-out-checklist-heading"
            className="rounded-lg border border-border bg-background p-md sm:p-lg"
          >
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div className="flex items-center gap-sm">
                <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
                  <ListChecks className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 id="move-out-checklist-heading" className="text-label text-text">
                    Move-out condition
                  </h3>
                  <p className="text-caption font-normal text-text-muted">
                    Rate each item against the move-in record and note damages.
                  </p>
                </div>
              </div>
              <span className="text-caption text-text-muted">
                {draft.checklist.filter((item) => item.moveOutStatus === 'needs_repair').length}{' '}
                flagged for repair
              </span>
            </div>

            <ul className="mt-md space-y-sm">
              {draft.checklist.map((item) => (
                <li key={item.key} className="rounded-md border border-border bg-surface p-sm">
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <p className="text-label text-text">{item.label}</p>
                    <div className="flex flex-wrap items-center gap-sm">
                      <span className="inline-flex items-center gap-xs rounded-full border border-border bg-background px-sm py-xs text-caption text-text-muted">
                        Move-in:
                        <strong className="font-semibold text-text">
                          {MOVE_IN_CONDITION_LABELS[item.moveInStatus]}
                        </strong>
                      </span>
                      <div
                        role="group"
                        aria-label={`${item.label} move-out condition`}
                        className="flex flex-wrap gap-xs"
                      >
                        {conditionOptions.map((option) => {
                          const isActive = item.moveOutStatus === option

                          return (
                            <button
                              key={option}
                              type="button"
                              disabled={locked}
                              aria-pressed={isActive}
                              onClick={() =>
                                updateChecklistItem(item.key, { moveOutStatus: option })
                              }
                              className={`focus-ring min-h-11 rounded-full border px-sm py-xs text-caption disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] sm:min-h-9 ${conditionButtonClass(option, isActive)}`}
                            >
                              {MOVE_IN_CONDITION_LABELS[option]}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                  {item.moveInNotes ? (
                    <p className="mt-xs text-caption font-normal text-text-muted">
                      Move-in notes: {item.moveInNotes}
                    </p>
                  ) : null}
                  <input
                    value={item.moveOutNotes}
                    disabled={locked}
                    onChange={(event) =>
                      updateChecklistItem(item.key, { moveOutNotes: event.target.value })
                    }
                    placeholder="Move-out notes (scratches, broken fittings, missing keys…)"
                    aria-label={`${item.label} move-out notes`}
                    className="mt-xs w-full rounded-sm border border-border bg-background px-sm py-xs text-caption font-normal text-text placeholder:text-text-muted focus-ring hover:border-royal/40"
                  />
                </li>
              ))}
            </ul>
          </section>

          <section
            aria-labelledby="move-out-deductions-heading"
            className="rounded-lg border border-border bg-background p-md sm:p-lg"
          >
            <div className="flex items-center gap-sm">
              <span className="flex size-9 items-center justify-center rounded-md bg-royal/10 text-royal">
                <Wallet className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 id="move-out-deductions-heading" className="text-label text-text">
                  Deposit & deductions
                </h3>
                <p className="text-caption font-normal text-text-muted">
                  Adjust what is withheld from the deposit. Totals update automatically.
                </p>
              </div>
            </div>

            <div className="mt-md grid gap-md sm:grid-cols-2">
              <AmountField
                id="move-out-deposit"
                label="Security Deposit Held (KES)"
                value={draft.securityDeposit}
                disabled={locked}
                onChange={(value) => updateField('securityDeposit', value)}
              />
              <AmountField
                id="move-out-arrears"
                label="Rent Arrears (KES)"
                hint="Outstanding rent and prior balances for this unit."
                value={draft.arrearsDeduction}
                disabled={locked}
                onChange={(value) => updateField('arrearsDeduction', value)}
              />
              <AmountField
                id="move-out-utility"
                label="Unpaid Utilities (KES)"
                hint="Water and KPLC balance at handover."
                value={draft.utilityDeduction}
                disabled={locked}
                action={
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      setUtilityTouched(false)
                      updateField('utilityDeduction', estimatedUtility)
                    }}
                    className="focus-ring rounded-full border border-royal/40 bg-royal/5 px-sm py-0.5 text-caption text-royal hover:border-royal hover:bg-royal/10 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                  >
                    Use meter estimate
                  </button>
                }
                onChange={(value) => {
                  setUtilityTouched(true)
                  updateField('utilityDeduction', value)
                }}
              />
              <AmountField
                id="move-out-damage"
                label="Damages (KES)"
                value={draft.damageDeduction}
                disabled={locked}
                onChange={(value) => updateField('damageDeduction', value)}
              />
              <AmountField
                id="move-out-cleaning"
                label="Cleaning / Painting (KES)"
                value={draft.cleaningDeduction}
                disabled={locked}
                onChange={(value) => updateField('cleaningDeduction', value)}
              />
            </div>

            <div className="mt-md">
              <label
                htmlFor="move-out-notes"
                className="text-caption text-text-muted"
              >
                Deduction Notes
              </label>
              <textarea
                id="move-out-notes"
                rows={3}
                disabled={locked}
                value={draft.deductionNotes}
                onChange={(event) => updateField('deductionNotes', event.target.value)}
                placeholder="Explain each deduction so the tenant can see how the refund was calculated."
                className={fieldClass()}
              />
            </div>

            <dl className="mt-md grid gap-sm rounded-md border border-royal/30 bg-surface p-md sm:grid-cols-3">
              <div>
                <dt className="text-caption text-text-muted">Security deposit</dt>
                <dd className="mt-xs text-amount text-text">
                  {formatKes(draft.securityDeposit)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-text-muted">Total deductions</dt>
                <dd className="mt-xs text-amount text-text">
                  {formatKes(totals.totalDeductions)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-text-muted">
                  {totals.netRefund >= 0
                    ? 'Net deposit refund'
                    : 'Balance payable by tenant'}
                </dt>
                <dd
                  className={`mt-xs text-amount ${totals.netRefund >= 0 ? 'text-success' : 'text-danger'}`}
                >
                  {formatKes(Math.abs(totals.netRefund))}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="move-out-sharing-heading"
            className="rounded-lg border border-border bg-background p-md sm:p-lg"
          >
            <h3 id="move-out-sharing-heading" className="text-label text-text">
              Share &amp; complete
            </h3>
            <p className="mt-xs text-caption font-normal text-text-muted">
              Send the statement to the tenant, then complete the move-out once they have
              reviewed it. The unit stays occupied until you complete it.
            </p>
            <div className="mt-md flex flex-col gap-sm sm:flex-row">
              <a
                href={canShare ? whatsappHref : undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!canShare}
                onClick={(event) => {
                  if (!canShare) {
                    event.preventDefault()
                  }
                }}
                className={`focus-ring inline-flex min-h-11 flex-1 items-center justify-center gap-sm rounded-md px-md py-sm text-label font-semibold ${
                  canShare
                    ? 'bg-primary text-primary-contrast shadow-card hover:bg-primary-hover'
                    : 'pointer-events-none border border-border bg-surface text-text-muted opacity-[var(--opacity-disabled)]'
                }`}
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                Share on WhatsApp
              </a>
              <button
                type="button"
                onClick={() => void handleComplete()}
                disabled={saving || !draft.id || !draft.sentToTenantAt || locked}
                className={`focus-ring inline-flex min-h-11 flex-1 items-center justify-center gap-sm rounded-md border px-md py-sm text-label disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] ${
                  confirmComplete
                    ? 'border-royal bg-royal text-white hover:bg-royal-deep'
                    : 'border-royal/40 bg-surface text-royal hover:border-royal hover:bg-royal/5'
                }`}
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="size-4" aria-hidden="true" />
                )}
                {confirmComplete
                  ? 'Confirm Complete & Mark Vacant'
                  : 'Complete Move-Out & Mark Unit Vacant'}
              </button>
            </div>
            {confirmComplete ? (
              <p className="mt-sm rounded-sm border border-royal/30 bg-royal/5 px-sm py-xs text-caption text-royal">
                This marks Unit {draft.unitLabel} vacant. The settlement, payment history
                and signed lease stay intact. Press the button again to confirm.
              </p>
            ) : null}
          </section>

          {formError ? (
            <p
              role="alert"
              className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
            >
              {formError}
            </p>
          ) : null}

          <div className="sticky bottom-0 z-10 -mx-lg -mb-lg mt-lg border-t border-border bg-surface px-lg py-md">
            {savedMessage ? (
              <p className="mb-sm inline-flex items-start gap-xs text-caption text-success">
                <BadgeCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {savedMessage}
              </p>
            ) : null}
            {confirmFinalize && !locked ? (
              <p className="mb-sm rounded-sm border border-royal/30 bg-royal/5 px-sm py-xs text-caption text-royal">
                {draft.sentToTenantAt
                  ? `Re-sending resets the tenant acknowledgment so they review the updated figures. Unit ${draft.unitLabel} stays occupied. Press the button again to confirm.`
                  : `Sending shares the statement with the tenant for review. Unit ${draft.unitLabel} stays occupied until you complete the move-out. Press the button again to confirm.`}
              </p>
            ) : null}
            <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={pdfBusy}
                className="focus-ring inline-flex min-h-11 items-center justify-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-label text-text hover:border-royal hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
              >
                {pdfBusy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )}
                Download Settlement PDF
              </button>
              <div className="flex flex-col gap-sm sm:flex-row">
                <Button variant="secondary" onClick={onClose} className="min-h-11">
                  Close
                </Button>
                {!locked ? (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => void handleSave('draft')}
                      disabled={saving}
                      className="min-h-11 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                    >
                      {saving ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="size-4" aria-hidden="true" />
                      )}
                      Save Draft
                    </Button>
                    <Button
                      pressable
                      onClick={() => void handleSave('finalized')}
                      disabled={saving}
                      className="min-h-11 bg-electric font-semibold text-white shadow-card hover:bg-electric-deep disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                    >
                      {saving ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : confirmFinalize ? (
                        <Check className="size-4" aria-hidden="true" />
                      ) : (
                        <Send className="size-4" aria-hidden="true" />
                      )}
                      {confirmFinalize
                        ? 'Confirm Send to Tenant'
                        : draft.sentToTenantAt
                          ? 'Update & Re-send to Tenant'
                          : 'Finalize & Send to Tenant'}
                    </Button>
                  </>
                ) : (
                  <span className="inline-flex min-h-11 items-center justify-center gap-xs rounded-md border border-success/30 bg-success-soft px-md py-sm text-caption text-success">
                    <BadgeCheck className="size-4" aria-hidden="true" />
                    Move-out completed on {formatDate(draft.moveOutDate)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </ModalShell>
  )
}
