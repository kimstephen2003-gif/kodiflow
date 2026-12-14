import { useMemo, useState } from 'react'
import { ScrollText } from 'lucide-react'
import { ModalShell } from './ModalShell'
import { StatusBadge, type BadgeTone } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import type { AuditLogEntry } from '../types/kodi'

type AuditFilter = 'all' | 'meter' | 'repairs' | 'payments'

const auditFilters: { value: AuditFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'meter', label: 'Meter Readings' },
  { value: 'repairs', label: 'Repairs' },
  { value: 'payments', label: 'Payments' },
]

const timestampFormatter = new Intl.DateTimeFormat('en-KE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function formatTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown time' : timestampFormatter.format(date)
}

function actionMeta(entry: AuditLogEntry): { label: string; tone: BadgeTone } {
  if (entry.actionType === 'meter_reading') {
    return { label: 'Meter Reading', tone: 'accent' }
  }

  if (entry.actionType === 'repair') {
    return { label: 'Repair', tone: 'warning' }
  }

  if (entry.actionType === 'payment') {
    return { label: 'Payment', tone: 'success' }
  }

  if (entry.actionType === 'sms_batch') {
    return { label: 'SMS Batch', tone: 'success' }
  }

  if (entry.actionType === 'move_out') {
    return { label: 'Move-out', tone: 'danger' }
  }

  if (entry.actionType === 'caretaker') {
    return { label: 'Caretaker', tone: 'neutral' }
  }

  return { label: 'Unit Update', tone: 'neutral' }
}

function matchesFilter(entry: AuditLogEntry, filter: AuditFilter): boolean {
  if (filter === 'all') {
    return true
  }

  if (filter === 'meter') {
    return entry.actionType === 'meter_reading'
  }

  if (filter === 'repairs') {
    return entry.actionType === 'repair'
  }

  return entry.actionType === 'payment' || entry.actionType === 'sms_batch'
}

export function AuditTrailModal({ onClose }: { onClose: () => void }) {
  const { activeProperty, auditLog } = useKodi()
  const [filter, setFilter] = useState<AuditFilter>('all')

  const buildingEntries = useMemo(
    () =>
      auditLog
        .filter((entry) => entry.buildingId === activeProperty.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [activeProperty.id, auditLog],
  )
  const entries = buildingEntries.filter((entry) => matchesFilter(entry, filter))

  return (
    <ModalShell
      titleId="audit-trail-title"
      kicker={`${activeProperty.name} · accountability feed`}
      title="Audit Log"
      icon={ScrollText}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="mt-md space-y-md">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <div className="flex flex-wrap gap-xs" role="group" aria-label="Filter audit entries">
            {auditFilters.map((option) => {
              const isActive = filter === option.value

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setFilter(option.value)}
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
          <StatusBadge tone="neutral">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
          </StatusBadge>
        </div>

        {entries.length === 0 ? (
          <p className="rounded-md border border-border bg-background p-md text-caption text-text-muted">
            No audit entries for this filter yet. Meter sheet saves, repairs, payments, and
            unit changes are logged automatically.
          </p>
        ) : (
          <ol className="max-h-[30rem] space-y-sm overflow-y-auto pr-xs">
            {entries.map((entry) => {
              const meta = actionMeta(entry)

              return (
                <li
                  key={entry.id}
                  className="rounded-md border border-border bg-background p-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-xs text-label text-text">
                        {entry.actorName}
                        <span className="rounded-full border border-border bg-surface px-xs text-caption capitalize text-text-muted">
                          {entry.actorRole}
                        </span>
                        {entry.unitCode ? (
                          <span className="font-mono text-caption text-text-muted">
                            Unit {entry.unitCode}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-xs text-caption font-normal text-text-muted">
                        {formatTimestamp(entry.createdAt)}
                      </p>
                    </div>
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                  </div>
                  <p className="mt-sm text-body text-text">{entry.summary}</p>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </ModalShell>
  )
}
