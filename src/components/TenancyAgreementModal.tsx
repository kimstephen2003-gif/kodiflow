import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  BadgeCheck,
  Check,
  Download,
  FilePenLine,
  ListChecks,
  Loader2,
  Plus,
  Send,
  Trash2,
} from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { StatusBadge } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import {
  DEFAULT_TENANCY_CLAUSES,
  buildTenancyDraft,
  defaultChecklist,
  downloadTenancyAgreementPdf,
  tenancyStatusLabel,
} from '../lib/tenancyAgreement'
import {
  MOVE_IN_CONDITION_LABELS,
  formatBuildingPhysicalAddress,
  type MoveInConditionStatus,
  type TenancyAgreement,
  type TenancyChecklistItem,
  type TenancyLeaseType,
  type Workspace,
} from '../types/kodi'

interface TenancyAgreementModalProps {
  unitId: string
  onClose: () => void
}

interface AgreementErrors {
  leaseStartDate?: string
  monthlyRent?: string
  clauses?: string
  form?: string
}

const leaseTypeOptions: { value: TenancyLeaseType; label: string }[] = [
  { value: 'month-to-month', label: 'Month-to-Month' },
  { value: '12-months', label: '12 Months Fixed' },
]

const conditionOptions: MoveInConditionStatus[] = ['good', 'minor_wear', 'needs_repair']

