export type NavView = 'showcase' | 'workspace'
export type Role = 'landlord' | 'caretaker'
export type Theme = 'light' | 'dark'

export type WorkspacePlan = 'starter' | 'pro'
export type BillingMode = 'metered' | 'fixed' | 'direct_token'
export type UtilityType = 'water' | 'electricity'
export type UnitStatus = 'occupied' | 'vacant' | 'maintenance'
export type InvoiceStatus = 'Paid' | 'Partial' | 'Overdue' | 'Unpaid'
export type ExpenseCategory =
  | 'utilities'
  | 'repairs'
  | 'security'
  | 'management'
  | 'salaries'
  | 'garbage'
  | 'taxes'
  | 'other'
export type PaymentMethod = 'M-Pesa' | 'Bank Transfer' | 'Cash'

export interface InvoiceLineItem {
  id: string
  type: 'rent' | UtilityType | 'garbage' | 'arrears'
  description: string
  amount: number
  quantity: number | null
  rate: number | null
}

export interface Unit {
  id: string
  unitNumber: string
  floor: number
  type: string
  rentAmount: number
  status: UnitStatus
  tenantName: string | null
  tenantPhone: string | null
  moveInDate: string | null
  depositAmount: number
  waterMeterPrevious: number
  waterMeterCurrent: number
  electricityMeterPrevious: number
  electricityMeterCurrent: number
  meterPhotoVerified: boolean
  meterReadingAt: string | null
  arrears: number
}

export interface MonthlyTrend {
  month: string
  expected: number
  collected: number
  expenses: number
}

export interface Property {
  id: string
  name: string
  location: string
  address: string
  waterRatePerCubicMeter: number
  electricityBillingMode: BillingMode
  electricityRatePerKwh: number | null
  fixedElectricityFee: number | null
  garbageFeeMonthly: number
  units: Unit[]
  monthlyTrends: MonthlyTrend[]
  billingCycleStartedAt: string | null
}

export interface Workspace {
  id: string
  name: string
  portfolioName: string
  ownerName: string
  ownerEmail: string
  phone: string
  location: string
  plan: WorkspacePlan
  createdAt: string
  properties: Property[]
}

export interface Payment {
  id: string
  unitId: string
  amount: number
  reference: string
  method: PaymentMethod
  date: string
  recordedBy: string
}

export interface Expense {
  id: string
  propertyId: string
  unitId: string | null
  unitNumber: string | null
  category: ExpenseCategory
  description: string
  amount: number
  date: string
  vendor: string | null
  receiptAttached: boolean
}

export interface UnitBilling {
  unit: Unit
  propertyId: string
  lineItems: InvoiceLineItem[]
  totalBilled: number
  totalPaid: number
  balanceDue: number
  status: InvoiceStatus
  lastPayment: Payment | null
}

export interface PropertyMetrics {
  grossExpected: number
  totalCollected: number
  totalArrears: number
  totalExpenses: number
  netOperatingIncome: number
  bulkKplcPaid: number
  tenantElecBilled: number
  waterRevenue: number
  occupiedUnits: number
  totalUnits: number
  occupancy: number
}

export interface PropertyBilling {
  property: Property
  units: UnitBilling[]
  metrics: PropertyMetrics
}

export interface BillingCycleUnitSummary {
  unitId: string
  unitNumber: string
  tenantName: string | null
  totalBilled: number
  totalPaid: number
  arrearsRollingForward: number
}

export interface BillingCycleSummary {
  propertyId: string
  propertyName: string
  occupiedUnits: number
  totalArrearsRollingForward: number
  units: BillingCycleUnitSummary[]
}

export interface CreateWorkspaceInput {
  name: string
  ownerName: string
  ownerEmail?: string
  phone?: string
  location?: string
  propertyName?: string
  plan?: WorkspacePlan
}

export interface AddPropertyInput {
  name: string
  location?: string
  waterRatePerCubicMeter: number
  electricityRatePerKwh: number | null
  garbageFeeMonthly: number
  electricityBillingMode?: BillingMode
  fixedElectricityFee?: number | null
}

export interface AddUnitInput {
  unitNumber: string
  floor?: number
  type: string
  rentAmount: number
  depositAmount?: number
  status: UnitStatus
  tenantName?: string
  tenantPhone?: string
  waterMeterOpening?: number
  electricityMeterOpening?: number
}

export interface BulkUnitInput {
  blockPrefix: string
  startNumber: number
  endNumber: number
  floor?: number
  type?: string
  rentAmount: number
  garbageFeeMonthly: number
  billingMode: 'metered' | 'flat'
  flatElectricityFee?: number
}

export interface BulkUnitResult {
  created: Unit[]
  skipped: string[]
}

export interface UpdateUnitInput {
  unitNumber?: string
  floor?: number
  type?: string
  rentAmount?: number
  depositAmount?: number
  status?: UnitStatus
  tenantName?: string | null
  tenantPhone?: string | null
  moveInDate?: string | null
  waterMeterBaseline?: number
  electricityMeterBaseline?: number
}

export interface RecordPaymentInput {
  unitId: string
  amount: number
  reference: string
  method?: PaymentMethod
  date?: string
  recordedBy?: string
}

export interface SubmitMeterReadingInput {
  unitId: string
  utility: UtilityType
  currentReading: number
  photoVerified?: boolean
  confirmReset?: boolean
}

export type MeterPhotoSource = 'camera' | 'gallery'

export interface MeterPhotoProof {
  dataUrl: string
  capturedAt: string
  source: MeterPhotoSource
}

export interface AddExpenseInput {
  propertyId: string
  category: ExpenseCategory
  description: string
  amount: number
  date?: string
  vendor?: string
  unitId?: string
  receiptAttached?: boolean
}
