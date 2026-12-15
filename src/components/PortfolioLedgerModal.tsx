import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Download, Search, X } from 'lucide-react'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { StatusBadge } from './StatusBadge'
import { useKodi } from '../context/KodiContext'
import { formatDate, formatKes } from '../lib/format'
import type { ExpenseCategory, PaymentMethod } from '../types/kodi'

interface PortfolioLedgerModalProps {
  onClose: () => void
}

type EntryTypeFilter = 'all' | 'payments' | 'expenses'
type MethodFilter = 'all' | PaymentMethod

interface LedgerEntry {
  id: string
  kind: 'payment' | 'expense'
  date: string
  amount: number
  buildingName: string
  unitLabel: string
  title: string
  subtitle: string
  method: PaymentMethod | null
  reference: string
  category: ExpenseCategory | null
  searchText: string
}

const entryTypeOptions: { value: EntryTypeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'payments', label: 'Payments' },
  { value: 'expenses', label: 'Expenses' },
]

const methodOptions: { value: MethodFilter; label: string }[] = [
  { value: 'all', label: 'All methods' },
  { value: 'M-Pesa', label: 'M-Pesa' },
  { value: 'Bank Transfer', label: 'Bank Transfer' },
  { value: 'Cash', label: 'Cash' },
]

const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  utilities: 'Utilities',
  repairs: 'Repairs',
  security: 'Security',
  management: 'Management',
  salaries: 'Salaries',
  garbage: 'Garbage',
  taxes: 'Taxes',
  other: 'Other',
}

function csvCell(value: string | number): string {
  const text = String(value)
  return `"${text.replace(/"/g, '""')}"`
}

function csvDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'portfolio'
  )
}

