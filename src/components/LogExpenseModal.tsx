import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Plus, X } from 'lucide-react'
import { Button } from './Button'
import { useKodi } from '../context/KodiContext'
import type { ExpenseCategory } from '../types/kodi'

interface LogExpenseModalProps {
  onClose: () => void
}

interface ExpenseErrors {
  category?: string
  description?: string
  amount?: string
  date?: string
  form?: string
}

const categoryOptions: { value: ExpenseCategory; label: string }[] = [
  { value: 'salaries', label: 'Caretaker Salary' },
  { value: 'utilities', label: 'Bulk KPLC Bill' },
  { value: 'garbage', label: 'Garbage Truck' },
  { value: 'repairs', label: 'Unit Repair' },
  { value: 'taxes', label: 'KRA MRI Tax' },
]

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function LogExpenseModal({ onClose }: LogExpenseModalProps) {
  const { activeProperty, addExpense } = useKodi()
  const [category, setCategory] = useState<ExpenseCategory | ''>('')
  const [unitId, setUnitId] = useState('')
  const [description, setDescription] = useState('')
  const [vendor, setVendor] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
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

  const canSubmit = Boolean(category && description.trim() && amount.trim() && date)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: ExpenseErrors = {}
    const parsedAmount = Number(amount)

    if (!category) {
      nextErrors.category = 'Select an expense category.'
    }

    if (!description.trim()) {
      nextErrors.description = 'Description is required.'
    }

    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = 'Enter an amount greater than zero.'
    }

    if (!date) {
      nextErrors.date = 'Expense date is required.'
    }

    if (Object.keys(nextErrors).length > 0 || !category) {
      setErrors(nextErrors)
      return
    }

    try {
      addExpense({
        propertyId: activeProperty.id,
        category,
        unitId: unitId || undefined,
        description,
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
        aria-labelledby="log-expense-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative max-h-screen w-full max-w-copy overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated"
      >
        <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div>
            <p className="text-caption uppercase tracking-wide text-primary">Expense ledger</p>
            <h2 id="log-expense-title" className="mt-xs text-section text-primary">
              Log Expense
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
              <label htmlFor="expense-category" className="text-caption text-text-muted">
                Category
              </label>
              <select
                id="expense-category"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value as ExpenseCategory | '')
                  setErrors((current) => ({ ...current, category: undefined, form: undefined }))
                }}
                aria-invalid={Boolean(errors.category)}
                aria-describedby={errors.category ? 'expense-category-error' : undefined}
                className={`mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text focus-ring ${
                  errors.category
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              >
                <option value="">Select category</option>
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.category ? (
                <p id="expense-category-error" className="mt-xs text-caption text-danger">
                  {errors.category}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="expense-scope" className="text-caption text-text-muted">
                Scope
              </label>
              <select
                id="expense-scope"
                value={unitId}
                onChange={(event) => setUnitId(event.target.value)}
                className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-secondary/40"
              >
                <option value="">Whole Building</option>
                {activeProperty.units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    Unit {unit.unitNumber} · {unit.type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="expense-description" className="text-caption text-text-muted">
              Description
            </label>
            <input
              id="expense-description"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value)
                setErrors((current) => ({ ...current, description: undefined, form: undefined }))
              }}
              placeholder="e.g. B2 plumbing repair"
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? 'expense-description-error' : undefined}
              className={`mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring ${
                errors.description
                  ? 'border-danger hover:border-danger focus-ring-danger'
                  : 'border-border hover:border-secondary/40'
              }`}
            />
            {errors.description ? (
              <p id="expense-description-error" className="mt-xs text-caption text-danger">
                {errors.description}
              </p>
            ) : null}
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="expense-vendor" className="text-caption text-text-muted">
                Vendor Name
              </label>
              <input
                id="expense-vendor"
                value={vendor}
                onChange={(event) => setVendor(event.target.value)}
                placeholder="e.g. Kenya Power"
                className="focus-ring mt-xs w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted hover:border-secondary/40"
              />
            </div>

            <div>
              <label htmlFor="expense-amount" className="text-caption text-text-muted">
                Amount (KES)
              </label>
              <input
                id="expense-amount"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value)
                  setErrors((current) => ({ ...current, amount: undefined, form: undefined }))
                }}
                inputMode="decimal"
                placeholder="e.g. 4200"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'expense-amount-error' : undefined}
                className={`mt-xs w-full rounded-sm border bg-background px-sm py-sm text-amount text-text placeholder:text-text-muted focus-ring ${
                  errors.amount
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              />
              {errors.amount ? (
                <p id="expense-amount-error" className="mt-xs text-caption text-danger">
                  {errors.amount}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="expense-date" className="text-caption text-text-muted">
                Expense Date
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value)
                  setErrors((current) => ({ ...current, date: undefined, form: undefined }))
                }}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={errors.date ? 'expense-date-error' : undefined}
                className={`mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text focus-ring ${
                  errors.date
                    ? 'border-danger hover:border-danger focus-ring-danger'
                    : 'border-border hover:border-secondary/40'
                }`}
              />
              {errors.date ? (
                <p id="expense-date-error" className="mt-xs text-caption text-danger">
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
