import { useState, type FormEvent } from 'react'
import { BadgeCheck, Loader2, Send } from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { useKodi } from '../context/KodiContext'
import { supabase } from '../lib/supabase'
import { formatKes } from '../lib/format'
import { validateIdNumber } from '../lib/validation'
import type { PublicVacantUnit } from '../types/kodi'

interface RentalApplicationModalProps {
  unit: PublicVacantUnit
  onClose: () => void
}

interface ApplicationErrors {
  applicantName?: string
  applicantPhone?: string
  idNumber?: string
  occupants?: string
  form?: string
}

function fieldClass(hasError = false): string {
  return `mt-xs w-full rounded-sm border bg-surface px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-royal/40'
  }`
}

export function RentalApplicationModal({ unit, onClose }: RentalApplicationModalProps) {
  const { submitRentalApplication } = useKodi()
  const [applicantName, setApplicantName] = useState('')
  const [applicantPhone, setApplicantPhone] = useState('')
  const [applicantEmail, setApplicantEmail] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [occupation, setOccupation] = useState('')
  const [preferredMoveIn, setPreferredMoveIn] = useState('')
  const [occupants, setOccupants] = useState('1')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<ApplicationErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [reference, setReference] = useState('')

  const isDemo = !supabase
  const liveIdNumberError = validateIdNumber(idNumber)
  const idNumberError = liveIdNumberError ?? errors.idNumber

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: ApplicationErrors = {}
    const parsedOccupants = Number(occupants)

    if (applicantName.trim().length < 2) {
      nextErrors.applicantName = 'Enter your full name.'
    }

    if (applicantPhone.replace(/\D/g, '').length < 9) {
      nextErrors.applicantPhone = 'Enter a valid phone number, e.g. 0712345678.'
    }

    const idError = validateIdNumber(idNumber)

    if (idError) {
      nextErrors.idNumber = idError
    }

    if (!Number.isFinite(parsedOccupants) || parsedOccupants < 1) {
      nextErrors.occupants = 'Occupants must be at least one.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    setErrors({})

    try {
      const saved = await submitRentalApplication({
        unitId: unit.unitId,
        applicantName,
        applicantPhone,
        applicantEmail,
        idNumber,
        occupation,
        preferredMoveIn: preferredMoveIn || null,
        occupants: parsedOccupants,
        notes,
      })
      setReference(saved.id)
    } catch (error) {
      setErrors({
        form:
          error instanceof Error
            ? error.message
            : 'Could not submit the application. Try again.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalShell
      titleId="rental-application-title"
      kicker="Vacant unit application"
      title={`Apply for Unit ${unit.unitLabel}`}
      icon={Send}
      onClose={onClose}
      maxWidth="max-w-[34rem]"
    >
      {reference ? (
        <div className="mt-md space-y-md">
          <div className="rounded-md border border-success/30 bg-success-soft p-md">
            <p className="inline-flex items-center gap-xs text-label text-success">
              <BadgeCheck className="size-4" aria-hidden="true" />
              Application received
            </p>
            <p className="mt-sm text-label text-text">
              {unit.propertyName} · Unit {unit.unitLabel}
            </p>
            <p className="mt-xs text-caption font-normal text-text-muted">
              The landlord will review your application and contact you on{' '}
              {applicantPhone || 'the phone number you provided'}.
            </p>
            <p className="mt-xs break-all font-mono text-caption text-text-muted">
              Reference: {reference}
            </p>
            {isDemo ? (
              <p className="mt-sm rounded-sm border border-dashed border-border bg-surface px-sm py-xs text-caption font-normal text-text-muted">
                Demo Mode: this application was kept in local browser state only, not
                sent to Supabase.
              </p>
            ) : null}
          </div>
          <Button onClick={onClose} className="w-full">
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-md space-y-md">
          <div className="rounded-md border border-border bg-background p-md">
            <p className="text-caption uppercase tracking-wide text-royal">
              {unit.propertyName} · Unit {unit.unitLabel}
            </p>
            <p className="mt-xs text-label text-text">
              {unit.unitType} · Floor {unit.floor} · {formatKes(unit.monthlyRent)} / month
            </p>
            <p className="text-caption font-normal text-text-muted">
              Deposit {formatKes(unit.deposit)} · Water {formatKes(unit.waterRate)}/m³ ·
              KPLC{' '}
              {unit.electricityBillingMode === 'direct_token'
                ? 'prepaid tokens'
                : unit.electricityBillingMode === 'fixed'
                  ? `${formatKes(unit.fixedElectricityFee)}/month`
                  : `${formatKes(unit.electricityRate)}/kWh`}
            </p>
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="application-name" className="text-caption text-text-muted">
                Full Name *
              </label>
              <input
                id="application-name"
                value={applicantName}
                onChange={(event) => {
                  setApplicantName(event.target.value)
                  setErrors((current) => ({ ...current, applicantName: undefined }))
                }}
                placeholder="e.g. Jane Wanjiku"
                aria-invalid={Boolean(errors.applicantName)}
                className={fieldClass(Boolean(errors.applicantName))}
              />
              {errors.applicantName ? (
                <p className="mt-xs text-caption text-danger">{errors.applicantName}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="application-phone" className="text-caption text-text-muted">
                Phone *
              </label>
              <input
                id="application-phone"
                value={applicantPhone}
                onChange={(event) => {
                  setApplicantPhone(event.target.value)
                  setErrors((current) => ({ ...current, applicantPhone: undefined }))
                }}
                inputMode="tel"
                placeholder="0712345678"
                aria-invalid={Boolean(errors.applicantPhone)}
                className={fieldClass(Boolean(errors.applicantPhone))}
              />
              {errors.applicantPhone ? (
                <p className="mt-xs text-caption text-danger">{errors.applicantPhone}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="application-email" className="text-caption text-text-muted">
                Email
              </label>
              <input
                id="application-email"
                type="email"
                value={applicantEmail}
                onChange={(event) => setApplicantEmail(event.target.value)}
                placeholder="you@example.com"
                className={fieldClass()}
              />
            </div>

            <div>
              <label htmlFor="application-id" className="text-caption text-text-muted">
                National ID
              </label>
              <input
                id="application-id"
                value={idNumber}
                onChange={(event) => {
                  setIdNumber(event.target.value)
                  setErrors((current) => ({ ...current, idNumber: undefined }))
                }}
                inputMode="numeric"
                maxLength={10}
                autoComplete="off"
                placeholder="e.g. 12345678"
                aria-invalid={Boolean(idNumberError)}
                aria-describedby={idNumberError ? 'application-id-error' : undefined}
                className={fieldClass(Boolean(idNumberError))}
              />
              {idNumberError ? (
                <p id="application-id-error" className="mt-xs text-caption text-danger">
                  {idNumberError}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="application-occupation" className="text-caption text-text-muted">
                Occupation
              </label>
              <input
                id="application-occupation"
                value={occupation}
                onChange={(event) => setOccupation(event.target.value)}
                placeholder="e.g. Teacher"
                className={fieldClass()}
              />
            </div>

            <div>
              <label htmlFor="application-move-in" className="text-caption text-text-muted">
                Preferred Move-In
              </label>
              <input
                id="application-move-in"
                type="date"
                value={preferredMoveIn}
                onChange={(event) => setPreferredMoveIn(event.target.value)}
                className={fieldClass()}
              />
            </div>

            <div>
              <label htmlFor="application-occupants" className="text-caption text-text-muted">
                Occupants
              </label>
              <input
                id="application-occupants"
                type="number"
                min={1}
                max={50}
                inputMode="numeric"
                value={occupants}
                onChange={(event) => {
                  setOccupants(event.target.value)
                  setErrors((current) => ({ ...current, occupants: undefined }))
                }}
                aria-invalid={Boolean(errors.occupants)}
                className={fieldClass(Boolean(errors.occupants))}
              />
              {errors.occupants ? (
                <p className="mt-xs text-caption text-danger">{errors.occupants}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="application-notes" className="text-caption text-text-muted">
              Message to the landlord
            </label>
            <textarea
              id="application-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Anything the landlord should know: job, references, move-in timing…"
              className={fieldClass()}
            />
          </div>

          {errors.form ? (
            <p
              role="alert"
              className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
            >
              {errors.form}
            </p>
          ) : null}

          <p className="text-caption font-normal text-text-muted">
            Your name, phone and application details are sent only to this unit's
            landlord. They are never shown on the public listing.
          </p>

          <div className="flex flex-col gap-sm sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose} className="min-h-11">
              Cancel
            </Button>
            <Button
              pressable
              type="submit"
              disabled={submitting}
              className="min-h-11 bg-electric text-white hover:bg-electric-deep disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
              {submitting ? 'Submitting…' : 'Submit Application'}
            </Button>
          </div>
        </form>
      )}
    </ModalShell>
  )
}
