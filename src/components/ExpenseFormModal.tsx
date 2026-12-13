import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Plus, X } from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'
import type { ExpenseCategory } from '../types/kodi'

interface ExpenseFormModalProps {
  onClose: () => void
}

interface ExpenseErrors {
  category?: string
  description?: string
  amount?: string
  date?: string
  form?: string
}

interface ExpenseCategoryOption {
  id: string
  label: string
  category: ExpenseCategory
  hint: string
}

const expenseCategoryOptions: ExpenseCategoryOption[] = [
  {
    id: 'kplc',
    label: 'KPLC Utility Bill',
    category: 'utilities',
    hint: 'Bulk Kenya Power bill or prepaid tokens',
  },
  {
    id: 'water',
    label: 'Water Utility Bill',
    category: 'utilities',
    hint: 'Water company or borehole pumping costs',
  },
  {
    id: 'garbage',
    label: 'Garbage Collection',
    category: 'garbage',
    hint: 'Waste collection services',
  },
  {
    id: 'repairs',
    label: 'Repairs & Maintenance',
    category: 'repairs',
    hint: 'Plumbing, electrical, painting, spare parts',
  },
  {
    id: 'caretaker',
    label: 'Caretaker & Security',
    category: 'security',
    hint: 'Caretaker wages, guards, security services',
  },
  {
    id: 'other',
    label: 'Other',
    category: 'other',
    hint: 'Any other operating cost',
  },
]

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function ExpenseFormModal({ onClose }: ExpenseFormModalProps) {
  const { activeProperty, addExpense } = useKodi()
  const [categoryId, setCategoryId] = useState('')
  const [unitId, setUnitId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [vendor, setVendor] = useState('')
  const [receiptAttached, setReceiptAttached] = useState(false)
  const [errors, setErrors] = useState<ExpenseErrors>({})

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const selectedOption = expenseCategoryOptions.find((option) => option.id === categoryId)
  const canSubmit = Boolean(categoryId && notes.trim() && amount.trim() && date)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: ExpenseErrors = {}
    const parsedAmount = Number(amount)

    if (!selectedOption) {
      nextErrors.category = 'Select an expense category.'
    }

    if (!notes.trim()) {
      nextErrors.description = 'Add a reference or note for this expense.'
    }

    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = 'Enter an amount greater than zero.'
    }

    if (!date) {
      nextErrors.date = 'Expense date is required.'
    }

    if (Object.keys(nextErrors).length > 0 || !selectedOption) {
      setErrors(nextErrors)
      return
    }

    try {
      addExpense({
        propertyId: activeProperty.id,
        category: selectedOption.category,
        unitId: unitId || undefined,
        description: notes,
        vendor,
        amount: parsedAmount,
        date,
        receiptAttached,
      })
      onClose()
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'Could not log expense.',
      })
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close expense modal"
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
        aria-labelledby="expense-form-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative max-h-screen w-full max-w-copy overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated"
      >
        <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div>
            <p className="text-caption uppercase tracking-wide text-primary">
              {activeProperty.name}
            </p>
            <h2 id="expense-form-title" className="mt-xs text-section text-primary">
              Log Operating Expense
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense modal"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-md space-y-md">
          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="expense-form-category" className="text-caption text-text-muted">
                Category
              </label>
              <select
                id="expense-form-category"
                value={categoryId}
                onChange={(event) => {
                  setCategoryId(event.target.value)
                  setErrors((current) => ({ ...current, category: undefined, form: undefined }))
                }}
                aria-invalid={Boolean(errors.category)}
                aria-describedby={
                  errors.category ? 'expense-form-category-error' : undefined
                }
                className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text ${
                  errors.category
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              >
                <option value="">Select category</option>
                {expenseCategoryOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.category ? (
                <p id="expense-form-category-error" className="mt-xs text-caption text-danger">
                  {errors.category}
                </p>
              ) : selectedOption ? (
                <p className="mt-xs text-caption text-text-muted">{selectedOption.hint}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="expense-form-scope" className="text-caption text-text-muted">
                Scope
              </label>
              <select
                id="expense-form-scope"
                value={unitId}
                onChange={(event) => setUnitId(event.target.value)}
                className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-secondary/40"
              >
                <option value="">Building-Wide</option>
                {activeProperty.units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    Unit {unit.unitNumber} · {unit.type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="expense-form-notes" className="text-caption text-text-muted">
              Reference / Notes
            </label>
            <input
              id="expense-form-notes"
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value)
                setErrors((current) => ({ ...current, description: undefined, form: undefined }))
              }}
              placeholder="e.g. KPLC bill Aug · meter SLN-8842"
              aria-invalid={Boolean(errors.description)}
              aria-describedby={
                errors.description ? 'expense-form-notes-error' : undefined
              }
              className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted ${
                errors.description
                  ? 'border-danger hover:border-danger focus-ring-danger'
                  : 'border-border hover:border-secondary/40'
              }`}
            />
            {errors.description ? (
              <p id="expense-form-notes-error" className="mt-xs text-caption text-danger">
                {errors.description}
              </p>
            ) : null}
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="expense-form-amount" className="text-caption text-text-muted">
                Amount (KES)
              </label>
              <input
                id="expense-form-amount"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value)
                  setErrors((current) => ({ ...current, amount: undefined, form: undefined }))
                }}
                inputMode="decimal"
                placeholder="e.g. 12500"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'expense-form-amount-error' : undefined}
                className={`mt-xs w-full rounded-sm border bg-background px-sm py-sm font-mono text-amount tabular-nums text-text placeholder:text-text-muted focus-ring ${
                  errors.amount
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              />
              {errors.amount ? (
                <p id="expense-form-amount-error" className="mt-xs text-caption text-danger">
                  {errors.amount}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="expense-form-vendor" className="text-caption text-text-muted">
                Vendor / Paid To
              </label>
              <input
                id="expense-form-vendor"
                value={vendor}
                onChange={(event) => setVendor(event.target.value)}
                placeholder="e.g. Kenya Power"
                className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted hover:border-secondary/40"
              />
            </div>
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="expense-form-date" className="text-caption text-text-muted">
                Expense Date
              </label>
              <input
                id="expense-form-date"
                type="date"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value)
                  setErrors((current) => ({ ...current, date: undefined, form: undefined }))
                }}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={errors.date ? 'expense-form-date-error' : undefined}
                className={`focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text ${
                  errors.date
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              />
              {errors.date ? (
                <p id="expense-form-date-error" className="mt-xs text-caption text-danger">
                  {errors.date}
                </p>
              ) : null}
            </div>

            <div>
              <span className="text-caption text-text-muted">Receipt Attached</span>
              <button
                type="button"
                role="switch"
                aria-checked={receiptAttached}
                aria-label="Receipt attached"
                onClick={() => setReceiptAttached((current) => !current)}
                className="focus-ring mt-xs flex w-full items-center justify-between gap-sm rounded-sm border border-border bg-background px-sm py-sm text-left text-label text-text hover:border-secondary/40"
              >
                <span>{receiptAttached ? 'Attached' : 'Missing'}</span>
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-11 items-center rounded-full p-xs ${
                    receiptAttached ? 'justify-end bg-accent' : 'justify-start bg-border'
                  }`}
                >
                  <span className="size-4 rounded-full bg-surface shadow-card" />
                </span>
              </button>
            </div>
          </div>

          {errors.form ? <p className="text-caption text-danger">{errors.form}</p> : null}

          <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <Plus className="size-4" aria-hidden="true" />
              Log Expense
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  )
}
