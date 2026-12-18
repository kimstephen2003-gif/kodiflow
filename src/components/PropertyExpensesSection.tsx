import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Download,
  FileSpreadsheet,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Button } from './Button'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { NetProfitStatement } from './NetProfitStatement'
import { PropertyExpenseModal } from './PropertyExpenseModal'
import {
  MRI_RATE,
  aggregateForRange,
  monthRange,
} from './KraTaxReportModal'
import { currentBillingPeriod, useKodi } from '../context/KodiContext'
import { formatDate, formatKes } from '../lib/format'
import {
  PROPERTY_EXPENSE_CATEGORIES,
  buildNetProfitCsv,
  downloadCsvFile,
  downloadElementAsPdf,
  type NetProfitExpenseRow,
  type NetProfitPack,
  type NetProfitUnitRow,
} from '../lib/propertyExpenses'
import { reconcileUtility } from '../lib/utilityReconciliation'
import type { PropertyExpense, PropertyExpenseCategory } from '../types/kodi'

function periodLabel(period: string): string {
  const [year, month] = period.split('-').map(Number)

  if (!year || !month) {
    return period
  }

  return new Date(year, month - 1, 1).toLocaleDateString('en-KE', {
    month: 'long',
    year: 'numeric',
  })
}

function percent(value: number, total: number): number {
  return total <= 0 ? 0 : Math.round((value / total) * 100)
}

function signedKes(value: number): string {
  return value < 0 ? `-${formatKes(Math.abs(value))}` : formatKes(value)
}

interface KpiCardProps {
  icon: LucideIcon
  label: string
  value: string
  caption: string
  tone?: 'royal' | 'success' | 'danger' | 'warning'
  children?: ReactNode
}

function KpiCard({
  icon: Icon,
  label,
  value,
  caption,
  tone = 'royal',
  children,
}: KpiCardProps) {
  const toneClass = {
    royal: 'text-royal',
    success: 'text-success',
    danger: 'text-danger',
    warning: 'text-warning',
  }[tone]

  return (
    <article className="flex h-full flex-col rounded-md border border-border bg-surface p-md shadow-card">
      <div className="flex items-start justify-between gap-sm">
        <p className="text-caption uppercase tracking-wide text-text-muted">{label}</p>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-royal/10 text-royal">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className={`text-kpi mt-sm ${toneClass}`}>{value}</p>
      <p className="mt-xs text-caption font-normal text-text-muted">{caption}</p>
      {children ? <div className="mt-sm border-t border-border pt-sm">{children}</div> : null}
    </article>
  )
}