export function PortfolioLedgerModal({ onClose }: PortfolioLedgerModalProps) {
  const { activeWorkspace, payments, expenses, deleteExpense } = useKodi()
  const [entryType, setEntryType] = useState<EntryTypeFilter>('all')
  const [method, setMethod] = useState<MethodFilter>('all')
  const [query, setQuery] = useState('')

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const entries = useMemo<LedgerEntry[]>(() => {
    const unitsById = new Map(
      activeWorkspace.properties.flatMap((property) =>
        property.units.map((unit) => [unit.id, { unit, buildingName: property.name }] as const),
      ),
    )
    const buildingNames = new Map(
      activeWorkspace.properties.map((property) => [property.id, property.name]),
    )
    const paymentEntries: LedgerEntry[] = payments.flatMap((payment) => {
      const match = unitsById.get(payment.unitId)

      if (!match) {
        return []
      }

      const unitLabel = `Unit ${match.unit.unitNumber}`
      const title = match.unit.tenantName ?? `Vacant ${unitLabel}`
      const subtitle = `${payment.method} · Ref ${payment.reference}`

      return [
        {
          id: payment.id,
          kind: 'payment' as const,
          date: payment.date,
          amount: payment.amount,
          buildingName: match.buildingName,
          unitLabel,
          title,
          subtitle,
          method: payment.method,
          reference: payment.reference,
          category: null,
          searchText: `${title} ${unitLabel} ${match.buildingName} ${payment.reference} ${payment.method}`.toLowerCase(),
        },
      ]
    })
    const expenseEntries: LedgerEntry[] = expenses
      .filter((expense) => buildingNames.has(expense.propertyId))
      .map((expense) => {
        const unitLabel = expense.unitNumber
          ? `Unit ${expense.unitNumber}`
          : 'Building-Wide'
        const buildingName = buildingNames.get(expense.propertyId) ?? 'Unknown building'
        const categoryLabel = expenseCategoryLabels[expense.category]
        const subtitle = `${categoryLabel}${expense.vendor ? ` · ${expense.vendor}` : ''}`

        return {
          id: expense.id,
          kind: 'expense',
          date: expense.date,
          amount: expense.amount,
          buildingName,
          unitLabel,
          title: expense.description,
          subtitle,
          method: null,
          reference: expense.vendor ?? '',
          category: expense.category,
          searchText: `${expense.description} ${unitLabel} ${buildingName} ${subtitle}`.toLowerCase(),
        }
      })

    return [...paymentEntries, ...expenseEntries].sort((a, b) => {
      const dateDifference = new Date(b.date).getTime() - new Date(a.date).getTime()
      return dateDifference === 0 ? b.id.localeCompare(a.id) : dateDifference
    })
  }, [activeWorkspace, payments, expenses])

  const normalizedQuery = query.trim().toLowerCase()
  const filteredEntries = entries.filter((entry) => {
    if (entryType === 'payments' && entry.kind !== 'payment') {
      return false
    }

    if (entryType === 'expenses' && entry.kind !== 'expense') {
      return false
    }

    if (method !== 'all' && (entry.kind !== 'payment' || entry.method !== method)) {
      return false
    }

    if (normalizedQuery && !entry.searchText.includes(normalizedQuery)) {
      return false
    }

    return true
  })

  const paymentTotal = filteredEntries
    .filter((entry) => entry.kind === 'payment')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const expenseTotal = filteredEntries
    .filter((entry) => entry.kind === 'expense')
    .reduce((sum, entry) => sum + entry.amount, 0)

  function handleExportCsv() {
    const header = [
      'Date',
      'Type',
      'Building',
      'Unit',
      'Description',
      'Method / Category',
      'Reference / Vendor',
      'Amount (KES)',
    ]
    const rows = filteredEntries.map((entry) => [
      csvDate(entry.date),
      entry.kind === 'payment' ? 'Payment' : 'Expense',
      entry.buildingName,
      entry.unitLabel,
      entry.title,
      entry.kind === 'payment' ? entry.method ?? '' : entry.subtitle,
      entry.reference,
      entry.amount,
    ])
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => csvCell(cell)).join(','))
      .join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = `kodiflow-ledger-${slugify(activeWorkspace.portfolioName)}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close portfolio ledger"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-background/80"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="portfolio-ledger-title"
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        transition={{ type: 'spring', stiffness: 340, damping: 30 }}
        className="pulse-box relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevated"
      >
        <div className="flex items-start justify-between gap-sm border-b border-border p-lg">
          <div>
            <p className="text-caption uppercase tracking-wide text-primary">
              Unified portfolio ledger
            </p>
            <h2 id="portfolio-ledger-title" className="mt-xs text-section text-primary">
              {activeWorkspace.portfolioName}
            </h2>
            <p className="mt-xs text-caption text-text-muted">
              {entries.length} entries across {activeWorkspace.properties.length}{' '}
              {activeWorkspace.properties.length === 1 ? 'building' : 'buildings'} · payments
              and operating expenses in one chronological view.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close portfolio ledger"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-sm border-b border-border p-lg">
          <div className="flex flex-col gap-sm lg:flex-row lg:items-center lg:justify-between">
            <div
              className="flex flex-wrap gap-xs"
              role="group"
              aria-label="Filter ledger entry type"
            >
              {entryTypeOptions.map((option) => {
                const isActive = entryType === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setEntryType(option.value)}
                    className={`focus-ring rounded-full border px-sm py-xs text-caption ${
                      isActive
                        ? 'border-primary bg-primary text-primary-contrast'
                        : 'border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-surface-subtle hover:text-text'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-sm sm:flex-row sm:items-center">
              <label className="sr-only" htmlFor="ledger-method-filter">
                Filter by payment method
              </label>
              <select
                id="ledger-method-filter"
                value={method}
                onChange={(event) => setMethod(event.target.value as MethodFilter)}
                disabled={entryType === 'expenses'}
                className="focus-ring rounded-sm border border-border bg-background px-sm py-xs text-caption text-text hover:border-secondary/40 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
              >
                {methodOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-sm top-1/2 size-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search tenant, unit, M-Pesa ref…"
                  aria-label="Search ledger"
                  className="focus-ring w-full rounded-sm border border-border bg-background py-xs pl-xl pr-sm text-caption text-text placeholder:text-text-muted hover:border-secondary/40 sm:w-64"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-sm font-mono text-caption tabular-nums text-text-muted">
            <StatusBadge tone="success">
              In {formatKes(paymentTotal)}
            </StatusBadge>
            <StatusBadge tone="warning">
              Out {formatKes(expenseTotal)}
            </StatusBadge>
            <StatusBadge tone={paymentTotal - expenseTotal >= 0 ? 'accent' : 'danger'}>
              Net {formatKes(paymentTotal - expenseTotal)}
            </StatusBadge>
          </div>
        </div>

        <div className="flex-1 overflow-x-auto overflow-y-auto">
          {filteredEntries.length > 0 ? (
            <table className="w-full min-w-[48rem] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-surface-subtle">
                <tr>
                  {[
                    'Date',
                    'Entry',
                    'Building',
                    'Unit',
                    'Details',
                    'Method / Category',
                    'Amount',
                    '',
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-md py-sm text-caption uppercase tracking-wide text-text-muted"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => (
                  <tr key={`${entry.kind}-${entry.id}`} className="border-t border-border">
                    <td className="px-md py-sm text-caption text-text-muted">
                      {formatDate(entry.date)}
                    </td>
                    <td className="px-md py-sm">
                      <StatusBadge tone={entry.kind === 'payment' ? 'success' : 'warning'}>
                        {entry.kind === 'payment' ? 'Payment' : 'Expense'}
                      </StatusBadge>
                    </td>
                    <td className="px-md py-sm text-label text-text">{entry.buildingName}</td>
                    <td className="px-md py-sm text-label text-text">{entry.unitLabel}</td>
                    <td className="px-md py-sm">
                      <p className="text-label text-text">{entry.title}</p>
                      <p className="text-caption text-text-muted">{entry.subtitle}</p>
                    </td>
                    <td className="px-md py-sm text-caption text-text-muted">
                      {entry.kind === 'payment'
                        ? entry.method
                        : entry.category
                          ? expenseCategoryLabels[entry.category]
                          : '—'}
                    </td>
                    <td className="px-md py-sm text-right">
                      <span
                        className={`text-amount ${
                          entry.kind === 'payment' ? 'text-success' : 'text-text'
                        }`}
                      >
                        {entry.kind === 'payment' ? '+' : '−'}
                        {formatKes(entry.amount)}
                      </span>
                    </td>
                    <td className="px-md py-sm text-right">
                      {entry.kind === 'expense' ? (
                        <ConfirmDeleteButton
                          onConfirm={() => deleteExpense(entry.id)}
                          label="Delete"
                          confirmLabel="Confirm?"
                          ariaLabel={`Delete expense ${entry.title}`}
                        />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-xl text-center text-label text-text-muted">
              No ledger entries match these filters.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-sm border-t border-border p-lg sm:flex-row sm:items-center sm:justify-between">
          <p className="text-caption text-text-muted">
            Showing {filteredEntries.length} of {entries.length} entries for{' '}
            {activeWorkspace.portfolioName}.
          </p>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEntries.length === 0}
            className="focus-ring inline-flex items-center justify-center gap-xs rounded-md bg-primary px-md py-sm text-label font-semibold text-primary-contrast shadow-card hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
          >
            <Download className="size-4" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </motion.div>
    </div>
  )
}
