import { INITIAL_WORKSPACES } from '../data/mockData'
import type {
  PropertyExpense,
  PropertyExpenseCategory,
  PropertyExpensePaymentMethod,
} from '../types/kodi'

export interface PropertyExpenseRow {
  id: string
  user_id: string
  property_id: string | null
  unit_id: string | null
  billing_period: string
  expense_date: string | null
  category: string | null
  vendor_name: string | null
  description: string | null
  amount: number | string | null
  payment_method: string | null
  reference_code: string | null
  notes: string | null
  created_at: string | null
  updated_at: string | null
}

export const PROPERTY_EXPENSE_CATEGORIES: PropertyExpenseCategory[] = [
  'Repairs & Maintenance',
  'Caretaker & Wages',
  'Security',
  'Cleaning & Garbage',
  'Master Utilities',
  'Supplies & Materials',
  'Agency / Legal / Admin',
  'Other',
]

export const PROPERTY_EXPENSE_PAYMENT_METHODS: PropertyExpensePaymentMethod[] = [
  'M-Pesa',
  'Cash',
  'Bank Transfer',
  'Cheque',
  'Other',
]

const PROPERTY_EXPENSES_STORAGE_KEY = 'kodiflow.property-expenses.v1'

function toAmount(value: number | string | null): number {
  const amount = typeof value === 'number' ? value : Number(value ?? 0)
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0
}

export function normalizePropertyExpenseCategory(
  value: string | null | undefined,
): PropertyExpenseCategory {
  return PROPERTY_EXPENSE_CATEGORIES.includes(value as PropertyExpenseCategory)
    ? (value as PropertyExpenseCategory)
    : 'Other'
}

export function normalizePropertyExpensePaymentMethod(
  value: string | null | undefined,
): PropertyExpensePaymentMethod {
  return PROPERTY_EXPENSE_PAYMENT_METHODS.includes(value as PropertyExpensePaymentMethod)
    ? (value as PropertyExpensePaymentMethod)
    : 'M-Pesa'
}

export function propertyExpenseFromRow(row: PropertyExpenseRow): PropertyExpense {
  return {
    id: row.id,
    userId: row.user_id,
    propertyId: row.property_id,
    unitId: row.unit_id,
    billingPeriod: row.billing_period,
    expenseDate: row.expense_date ?? new Date().toISOString().slice(0, 10),
    category: normalizePropertyExpenseCategory(row.category),
    vendorName: row.vendor_name ?? '',
    description: row.description ?? '',
    amount: toAmount(row.amount),
    paymentMethod: normalizePropertyExpensePaymentMethod(row.payment_method),
    referenceCode: row.reference_code ?? '',
    notes: row.notes ?? '',
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.created_at ?? new Date().toISOString(),
  }
}

export function periodOfDate(value: string | null | undefined): string {
  if (!value) {
    return ''
  }

  const match = /^(\d{4})-(\d{2})/.exec(value.trim())
  return match ? `${match[1]}-${match[2]}` : ''
}

export function isValidBillingPeriod(value: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    return false
  }

  const month = Number(value.slice(5, 7))
  return month >= 1 && month <= 12
}

function localDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function demoSeedExpenses(): PropertyExpense[] {
  const now = new Date()
  const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const day = (offset: number): string =>
    localDateKey(new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - offset)))
  const stamp = now.toISOString()
  const acacia = INITIAL_WORKSPACES[0]?.properties[0]
  const greendale = INITIAL_WORKSPACES[0]?.properties[1]
  const acaciaUnit = acacia?.units[1]

  return [
    {
      id: 'demo-property-expense-plumbing',
      userId: null,
      propertyId: acacia?.id ?? null,
      unitId: acaciaUnit?.id ?? null,
      billingPeriod: period,
      expenseDate: day(2),
      category: 'Repairs & Maintenance',
      vendorName: 'Njoroge Plumbing',
      description: `Kitchen sink repair - Unit ${acaciaUnit?.unitNumber ?? 'A2'}`,
      amount: 3500,
      paymentMethod: 'M-Pesa',
      referenceCode: 'QJX7H2K9LP',
      notes: 'Replaced the trap and resealed the drain.',
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo-property-expense-security',
      userId: null,
      propertyId: acacia?.id ?? null,
      unitId: null,
      billingPeriod: period,
      expenseDate: day(5),
      category: 'Security',
      vendorName: 'Ulinzi Security',
      description: 'Night guard wages for the month',
      amount: 18000,
      paymentMethod: 'Bank Transfer',
      referenceCode: 'BANK-004521',
      notes: '',
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo-property-expense-garbage',
      userId: null,
      propertyId: greendale?.id ?? null,
      unitId: null,
      billingPeriod: period,
      expenseDate: day(7),
      category: 'Cleaning & Garbage',
      vendorName: 'Taka Taka Solutions',
      description: 'Garbage collection and common-area cleaning',
      amount: 6000,
      paymentMethod: 'Cash',
      referenceCode: 'TT-2291',
      notes: '',
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo-property-expense-master-utilities',
      userId: null,
      propertyId: acacia?.id ?? null,
      unitId: null,
      billingPeriod: period,
      expenseDate: day(9),
      category: 'Master Utilities',
      vendorName: 'Kenya Power',
      description: 'Common-area KPLC bill',
      amount: 7500,
      paymentMethod: 'M-Pesa',
      referenceCode: 'SJK3M8N2PQ',
      notes: 'Logged here instead of Utility Reconciliation for this month.',
      createdAt: stamp,
      updatedAt: stamp,
    },
  ]
}

function hasStoredPropertyExpenses(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  try {
    return window.localStorage.getItem(PROPERTY_EXPENSES_STORAGE_KEY) !== null
  } catch {
    return false
  }
}

export function readStoredPropertyExpenses(): PropertyExpense[] {
  if (typeof window === 'undefined') {
    return []
  }

  try {
    const raw = window.localStorage.getItem(PROPERTY_EXPENSES_STORAGE_KEY)

    if (!raw) {
      return []
    }

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.flatMap((entry): PropertyExpense[] => {
      if (!entry || typeof entry !== 'object') {
        return []
      }

      const record = entry as Partial<PropertyExpense>

      if (typeof record.id !== 'string' || typeof record.description !== 'string') {
        return []
      }

      return [
        {
          id: record.id,
          userId: typeof record.userId === 'string' ? record.userId : null,
          propertyId:
            typeof record.propertyId === 'string' ? record.propertyId : null,
          unitId: typeof record.unitId === 'string' ? record.unitId : null,
          billingPeriod: isValidBillingPeriod(record.billingPeriod ?? '')
            ? (record.billingPeriod as string)
            : periodOfDate(record.expenseDate),
          expenseDate:
            typeof record.expenseDate === 'string'
              ? record.expenseDate
              : new Date().toISOString().slice(0, 10),
          category: normalizePropertyExpenseCategory(record.category),
          vendorName: typeof record.vendorName === 'string' ? record.vendorName : '',
          description: record.description,
          amount: toAmount(record.amount ?? 0),
          paymentMethod: normalizePropertyExpensePaymentMethod(record.paymentMethod),
          referenceCode:
            typeof record.referenceCode === 'string' ? record.referenceCode : '',
          notes: typeof record.notes === 'string' ? record.notes : '',
          createdAt:
            typeof record.createdAt === 'string'
              ? record.createdAt
              : new Date().toISOString(),
          updatedAt:
            typeof record.updatedAt === 'string'
              ? record.updatedAt
              : new Date().toISOString(),
        },
      ]
    })
  } catch {
    return []
  }
}

export function persistPropertyExpenses(expenses: PropertyExpense[]): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(
      PROPERTY_EXPENSES_STORAGE_KEY,
      JSON.stringify(expenses),
    )
  } catch {
    // Expenses stay in memory when storage is full or unavailable.
  }
}

// Seeds the Demo Mode ledger only when nothing was ever saved. An explicit
// empty array (the owner deleted every row) is kept empty.
export function ensureDemoPropertyExpenses(
  current: PropertyExpense[],
): PropertyExpense[] {
  if (current.length > 0) {
    return current
  }

  const stored = readStoredPropertyExpenses()

  if (stored.length > 0) {
    return stored
  }

  if (hasStoredPropertyExpenses()) {
    return current
  }

  const seeded = demoSeedExpenses()
  persistPropertyExpenses(seeded)
  return seeded
}

