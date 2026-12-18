import { useState, type FormEvent } from 'react'
import { Loader2, Plus, Receipt, Save } from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { useKodi } from '../context/KodiContext'
import {
  PROPERTY_EXPENSE_CATEGORIES,
  PROPERTY_EXPENSE_PAYMENT_METHODS,
  isValidBillingPeriod,
  periodOfDate,
} from '../lib/propertyExpenses'
import type {
  PropertyExpense,
  PropertyExpenseCategory,
  PropertyExpensePaymentMethod,
} from '../types/kodi'

interface PropertyExpenseModalProps {
  expense: PropertyExpense | null
  defaultPropertyId: string | null
  defaultPeriod: string
  onClose: () => void
}

interface ExpenseFormErrors {
  category?: string
  description?: string
  amount?: string
  period?: string
  date?: string
  unit?: string
  form?: string
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

function fieldClass(hasError: boolean): string {
  return `focus-ring mt-xs w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-secondary/40'
  }`
}

export function PropertyExpenseModal({
  expense,
  defaultPropertyId,
  defaultPeriod,
  onClose,
}: PropertyExpenseModalProps) {
  const { activeWorkspace, savePropertyExpense } = useKodi()
  const [propertyId, setPropertyId] = useState(
    expense ? (expense.propertyId ?? '') : (defaultPropertyId ?? ''),
  )
  const [unitId, setUnitId] = useState(expense?.unitId ?? '')
  const [category, setCategory] = useState<PropertyExpenseCategory | ''>(
    expense?.category ?? '',
  )
  const [description, setDescription] = useState(expense?.description ?? '')
  const [vendorName, setVendorName] = useState(expense?.vendorName ?? '')
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [expenseDate, setExpenseDate] = useState(expense?.expenseDate ?? today)
  const [billingPeriod, setBillingPeriod] = useState(
    expense?.billingPeriod ?? defaultPeriod,
  )
  const [periodTouched, setPeriodTouched] = useState(Boolean(expense))
  const [paymentMethod, setPaymentMethod] = useState<PropertyExpensePaymentMethod>(
    expense?.paymentMethod ?? 'M-Pesa',
  )
  const [referenceCode, setReferenceCode] = useState(expense?.referenceCode ?? '')
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [errors, setErrors] = useState<ExpenseFormErrors>({})
  const [busy, setBusy] = useState(false)
  const selectedProperty = activeWorkspace.properties.find(
    (property) => property.id === propertyId,
  )

  function handleDateChange(value: string) {
    setExpenseDate(value)
    setErrors((current) => ({ ...current, date: undefined, form: undefined }))

    if (!periodTouched && periodOfDate(value)) {
      setBillingPeriod(periodOfDate(value))
      setErrors((current) => ({ ...current, period: undefined }))
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: ExpenseFormErrors = {}
    const parsedAmount = Number(amount)

    if (!category) {
      nextErrors.category = 'Select an expense category.'
    }

    if (!description.trim()) {
      nextErrors.description = 'Describe what this expense paid for.'
    }

    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = 'Enter an amount greater than zero.'
    }

    if (!expenseDate) {
      nextErrors.date = 'Expense date is required.'
    }

    if (!isValidBillingPeriod(billingPeriod)) {
      nextErrors.period = 'Choose a billing period in YYYY-MM format.'
    }

    if (unitId && !selectedProperty?.units.some((unit) => unit.id === unitId)) {
      nextErrors.unit = 'Choose a unit inside the selected property.'
    }

    if (Object.keys(nextErrors).length > 0 || !category) {
      setErrors(nextErrors)
      return
    }

    setBusy(true)

    try {
      await savePropertyExpense({
        id: expense?.id,
        propertyId: propertyId || null,
        unitId: unitId || null,
        billingPeriod,
        expenseDate,
        category,
        vendorName,
        description,
        amount: parsedAmount,
        paymentMethod,
        referenceCode,
        notes,
      })
      onClose()
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'Could not save this expense.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalShell
      titleId="property-expense-title"
      kicker={expense ? 'Edit expense' : 'New expense'}
      title={expense ? 'Edit Property Expense' : 'Add Property Expense'}
      icon={Receipt}
      onClose={onClose}
      maxWidth="max-w-copy"
    >
      <form onSubmit={handleSubmit} noValidate className="mt-md pb-safe space-y-md">
        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="property-expense-property" className="text-caption text-text-muted">
              Property
            </label>
            <select
              id="property-expense-property"
              value={propertyId}
              onChange={(event) => {
                setPropertyId(event.target.value)
                setUnitId('')
                setErrors((current) => ({ ...current, unit: undefined, form: undefined }))
              }}
              className={fieldClass(false)}
            >
              <option value="">Portfolio-wide</option>
              {activeWorkspace.properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="property-expense-unit" className="text-caption text-text-muted">
              Unit (optional)
            </label>
            <select
              id="property-expense-unit"
              value={unitId}
              onChange={(event) => {
                setUnitId(event.target.value)
                setErrors((current) => ({ ...current, unit: undefined, form: undefined }))
              }}
              disabled={!selectedProperty}
              className={`${fieldClass(Boolean(errors.unit))} disabled:opacity-[var(--opacity-disabled)]`}
            >
              <option value="">Whole property</option>
              {(selectedProperty?.units ?? []).map((unit) => (
                <option key={unit.id} value={unit.id}>
                  Unit {unit.unitNumber} · {unit.type}
                </option>
              ))}
            </select>
            {errors.unit ? (
              <p className="mt-xs text-caption text-danger">{errors.unit}</p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="property-expense-category" className="text-caption text-text-muted">
              Category
            </label>
            <select
              id="property-expense-category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as PropertyExpenseCategory | '')
                setErrors((current) => ({ ...current, category: undefined, form: undefined }))
              }}
              aria-invalid={Boolean(errors.category)}
              className={fieldClass(Boolean(errors.category))}
            >
              <option value="">Select category</option>
              {PROPERTY_EXPENSE_CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            {errors.category ? (
              <p className="mt-xs text-caption text-danger">{errors.category}</p>
            ) : null}
            {category === 'Master Utilities' ? (
              <p className="mt-xs rounded-sm border border-warning/40 bg-warning-soft px-sm py-xs text-caption font-normal text-warning">
                Master bills already logged in Utility Reconciliation should not be
                duplicated here, or the shortfall will be counted twice.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="property-expense-vendor" className="text-caption text-text-muted">
              Vendor / Paid To
            </label>
            <input
              id="property-expense-vendor"
              value={vendorName}
              onChange={(event) => setVendorName(event.target.value)}
              placeholder="e.g. Kenya Power"
              className={fieldClass(false)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="property-expense-description" className="text-caption text-text-muted">
            Description
          </label>
          <input
            id="property-expense-description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value)
              setErrors((current) => ({ ...current, description: undefined, form: undefined }))
            }}
            placeholder="e.g. B2 plumbing repair"
            aria-invalid={Boolean(errors.description)}
            className={fieldClass(Boolean(errors.description))}
          />
          {errors.description ? (
            <p className="mt-xs text-caption text-danger">{errors.description}</p>
          ) : null}
        </div>

        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="property-expense-amount" className="text-caption text-text-muted">
              Amount (KES)
            </label>
            <input
              id="property-expense-amount"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value)
                setErrors((current) => ({ ...current, amount: undefined, form: undefined }))
              }}
              inputMode="decimal"
              placeholder="e.g. 4200"
              aria-invalid={Boolean(errors.amount)}
              className={`${fieldClass(Boolean(errors.amount))} font-mono text-amount tabular-nums`}
            />
            {errors.amount ? (
              <p className="mt-xs text-caption text-danger">{errors.amount}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="property-expense-method" className="text-caption text-text-muted">
              Payment Method
            </label>
            <select
              id="property-expense-method"
              value={paymentMethod}
              onChange={(event) =>
                setPaymentMethod(event.target.value as PropertyExpensePaymentMethod)
              }
              className={fieldClass(false)}
            >
              {PROPERTY_EXPENSE_PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="property-expense-date" className="text-caption text-text-muted">
              Expense Date
            </label>
            <input
              id="property-expense-date"
              type="date"
              value={expenseDate}
              onChange={(event) => handleDateChange(event.target.value)}
              aria-invalid={Boolean(errors.date)}
              className={fieldClass(Boolean(errors.date))}
            />
            {errors.date ? (
              <p className="mt-xs text-caption text-danger">{errors.date}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="property-expense-period" className="text-caption text-text-muted">
              Billing Period
            </label>
            <input
              id="property-expense-period"
              type="month"
              value={billingPeriod}
              onChange={(event) => {
                setPeriodTouched(true)
                setBillingPeriod(event.target.value)
                setErrors((current) => ({ ...current, period: undefined, form: undefined }))
              }}
              aria-invalid={Boolean(errors.period)}
              className={fieldClass(Boolean(errors.period))}
            />
            {errors.period ? (
              <p className="mt-xs text-caption text-danger">{errors.period}</p>
            ) : (
              <p className="mt-xs text-caption text-text-muted">
                Follows the expense date until you change it manually.
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <label htmlFor="property-expense-reference" className="text-caption text-text-muted">
              Reference Code
            </label>
            <input
              id="property-expense-reference"
              value={referenceCode}
              onChange={(event) => setReferenceCode(event.target.value)}
              placeholder="M-Pesa code or invoice number"
              className={fieldClass(false)}
            />
          </div>

          <div>
            <label htmlFor="property-expense-notes" className="text-caption text-text-muted">
              Notes
            </label>
            <input
              id="property-expense-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional details"
              className={fieldClass(false)}
            />
          </div>
        </div>

        {errors.form ? <p className="text-caption text-danger">{errors.form}</p> : null}

        <div className="flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : expense ? (
              <Save className="size-4" aria-hidden="true" />
            ) : (
              <Plus className="size-4" aria-hidden="true" />
            )}
            {expense ? 'Save Changes' : 'Add Expense'}
          </Button>
        </div>
      </form>
    </ModalShell>
  )
}
