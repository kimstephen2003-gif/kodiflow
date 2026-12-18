import { useState } from 'react'
import { Inbox, Loader2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { ModalShell } from './ModalShell'
import { StatusBadge, type BadgeTone } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatDate } from '../lib/format'
import type { RentalApplication, RentalApplicationStatus } from '../types/kodi'

interface RentalApplicationsModalProps {
  onClose: () => void
  onApprove: (application: RentalApplication) => void
}

const statusMeta: Record<
  RentalApplicationStatus,
  { label: string; tone: BadgeTone }
> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  declined: { label: 'Declined', tone: 'neutral' },
}

export function RentalApplicationsModal({
  onClose,
  onApprove,
}: RentalApplicationsModalProps) {
  const { activeProperty, rentalApplications, updateRentalApplicationStatus } = useKodi()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const unitIds = new Set(activeProperty.units.map((unit) => unit.id))
  const applications = rentalApplications
    .filter((application) => unitIds.has(application.unitId))
    .sort((a, b) => {
      const pendingDelta =
        (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)
      return pendingDelta !== 0
        ? pendingDelta
        : b.createdAt.localeCompare(a.createdAt)
    })
  const pendingCount = applications.filter((app) => app.status === 'pending').length

  async function handleStatus(
    application: RentalApplication,
    status: RentalApplicationStatus,
  ) {
    setBusyId(application.id)
    setActionError('')

    try {
      await updateRentalApplicationStatus(application.id, status)

      if (status === 'approved') {
        onApprove(application)
      }
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not update the application.',
      )
    } finally {
      setBusyId(null)
    }
  }

  return (
    <ModalShell
      titleId="rental-applications-title"
      kicker="Tenant inbox"
      title="Rental applications"
      icon={Inbox}
      onClose={onClose}
      maxWidth="max-w-[42rem]"
    >
      <div className="mt-md space-y-md">
        <p className="text-caption font-normal text-text-muted">
          Applicants for vacant units at {activeProperty.name}.{' '}
          {pendingCount > 0
            ? `${pendingCount} ${pendingCount === 1 ? 'application is' : 'applications are'} waiting for review.`
            : 'Nothing is waiting for review.'}
        </p>

        {actionError ? (
          <p
            role="alert"
            className="rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger"
          >
            {actionError}
          </p>
        ) : null}

        {applications.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-background p-lg text-center">
            <Inbox className="mx-auto size-7 text-text-muted" aria-hidden="true" />
            <p className="mt-sm text-label text-text">No applications yet</p>
            <p className="mt-xs text-caption font-normal text-text-muted">
              Share your vacant listing link so tenants can apply.
            </p>
          </div>
        ) : (
          <ul className="space-y-sm">
            {applications.map((application) => {
              const meta = statusMeta[application.status]
              const busy = busyId === application.id

              return (
                <li
                  key={application.id}
                  className="rounded-md border border-border bg-background p-md"
                >
                  <div className="flex flex-wrap items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <p className="text-label text-text">{application.applicantName}</p>
                      <p className="text-caption font-normal text-text-muted">
                        Unit {application.unitLabel || 'n/a'} · {application.applicantPhone}
                      </p>
                    </div>
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                  </div>

                  <dl className="mt-sm grid gap-x-md gap-y-xs text-caption sm:grid-cols-2">
                    <div className="flex min-w-0 justify-between gap-sm">
                      <dt className="text-text-muted">Email</dt>
                      <dd className="truncate text-text">
                        {application.applicantEmail || 'Not provided'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-sm">
                      <dt className="text-text-muted">National ID</dt>
                      <dd className="font-mono text-text">
                        {application.idNumber || 'Not provided'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-sm">
                      <dt className="text-text-muted">Occupation</dt>
                      <dd className="text-text">{application.occupation || 'Not provided'}</dd>
                    </div>
                    <div className="flex justify-between gap-sm">
                      <dt className="text-text-muted">Preferred move-in</dt>
                      <dd className="text-text">
                        {application.preferredMoveIn
                          ? formatDate(application.preferredMoveIn)
                          : 'Any time'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-sm">
                      <dt className="text-text-muted">Occupants</dt>
                      <dd className="font-mono tabular-nums text-text">
                        {application.occupants}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-sm">
                      <dt className="text-text-muted">Received</dt>
                      <dd className="text-text">{formatDate(application.createdAt)}</dd>
                    </div>
                  </dl>

                  {application.notes ? (
                    <p className="mt-sm rounded-sm border border-border bg-surface px-sm py-xs text-caption font-normal text-text-muted">
                      {application.notes}
                    </p>
                  ) : null}

                  {application.status === 'pending' ? (
                    <div className="mt-sm flex flex-col gap-sm sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatus(application, 'declined')}
                        className="focus-ring inline-flex min-h-11 items-center justify-center gap-xs rounded-md border border-border bg-surface px-md py-sm text-caption text-text-muted hover:border-danger/60 hover:text-danger disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] sm:min-h-9"
                      >
                        <ThumbsDown className="size-3.5" aria-hidden="true" />
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatus(application, 'approved')}
                        className="focus-ring inline-flex min-h-11 items-center justify-center gap-xs rounded-md bg-electric px-md py-sm text-caption font-semibold text-white hover:bg-electric-deep disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] sm:min-h-9"
                      >
                        {busy ? (
                          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <ThumbsUp className="size-3.5" aria-hidden="true" />
                        )}
                        Approve &amp; Assign
                      </button>
                    </div>
                  ) : application.status === 'approved' ? (
                    <p className="mt-sm text-caption font-normal text-success">
                      Approved. Assign the tenant in the unit form if you have not saved it
                      yet.
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </ModalShell>
  )
}