/* ------------------------------------------------------------------ */
/* Accounting pack                                                     */
/* ------------------------------------------------------------------ */

export interface NetProfitUnitRow {
  unit: string
  tenantName: string
  rentBilled: number
  paid: number
  balance: number
  latestReference: string
}

export interface NetProfitExpenseRow {
  date: string
  category: string
  unit: string
  vendor: string
  description: string
  paymentMethod: string
  referenceCode: string
  amount: number
}

export interface NetProfitPack {
  ownerName: string
  portfolioName: string
  propertyLabel: string
  propertySlug: string
  period: string
  periodLabel: string
  generatedAt: string
  grossRentCollected: number
  utilityOtherCollected: number
  totalCollected: number
  totalLoggedExpenses: number
  utilityShortfall: number
  includeUtilityShortfall: boolean
  trueNetProfit: number
  netMarginPercent: number
  estMri: number
  netAfterMri: number
  unitRows: NetProfitUnitRow[]
  expenseRows: NetProfitExpenseRow[]
}

export function slugifyFilePart(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'workspace'
  )
}

function csvText(value: string): string {
  const neutralized = /^[=+\-@]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(neutralized)
    ? `"${neutralized.replace(/"/g, '""')}"`
    : neutralized
}

function csvCell(value: string | number): string {
  return typeof value === 'number' ? String(value) : csvText(value)
}

export function buildNetProfitCsv(pack: NetProfitPack): string {
  const rows: (string | number)[][] = [
    ['KodiFlow Net Profit & KRA MRI Pack'],
    ['Owner', pack.ownerName],
    ['Portfolio', pack.portfolioName],
    ['Generated', pack.generatedAt],
    [],
    ['Period Summary'],
    ['Property', pack.propertyLabel],
    ['Period', pack.period],
    ['Gross Rent Collected', pack.grossRentCollected],
    ['Utility / Other Collections', pack.utilityOtherCollected],
    ['Total Collected', pack.totalCollected],
    ['Total Logged Expenses', pack.totalLoggedExpenses],
    [
      'Optional Utility Reconciliation Shortfall',
      pack.includeUtilityShortfall
        ? pack.utilityShortfall
        : `${pack.utilityShortfall} (excluded)`,
    ],
    ['True Net Profit', pack.trueNetProfit],
    ['Net Margin %', `${pack.netMarginPercent.toFixed(1)}%`],
    ['Est. KRA MRI (Gross Rent Basis)', pack.estMri],
    ['Net After Est. MRI', pack.netAfterMri],
    [],
    ['Unit Collections Schedule'],
    ['Unit', 'Tenant Name', 'Rent Billed', 'Paid', 'Balance', 'Latest Reference'],
    ...pack.unitRows.map((row) => [
      row.unit,
      row.tenantName,
      row.rentBilled,
      row.paid,
      row.balance,
      row.latestReference,
    ]),
    [],
    ['Itemized Expenses Schedule'],
    [
      'Date',
      'Category',
      'Unit',
      'Vendor',
      'Description',
      'Payment Method',
      'Reference Code',
      'Amount',
    ],
    ...pack.expenseRows.map((row) => [
      row.date,
      row.category,
      row.unit,
      row.vendor,
      row.description,
      row.paymentMethod,
      row.referenceCode,
      row.amount,
    ]),
  ]

  return rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n')
}

export async function downloadElementAsPdf(
  element: HTMLElement,
  fileName: string,
): Promise<void> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ])

  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#FFFFFF',
    useCORS: true,
    logging: false,
  })
  const imageData = canvas.toDataURL('image/png')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 8
  const usableWidth = pageWidth - margin * 2
  const usableHeight = pageHeight - margin * 2
  const imageHeight = (canvas.height * usableWidth) / canvas.width

  let rendered = 0
  let page = 0

  while (rendered < imageHeight) {
    if (page > 0) {
      pdf.addPage()
    }

    pdf.addImage(imageData, 'PNG', margin, margin - rendered, usableWidth, imageHeight)
    rendered += usableHeight
    page += 1
  }

  pdf.save(fileName)
}

export function downloadCsvFile(csv: string, fileName: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