function fieldClass(hasError = false): string {
  return `mt-xs w-full rounded-sm border bg-surface px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-secondary/40'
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

export function TenancyAgreementModal({ unitId, onClose }: TenancyAgreementModalProps) {
  const { activeProperty, workspaces, loadTenancyAgreement, saveTenancyAgreement } =
    useKodi()
  const match = findUnitContext(workspaces, unitId)
  const property = match?.property ?? activeProperty
  const [draft, setDraft] = useState<TenancyAgreement | null>(() =>
    match ? buildTenancyDraft(match.unit, match.property, match.workspace) : null,
  )
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [errors, setErrors] = useState<AgreementErrors>({})
  const [savedMessage, setSavedMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const loadedUnitRef = useRef<string | null>(null)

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

        setDraft({
          ...saved,
          clauses: saved.clauses.length > 0 ? saved.clauses : [...DEFAULT_TENANCY_CLAUSES],
          checklist:
            saved.checklist.length > 0 ? saved.checklist : defaultChecklist(),
        })
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Could not load the saved agreement. You can still prepare a new one.',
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
  }, [loadTenancyAgreement, unitId])

  function updateDraft<K extends keyof TenancyAgreement>(
    key: K,
    value: TenancyAgreement[K],
  ) {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
    setSavedMessage('')
  }

  function updateChecklist(key: string, patch: Partial<TenancyChecklistItem>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            checklist: current.checklist.map((item) =>
              item.key === key ? { ...item, ...patch } : item,
            ),
          }
        : current,
    )
    setSavedMessage('')
  }

  function updateClause(index: number, value: string) {
    setDraft((current) =>
      current
        ? {
            ...current,
            clauses: current.clauses.map((clause, clauseIndex) =>
              clauseIndex === index ? value : clause,
            ),
          }
        : current,
    )
    setSavedMessage('')
  }

  function removeClause(index: number) {
    setDraft((current) =>
      current
        ? {
            ...current,
            clauses: current.clauses.filter((_, clauseIndex) => clauseIndex !== index),
          }
        : current,
    )
    setSavedMessage('')
  }

  function addClause() {
    setDraft((current) =>
      current ? { ...current, clauses: [...current.clauses, ''] } : current,
    )
    setSavedMessage('')
  }

  async function handleSave() {
    if (!draft) {
      return
    }

    const nextErrors: AgreementErrors = {}

    if (!draft.leaseStartDate) {
      nextErrors.leaseStartDate = 'Choose the lease start date.'
    }

    if (!Number.isFinite(draft.monthlyRent) || draft.monthlyRent <= 0) {
      nextErrors.monthlyRent = 'Enter the monthly rent in KES.'
    }

    if (draft.clauses.every((clause) => clause.trim() === '')) {
      nextErrors.clauses = 'Keep at least one tenancy clause.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSaving(true)
    setErrors({})

    try {
      const saved = await saveTenancyAgreement({
        unitId: draft.unitId,
        leaseStartDate: draft.leaseStartDate,
        leaseType: draft.leaseType,
        noticePeriodDays: draft.noticePeriodDays,
        monthlyRent: draft.monthlyRent,
        securityDeposit: draft.securityDeposit,
        waterTerms: draft.waterTerms,
        electricityTerms: draft.electricityTerms,
        garbageTerms: draft.garbageTerms,
        clauses: draft.clauses,
        checklist: draft.checklist,
        openingWaterReading: draft.openingWaterReading,
        openingElectricityReading: draft.openingElectricityReading,
      })
      setDraft(saved)
      setSavedMessage(
        saved.status === 'signed'
          ? 'Agreement updated. The tenant signature was preserved.'
          : 'Agreement saved and sent to the tenant for signature.',
      )
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'Could not save the agreement.',
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleDownload() {
    if (!draft) {
      return
    }

    setPdfBusy(true)
    setErrors((current) => ({ ...current, form: undefined }))

    try {
      await downloadTenancyAgreementPdf(draft, formatBuildingPhysicalAddress(property))
    } catch (error) {
      setErrors({
        form:
          error instanceof Error ? error.message : 'Could not generate the agreement PDF.',
      })
    } finally {
      setPdfBusy(false)
    }
  }

  const isSigned = draft?.status === 'signed'

  return (
    <ModalShell
      titleId="tenancy-agreement-title"
      kicker="Tenancy & move-in"
      title="Digital tenancy agreement"
      icon={FilePenLine}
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
            aria-label="Agreement context"
            className="rounded-md border border-border bg-background p-md"
          >
            <div className="flex flex-wrap items-start justify-between gap-sm">
              <div className="min-w-0">
                <p className="text-caption uppercase tracking-wide text-text-muted">
                  {draft.propertyName} · Unit {draft.unitLabel}
                </p>
                <p className="mt-xs text-label text-text">
                  Tenant: {draft.tenantName || 'Not assigned yet'}
                  {draft.tenantPhone ? ` · ${draft.tenantPhone}` : ' · No phone on file'}
                </p>
                <p className="text-caption font-normal text-text-muted">
                  Landlord: {draft.landlordName || 'Workspace owner'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-xs">
                <StatusBadge
                  tone={isSigned ? 'success' : draft.status === 'pending_signature' ? 'warning' : 'neutral'}
                >
                  {tenancyStatusLabel(draft)}
                </StatusBadge>
                {loading ? (
                  <span className="inline-flex items-center gap-xs text-caption text-text-muted">
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    Loading saved copy…
                  </span>
                ) : null}
              </div>
            </div>
            {isSigned && draft.signedAt ? (
              <p className="mt-sm inline-flex items-center gap-xs rounded-sm border border-success/30 bg-success-soft px-sm py-xs text-caption text-success">
                <BadgeCheck className="size-3.5" aria-hidden="true" />
                Signed by {draft.signatureName} on {formatDate(draft.signedAt)} ·{' '}
                {new Date(draft.signedAt).toLocaleTimeString('en-KE', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            ) : (
              <p className="mt-sm text-caption font-normal text-text-muted">
                Awaiting Signature · the tenant signs in the KodiFlow tenant portal.
              </p>
            )}
            {loadError ? (
              <p className="mt-sm inline-flex items-start gap-xs text-caption text-warning">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {loadError}
              </p>
            ) : null}
          </section>

          <section
            aria-labelledby="lease-terms-heading"
            className="rounded-lg border border-border bg-background p-md sm:p-lg"
          >
            <div className="flex items-center gap-sm">
              <span className="flex size-9 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                <FilePenLine className="size-4" aria-hidden="true" />
              </span>
              <h3 id="lease-terms-heading" className="text-label text-text">
                Lease terms
              </h3>
            </div>

            <div className="mt-md grid gap-md sm:grid-cols-2">
              <div>
                <label htmlFor="tenancy-lease-start" className="text-caption text-text-muted">
                  Lease Start Date
                </label>
                <input
                  id="tenancy-lease-start"
                  type="date"
                  value={draft.leaseStartDate}
                  onChange={(event) => updateDraft('leaseStartDate', event.target.value)}
                  aria-invalid={Boolean(errors.leaseStartDate)}
                  className={fieldClass(Boolean(errors.leaseStartDate))}
                />
                {errors.leaseStartDate ? (
                  <p className="mt-xs text-caption text-danger">{errors.leaseStartDate}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="tenancy-lease-type" className="text-caption text-text-muted">
                  Lease Type
                </label>
                <select
                  id="tenancy-lease-type"
                  value={draft.leaseType}
                  onChange={(event) =>
                    updateDraft('leaseType', event.target.value as TenancyLeaseType)
                  }
                  className={fieldClass()}
                >
                  {leaseTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tenancy-notice" className="text-caption text-text-muted">
                  Notice Period (days)
                </label>
                <input
                  id="tenancy-notice"
                  type="number"
                  min={0}
                  max={180}
                  value={draft.noticePeriodDays}
                  onChange={(event) =>
                    updateDraft('noticePeriodDays', Number(event.target.value))
                  }
                  className={`${fieldClass()} text-amount`}
                />
              </div>

              <div>
                <label htmlFor="tenancy-rent" className="text-caption text-text-muted">
                  Monthly Rent (KES)
                </label>
                <input
                  id="tenancy-rent"
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={draft.monthlyRent}
                  onChange={(event) => updateDraft('monthlyRent', Number(event.target.value))}
                  aria-invalid={Boolean(errors.monthlyRent)}
                  className={`${fieldClass(Boolean(errors.monthlyRent))} text-amount`}
                />
                {errors.monthlyRent ? (
                  <p className="mt-xs text-caption text-danger">{errors.monthlyRent}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="tenancy-deposit" className="text-caption text-text-muted">
                  Security Deposit Held (KES)
                </label>
                <input
                  id="tenancy-deposit"
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={draft.securityDeposit}
                  onChange={(event) =>
                    updateDraft('securityDeposit', Number(event.target.value))
                  }
                  className={`${fieldClass()} text-amount`}
                />
              </div>

              <div className="grid grid-cols-2 gap-sm">
                <div>
                  <label
                    htmlFor="tenancy-opening-water"
                    className="text-caption text-text-muted"
                  >
                    Opening Water (m³)
                  </label>
                  <input
                    id="tenancy-opening-water"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={draft.openingWaterReading}
                    onChange={(event) =>
                      updateDraft('openingWaterReading', Number(event.target.value))
                    }
                    className={`${fieldClass()} text-amount`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="tenancy-opening-kplc"
                    className="text-caption text-text-muted"
                  >
                    Opening KPLC (kWh)
                  </label>
                  <input
                    id="tenancy-opening-kplc"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={draft.openingElectricityReading}
                    onChange={(event) =>
                      updateDraft('openingElectricityReading', Number(event.target.value))
                    }
                    className={`${fieldClass()} text-amount`}
                  />
                </div>
              </div>
            </div>

            <div className="mt-md grid gap-md sm:grid-cols-3">
              <div>
                <label htmlFor="tenancy-water-terms" className="text-caption text-text-muted">
                  Water Terms
                </label>
                <textarea
                  id="tenancy-water-terms"
                  rows={2}
                  value={draft.waterTerms}
                  onChange={(event) => updateDraft('waterTerms', event.target.value)}
                  className={fieldClass()}
                />
              </div>
              <div>
                <label
                  htmlFor="tenancy-electricity-terms"
                  className="text-caption text-text-muted"
                >
                  KPLC Terms
                </label>
                <textarea
                  id="tenancy-electricity-terms"
                  rows={2}
                  value={draft.electricityTerms}
                  onChange={(event) => updateDraft('electricityTerms', event.target.value)}
                  className={fieldClass()}
                />
              </div>
              <div>
                <label
                  htmlFor="tenancy-garbage-terms"
                  className="text-caption text-text-muted"
                >
                  Garbage Terms
                </label>
                <textarea
                  id="tenancy-garbage-terms"
                  rows={2}
                  value={draft.garbageTerms}
                  onChange={(event) => updateDraft('garbageTerms', event.target.value)}
                  className={fieldClass()}
                />
              </div>
            </div>

            <div className="mt-md">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <h4 className="text-caption uppercase tracking-wide text-text-muted">
                  Residential tenancy clauses
                </h4>
                <button
                  type="button"
                  onClick={addClause}
                  className="focus-ring inline-flex min-h-11 items-center gap-xs rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text hover:border-accent/60 hover:bg-surface-subtle sm:min-h-9"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Add clause
                </button>
              </div>
              {errors.clauses ? (
                <p className="mt-xs text-caption text-danger">{errors.clauses}</p>
              ) : null}
              <ol className="mt-sm space-y-sm">
                {draft.clauses.map((clause, index) => (
                  <li key={index} className="flex items-start gap-sm">
                    <span
                      aria-hidden="true"
                      className="mt-xs flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-caption text-accent-text"
                    >
                      {index + 1}
                    </span>
                    <textarea
                      rows={2}
                      value={clause}
                      aria-label={`Tenancy clause ${index + 1}`}
                      onChange={(event) => updateClause(index, event.target.value)}
                      className="min-w-0 flex-1 rounded-sm border border-border bg-surface px-sm py-sm text-label text-text focus-ring hover:border-secondary/40"
                    />
                    <button
                      type="button"
                      onClick={() => removeClause(index)}
                      aria-label={`Remove clause ${index + 1}`}
                      className="focus-ring mt-xs inline-flex size-11 shrink-0 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:border-danger/60 hover:text-danger sm:size-9"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section
            aria-labelledby="move-in-heading"
            className="rounded-lg border border-border bg-background p-md sm:p-lg"
          >
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div className="flex items-center gap-sm">
                <span className="flex size-9 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                  <ListChecks className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 id="move-in-heading" className="text-label text-text">
                    Move-in condition checklist
                  </h3>
                  <p className="text-caption font-normal text-text-muted">
                    Record the unit condition and opening meter readings with the tenant.
                  </p>
                </div>
              </div>
              <span className="text-caption text-text-muted">
                {draft.checklist.filter((item) => item.status === 'needs_repair').length} flagged
                for repair
              </span>
            </div>

            <ul className="mt-md space-y-sm">
              {draft.checklist.map((item) => (
                <li
                  key={item.key}
                  className="rounded-md border border-border bg-surface p-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <p className="text-label text-text">{item.label}</p>
                    <div
                      role="group"
                      aria-label={`${item.label} condition`}
                      className="flex flex-wrap gap-xs"
                    >
                      {conditionOptions.map((option) => {
                        const isActive = item.status === option
                        const tone =
                          option === 'good'
                            ? 'border-success bg-success-soft text-success'
                            : option === 'minor_wear'
                              ? 'border-warning bg-warning-soft text-warning'
                              : 'border-danger bg-danger-soft text-danger'

                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => updateChecklist(item.key, { status: option })}
                            className={`focus-ring min-h-11 rounded-full border px-sm py-xs text-caption sm:min-h-9 ${
                              isActive
                                ? tone
                                : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                            }`}
                          >
                            {MOVE_IN_CONDITION_LABELS[option]}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <input
                    value={item.notes}
                    onChange={(event) =>
                      updateChecklist(item.key, { notes: event.target.value })
                    }
                    placeholder="Notes (scratches, leaks, missing keys…)"
                    aria-label={`${item.label} notes`}
                    className="mt-xs w-full rounded-sm border border-border bg-background px-sm py-xs text-caption font-normal text-text placeholder:text-text-muted focus-ring hover:border-secondary/40"
                  />
                </li>
              ))}
            </ul>
          </section>

          <section
            aria-labelledby="signature-status-heading"
            className="rounded-lg border border-border bg-background p-md sm:p-lg"
          >
            <h3 id="signature-status-heading" className="text-label text-text">
              Tenant signature status
            </h3>
            {isSigned && draft.signedAt ? (
              <div className="mt-sm rounded-md border border-success/30 bg-success-soft p-md">
                <p className="inline-flex items-center gap-xs text-label text-success">
                  <Check className="size-4" aria-hidden="true" />
                  Signed
                </p>
                <dl className="mt-sm grid gap-sm text-caption sm:grid-cols-3">
                  <div>
                    <dt className="text-text-muted">Typed signature</dt>
                    <dd className="mt-xs font-semibold text-text">{draft.signatureName}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Signed at</dt>
                    <dd className="mt-xs text-text">
                      {formatDate(draft.signedAt)} ·{' '}
                      {new Date(draft.signedAt).toLocaleTimeString('en-KE', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">National ID on file</dt>
                    <dd className="mt-xs font-mono text-text">
                      {draft.tenantIdNumber || 'Not provided'}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="mt-sm rounded-md border border-dashed border-warning/50 bg-warning-soft px-md py-sm text-label text-warning">
                Awaiting Signature · the tenant has not signed this agreement yet.
              </p>
            )}
          </section>

          {errors.form ? (
            <p role="alert" className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger">
              {errors.form}
            </p>
          ) : null}

          <div className="sticky bottom-0 z-10 -mx-lg -mb-lg mt-lg border-t border-border bg-surface px-lg py-md">
            {savedMessage ? (
              <p className="mb-sm inline-flex items-center gap-xs text-caption text-success">
                <Check className="size-3.5" aria-hidden="true" />
                {savedMessage}
              </p>
            ) : null}
            <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={pdfBusy}
                className="focus-ring inline-flex min-h-11 items-center justify-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-label text-text hover:border-accent hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
              >
                {pdfBusy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )}
                Download Agreement PDF
              </button>
              <div className="flex flex-col gap-sm sm:flex-row">
                <Button variant="secondary" onClick={onClose} className="min-h-11">
                  Close
                </Button>
                <Button
                  pressable
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="min-h-11 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="size-4" aria-hidden="true" />
                  )}
                  {saving
                    ? 'Saving…'
                    : isSigned
                      ? 'Save Changes'
                      : 'Save & Send to Tenant'}
                </Button>
              </div>
            </div>
            {draft.monthlyRent > 0 ? (
              <p className="mt-sm text-caption font-normal text-text-muted">
                Rent {formatKes(draft.monthlyRent)} · Deposit{' '}
                {formatKes(draft.securityDeposit)} · Opening meters{' '}
                {formatNumber(draft.openingWaterReading)} m³ /{' '}
                {formatNumber(draft.openingElectricityReading)} kWh
              </p>
            ) : null}
          </div>
        </div>
      )}
    </ModalShell>
  )
}