export function PropertyExpensesSection() {
  const {
    activeWorkspace,
    activeProperty,
    activeWorkspaceBillings,
    payments,
    expenses,
    propertyExpenses,
    deletePropertyExpense,
    getMasterUtilityBill,
  } = useKodi()
  const [period, setPeriod] = useState(currentBillingPeriod)
  const [propertyScope, setPropertyScope] = useState(
    () => activeProperty.id || 'all',
  )
  const [categoryFilter, setCategoryFilter] = useState<'all' | PropertyExpenseCategory>(
    'all',
  )
  const [search, setSearch] = useState('')
  const [includeShortfall, setIncludeShortfall] = useState(false)
  const [editor, setEditor] = useState<{ open: boolean; expense: PropertyExpense | null }>(
    { open: false, expense: null },
  )
  const [listError, setListError] = useState('')
  const [exportError, setExportError] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [generatedAt] = useState(() => new Date().toLocaleString('en-KE'))
  const statementRef = useRef<HTMLDivElement>(null)

  const scopedProperties = useMemo(
    () =>
      propertyScope === 'all'
        ? activeWorkspace.properties
        : activeWorkspace.properties.filter((property) => property.id === propertyScope),
    [activeWorkspace.properties, propertyScope],
  )
  const scopedBillings = useMemo(
    () =>
      propertyScope === 'all'
        ? activeWorkspaceBillings
        : activeWorkspaceBillings.filter(
            (billing) => billing.property.id === propertyScope,
          ),
    [activeWorkspaceBillings, propertyScope],
  )
  const propertyLabel =
    propertyScope === 'all'
      ? 'All Properties'
      : (scopedProperties[0]?.name ?? activeProperty.name)

  const unitsById = useMemo(() => {
    const map = new Map<string, { unitNumber: string; propertyId: string; tenantName: string | null }>()

    for (const property of activeWorkspace.properties) {
      for (const unit of property.units) {
        map.set(unit.id, {
          unitNumber: unit.unitNumber,
          propertyId: property.id,
          tenantName: unit.tenantName,
        })
      }
    }

    return map
  }, [activeWorkspace.properties])

  const propertyNameById = useMemo(() => {
    const map = new Map<string, string>()

    for (const property of activeWorkspace.properties) {
      map.set(property.id, property.name)
    }

    return map
  }, [activeWorkspace.properties])

  const aggregate = useMemo(() => {
    const range = monthRange(period)
    return aggregateForRange(scopedBillings, payments, expenses, range.start, range.end)
  }, [expenses, payments, period, scopedBillings])

  const periodExpenses = useMemo(
    () =>
      propertyExpenses
        .filter((expense) => expense.billingPeriod === period)
        .filter(
          (expense) =>
            propertyScope === 'all' || expense.propertyId === propertyScope,
        )
        .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate)),
    [period, propertyExpenses, propertyScope],
  )

  const visibleExpenses = useMemo(() => {
    const query = search.trim().toLowerCase()

    return periodExpenses.filter((expense) => {
      if (categoryFilter !== 'all' && expense.category !== categoryFilter) {
        return false
      }

      if (!query) {
        return true
      }

      return [expense.vendorName, expense.description, expense.referenceCode].some(
        (value) => value.toLowerCase().includes(query),
      )
    })
  }, [categoryFilter, periodExpenses, search])

  const totalLoggedExpenses = periodExpenses.reduce(
    (sum, expense) => sum + expense.amount,
    0,
  )

  const categoryTotals = useMemo(() => {
    const totals = new Map<PropertyExpenseCategory, number>()

    for (const expense of periodExpenses) {
      totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.amount)
    }

    return [...totals.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [periodExpenses])

  const { utilityShortfall, utilityShortfallAvailable } = useMemo(() => {
    let total = 0
    let available = false

    for (const property of scopedProperties) {
      if (property.currentBillingPeriod !== period) {
        continue
      }

      const master = getMasterUtilityBill(property.name, period)

      if (!master) {
        continue
      }

      available = true
      const billing = activeWorkspaceBillings.find(
        (entry) => entry.property.id === property.id,
      )
      const summary = reconcileUtility({
        billings: billing?.units ?? [],
        master: {
          waterUnits: master.masterWaterUnits,
          waterCost: master.masterWaterCost,
          kplcUnits: master.masterKplcUnits,
          kplcCost: master.masterKplcCost,
          garbageCost: master.masterGarbageCost,
        },
      })

      total += Math.max(0, summary.totalRecoveryGap)
    }

    return { utilityShortfall: Math.round(total), utilityShortfallAvailable: available }
  }, [
    activeWorkspaceBillings,
    getMasterUtilityBill,
    period,
    scopedProperties,
  ])

  const hasLoggedMasterUtilities = periodExpenses.some(
    (expense) => expense.category === 'Master Utilities',
  )
  const grossRent = Math.round(aggregate.grossRent)
  const totalCollected = Math.round(aggregate.collectedRevenue)
  const utilityOther = Math.max(0, totalCollected - grossRent)
  const effectiveShortfall = includeShortfall ? utilityShortfall : 0
  const trueNetProfit = Math.round(totalCollected - totalLoggedExpenses - effectiveShortfall)
  const netMargin =
    totalCollected > 0 ? Math.round((trueNetProfit / totalCollected) * 1000) / 10 : 0
  const estMri = Math.round(aggregate.mri)
  const netAfterMri = trueNetProfit - estMri

  const unitRows = useMemo<NetProfitUnitRow[]>(() => {
    const range = monthRange(period)
    const start = range.start.getTime()
    const end = range.end.getTime()
    const paidByUnit = new Map<string, number>()
    const latestByUnit = new Map<string, { at: number; reference: string }>()
    const seenPayments = new Set<string>()
    const seenReferences = new Set<string>()

    for (const payment of payments) {
      const unit = unitsById.get(payment.unitId)

      if (!unit || (propertyScope !== 'all' && unit.propertyId !== propertyScope)) {
        continue
      }

      const at = new Date(payment.date).getTime()

      if (!Number.isFinite(at) || at < start || at >= end) {
        continue
      }

      const reference = payment.reference.trim().toLowerCase()

      if (seenPayments.has(payment.id) || (reference && seenReferences.has(reference))) {
        continue
      }

      seenPayments.add(payment.id)

      if (reference) {
        seenReferences.add(reference)
      }

      paidByUnit.set(payment.unitId, (paidByUnit.get(payment.unitId) ?? 0) + payment.amount)
      const latest = latestByUnit.get(payment.unitId)

      if (!latest || at >= latest.at) {
        latestByUnit.set(payment.unitId, { at, reference: payment.reference })
      }
    }

    const rows: NetProfitUnitRow[] = []

    for (const property of scopedProperties) {
      for (const unit of property.units) {
        const paid = Math.round(paidByUnit.get(unit.id) ?? 0)

        if (unit.status !== 'occupied' && paid === 0) {
          continue
        }

        const rentBilled = unit.status === 'occupied' ? Math.round(unit.rentAmount) : 0

        rows.push({
          unit: `${property.name} / ${unit.unitNumber}`,
          tenantName: unit.tenantName ?? 'Vacant',
          rentBilled,
          paid,
          balance: Math.max(0, rentBilled - paid),
          latestReference: latestByUnit.get(unit.id)?.reference ?? '',
        })
      }
    }

    return rows
  }, [payments, period, propertyScope, scopedProperties, unitsById])

  const expenseRows = useMemo<NetProfitExpenseRow[]>(
    () =>
      periodExpenses.map((expense) => {
        const unit = expense.unitId ? unitsById.get(expense.unitId) : undefined

        return {
          date: expense.expenseDate,
          category: expense.category,
          unit: unit ? `Unit ${unit.unitNumber}` : '',
          vendor: expense.vendorName,
          description: expense.description,
          paymentMethod: expense.paymentMethod,
          referenceCode: expense.referenceCode,
          amount: expense.amount,
        }
      }),
    [periodExpenses, unitsById],
  )

  const pack = useMemo<NetProfitPack>(
    () => ({
      ownerName: activeWorkspace.ownerName,
      portfolioName: activeWorkspace.portfolioName,
      propertyLabel,
      propertySlug:
        propertyLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'workspace',
      period,
      periodLabel: periodLabel(period),
      generatedAt,
      grossRentCollected: grossRent,
      utilityOtherCollected: utilityOther,
      totalCollected,
      totalLoggedExpenses: Math.round(totalLoggedExpenses),
      utilityShortfall,
      includeUtilityShortfall: includeShortfall,
      trueNetProfit,
      netMarginPercent: netMargin,
      estMri,
      netAfterMri,
      unitRows,
      expenseRows,
    }),
    [
      activeWorkspace.ownerName,
      activeWorkspace.portfolioName,
      estMri,
      expenseRows,
      generatedAt,
      grossRent,
      includeShortfall,
      netAfterMri,
      netMargin,
      period,
      propertyLabel,
      totalCollected,
      totalLoggedExpenses,
      trueNetProfit,
      unitRows,
      utilityOther,
      utilityShortfall,
    ],
  )

  function handleExportCsv() {
    try {
      downloadCsvFile(
        buildNetProfitCsv(pack),
        `kodiflow-net-profit-${pack.propertySlug}-${period}.csv`,
      )
      setExportError('')
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Could not build the CSV export.',
      )
    }
  }

  async function handleExportPdf() {
    if (!statementRef.current) {
      return
    }

    setPdfBusy(true)
    setExportError('')

    try {
      await downloadElementAsPdf(
        statementRef.current,
        `kodiflow-net-profit-${pack.propertySlug}-${period}.pdf`,
      )
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Could not generate the PDF statement.',
      )
    } finally {
      setPdfBusy(false)
    }
  }

  async function handleDelete(expenseId: string) {
    setListError('')

    try {
      await deletePropertyExpense(expenseId)
    } catch (error) {
      setListError(
        error instanceof Error ? error.message : 'Could not delete this expense.',
      )
    }
  }

  return (
    <article className="pulse-box rounded-lg border border-border bg-surface shadow-card">
      <div className="flex flex-col gap-sm border-b border-border p-lg md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-caption uppercase tracking-wide text-royal">Reports</p>
          <h2 className="text-section text-primary">Expenses &amp; Net Profit</h2>
          <p className="mt-xs text-label text-text-muted">
            Operating expenses, true net profit and the KRA MRI planning pack for{' '}
            {propertyLabel}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <Button variant="secondary" onClick={handleExportCsv}>
            <FileSpreadsheet className="size-4" aria-hidden="true" />
            Export CSV
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void handleExportPdf()
            }}
            disabled={pdfBusy}
          >
            <Download className="size-4" aria-hidden="true" />
            {pdfBusy ? 'Preparing PDF…' : 'Export PDF'}
          </Button>
        </div>
      </div>

      <div className="space-y-lg p-lg">
        <div className="flex flex-col gap-sm lg:flex-row lg:flex-wrap lg:items-end">
          <label className="text-caption text-text-muted">
            Period
            <input
              type="month"
              value={period}
              onChange={(event) =>
                setPeriod(event.target.value || currentBillingPeriod())
              }
              className="focus-ring mt-xs block w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-royal/40 lg:w-44"
            />
          </label>

          <label className="text-caption text-text-muted">
            Property
            <select
              value={propertyScope}
              onChange={(event) => setPropertyScope(event.target.value)}
              className="focus-ring mt-xs block w-full rounded-sm border border-border bg-background px-sm py-sm text-label text-text hover:border-royal/40 lg:w-56"
            >
              <option value="all">All Properties</option>
              {activeWorkspace.properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </select>
          </label>

          <label className="relative text-caption text-text-muted lg:min-w-64 lg:flex-1">
            Search
            <span className="pointer-events-none absolute left-sm top-[calc(100%-2.05rem)] text-text-muted">
              <Search className="size-4" aria-hidden="true" />
            </span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Vendor, description or reference code"
              className="focus-ring mt-xs block w-full rounded-sm border border-border bg-background py-sm pl-2xl pr-sm text-label text-text placeholder:text-text-muted hover:border-royal/40"
            />
          </label>

          <Button
            className="w-full lg:w-auto"
            onClick={() => setEditor({ open: true, expense: null })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Expense
          </Button>
        </div>

        <div
          className="no-scrollbar flex gap-xs overflow-x-auto pb-xs"
          role="group"
          aria-label="Filter expenses by category"
        >
          {(['all', ...PROPERTY_EXPENSE_CATEGORIES] as const).map((category) => {
            const isActive = categoryFilter === category

            return (
              <button
                key={category}
                type="button"
                aria-pressed={isActive}
                onClick={() => setCategoryFilter(category)}
                className={`focus-ring shrink-0 rounded-full border px-sm py-xs text-caption ${
                  isActive
                    ? 'border-royal bg-royal text-royal-contrast'
                    : 'border-border bg-background text-text-muted hover:border-royal/40 hover:text-text'
                }`}
              >
                {category === 'all' ? 'All categories' : category}
              </button>
            )
          })}
        </div>

        <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            icon={Wallet}
            label="Gross Rent & Collections"
            value={formatKes(totalCollected)}
            caption="Cash collected in the selected period."
          >
            <dl className="space-y-xs text-caption">
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Rent collected</dt>
                <dd className="text-amount text-text">{formatKes(grossRent)}</dd>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Water / garbage / other</dt>
                <dd className="text-amount text-text">{formatKes(utilityOther)}</dd>
              </div>
            </dl>
          </KpiCard>

          <KpiCard
            icon={Receipt}
            label="Operating Expenses"
            value={formatKes(totalLoggedExpenses)}
            caption={`${periodExpenses.length} logged ${
              periodExpenses.length === 1 ? 'expense' : 'expenses'
            } in ${periodLabel(period)}.`}
            tone="warning"
          >
            {categoryTotals.length === 0 ? (
              <p className="text-caption font-normal text-text-muted">
                No expenses logged yet. Add one to start the net profit view.
              </p>
            ) : (
              <ul className="space-y-xs">
                {categoryTotals.map((entry) => (
                  <li key={entry.category}>
                    <div className="flex items-center justify-between gap-sm text-caption">
                      <span className="truncate text-text-muted">{entry.category}</span>
                      <span className="text-amount shrink-0 text-text">
                        {formatKes(entry.amount)}
                      </span>
                    </div>
                    <div
                      className="mt-xs h-1.5 overflow-hidden rounded-full bg-surface-subtle"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-royal"
                        style={{
                          width: `${percent(entry.amount, totalLoggedExpenses)}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </KpiCard>

          <KpiCard
            icon={trueNetProfit >= 0 ? TrendingUp : TrendingDown}
            label="True Net Profit"
            value={signedKes(trueNetProfit)}
            caption={`Net margin ${netMargin.toFixed(1)}% of collections.`}
            tone={trueNetProfit >= 0 ? 'success' : 'danger'}
          >
            <label className="flex items-start gap-sm text-caption text-text-muted">
              <input
                type="checkbox"
                checked={includeShortfall}
                onChange={(event) => setIncludeShortfall(event.target.checked)}
                className="mt-0.5 size-3.5 shrink-0 accent-royal"
              />
              <span>
                Include Utility Reconciliation shortfall{' '}
                <span className="text-amount text-text">
                  ({formatKes(utilityShortfall)})
                </span>
              </span>
            </label>
            {!utilityShortfallAvailable ? (
              <p className="mt-xs text-caption font-normal text-text-muted">
                Tenant sub-meter totals are only recorded for the current billing
                cycle, so no shortfall is available for this period.
              </p>
            ) : null}
            {hasLoggedMasterUtilities ? (
              <p className="mt-xs text-caption font-normal text-warning">
                A Master Utilities expense is already logged. Keep this off unless the
                shortfall is genuinely separate.
              </p>
            ) : null}
          </KpiCard>

          <KpiCard
            icon={Landmark}
            label="Est. KRA MRI (Gross Basis)"
            value={formatKes(estMri)}
            caption={`Planning figure at the existing ${(MRI_RATE * 100).toFixed(
              1,
            )}% MRI rate on gross rent. Confirm the current KRA rate before filing.`}
            tone="royal"
          >
            <dl className="space-y-xs text-caption">
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Net after est. MRI</dt>
                <dd
                  className={`text-amount ${
                    netAfterMri >= 0 ? 'text-success' : 'text-danger'
                  }`}
                >
                  {signedKes(netAfterMri)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <dt className="text-text-muted">Gross rent basis</dt>
                <dd className="text-amount text-text">{formatKes(grossRent)}</dd>
              </div>
            </dl>
          </KpiCard>
        </div>

        <div className="flex flex-wrap items-center gap-sm rounded-md border border-border bg-background px-md py-sm text-caption text-text-muted">
          <ShieldCheck className="size-4 shrink-0 text-royal" aria-hidden="true" />
          <span>
            MRI stays separate from net profit. The estimate is {formatKes(estMri)} on
            gross residential rent, not on the {signedKes(trueNetProfit)} net figure.
          </span>
        </div>

        {exportError ? <p className="text-caption text-danger">{exportError}</p> : null}
        {listError ? <p className="text-caption text-danger">{listError}</p> : null}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <h3 className="text-label text-text">Expense ledger</h3>
            <span className="text-caption text-text-muted">
              {visibleExpenses.length} of {periodExpenses.length} shown
            </span>
          </div>

          <div className="mt-sm hidden overflow-x-auto rounded-md border border-border lg:block">
            <table className="w-full min-w-[54rem] border-collapse text-left">
              <thead>
                <tr className="bg-surface-subtle">
                  {[
                    'Date',
                    'Category',
                    'Property / Unit',
                    'Vendor',
                    'Description',
                    'Amount',
                    'Actions',
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-sm py-xs text-caption uppercase tracking-wide text-text-muted"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleExpenses.length === 0 ? (
                  <tr className="border-t border-border">
                    <td
                      colSpan={7}
                      className="px-sm py-md text-center text-label text-text-muted"
                    >
                      No expenses match this period and filters.
                    </td>
                  </tr>
                ) : (
                  visibleExpenses.map((expense) => {
                    const unit = expense.unitId ? unitsById.get(expense.unitId) : undefined

                    return (
                      <tr key={expense.id} className="border-t border-border">
                        <td className="px-sm py-xs text-caption text-text-muted">
                          {formatDate(expense.expenseDate)}
                        </td>
                        <td className="px-sm py-xs text-label text-text">
                          {expense.category}
                        </td>
                        <td className="px-sm py-xs text-caption text-text-muted">
                          {expense.propertyId
                            ? (propertyNameById.get(expense.propertyId) ?? 'Property')
                            : 'Portfolio-wide'}
                          {unit ? ` · Unit ${unit.unitNumber}` : ''}
                        </td>
                        <td className="px-sm py-xs text-caption text-text-muted">
                          {expense.vendorName || '—'}
                        </td>
                        <td className="px-sm py-xs text-label text-text">
                          <span className="block max-w-72 truncate">
                            {expense.description}
                          </span>
                          {expense.referenceCode ? (
                            <span className="block font-mono text-caption text-text-muted">
                              {expense.referenceCode}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-sm py-xs text-amount text-text">
                          {formatKes(expense.amount)}
                        </td>
                        <td className="px-sm py-xs">
                          <div className="flex items-center gap-xs">
                            <button
                              type="button"
                              onClick={() => setEditor({ open: true, expense })}
                              className="focus-ring inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-royal/50 hover:text-royal"
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                              Edit
                            </button>
                            <ConfirmDeleteButton
                              label="Delete"
                              confirmLabel="Confirm?"
                              ariaLabel={`Delete expense ${expense.description}`}
                              onConfirm={() => {
                                void handleDelete(expense.id)
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-sm space-y-sm lg:hidden">
            {visibleExpenses.length === 0 ? (
              <p className="rounded-md border border-dashed border-border bg-background p-md text-center text-label text-text-muted">
                No expenses match this period and filters.
              </p>
            ) : (
              visibleExpenses.map((expense) => {
                const unit = expense.unitId ? unitsById.get(expense.unitId) : undefined

                return (
                  <article
                    key={expense.id}
                    className="rounded-md border border-border bg-background p-md"
                  >
                    <div className="flex items-start justify-between gap-sm">
                      <div className="min-w-0">
                        <p className="text-caption uppercase tracking-wide text-royal">
                          {expense.category}
                        </p>
                        <p className="mt-xs text-label text-text">{expense.description}</p>
                        <p className="mt-xs text-caption font-normal text-text-muted">
                          {formatDate(expense.expenseDate)}
                          {expense.vendorName ? ` · ${expense.vendorName}` : ''}
                          {unit ? ` · Unit ${unit.unitNumber}` : ''}
                        </p>
                      </div>
                      <p className="text-amount shrink-0 text-text">
                        {formatKes(expense.amount)}
                      </p>
                    </div>
                    {expense.referenceCode ? (
                      <p className="mt-xs font-mono text-caption text-text-muted">
                        Ref {expense.referenceCode}
                      </p>
                    ) : null}
                    <div className="mt-sm flex items-center gap-xs border-t border-border pt-sm">
                      <button
                        type="button"
                        onClick={() => setEditor({ open: true, expense })}
                        className="focus-ring inline-flex min-h-9 items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-royal/50 hover:text-royal"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <ConfirmDeleteButton
                        label="Delete"
                        confirmLabel="Confirm?"
                        ariaLabel={`Delete expense ${expense.description}`}
                        onConfirm={() => {
                          void handleDelete(expense.id)
                        }}
                      />
                    </div>
                  </article>
                )
              })
            )}
          </div>
        </div>
      </div>

      {editor.open ? (
        <PropertyExpenseModal
          expense={editor.expense}
          defaultPropertyId={
            propertyScope === 'all' ? (activeProperty.id || null) : propertyScope
          }
          defaultPeriod={period}
          onClose={() => setEditor({ open: false, expense: null })}
        />
      ) : null}

      <NetProfitStatement pack={pack} statementRef={statementRef} />
    </article>
  )
}
