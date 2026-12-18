export type NavView = 'showcase' | 'workspace'
export type Role = 'landlord' | 'caretaker'
export type DashboardSection =
  | 'overview'
  | 'billing'
  | 'arrears'
  | 'utilities'
  | 'kra'
  | 'settings'

export interface TenantAccountSession {
  phone: string
  signedInAt: string
}

export interface ResetTenantAccountInput {
  phone: string | null | undefined
  unitId?: string
  unitCode?: string
  buildingId?: string
}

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
export type SettlementType = 'bank' | 'paybill' | 'till'
export type MaintenanceCategory = 'plumbing' | 'electrical' | 'door_lock' | 'other'
export type MaintenanceStatus = 'open' | 'in_progress' | 'resolved'

export const MAINTENANCE_CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  plumbing: 'Plumbing / Water',
  electrical: 'Electrical / KPLC',
  door_lock: 'Door / Lock / Security',
  other: 'Other',
}

export interface MaintenanceTicket {
  id: string
  buildingId: string
  unitId: string
  unitCode: string
  tenantName: string
  category: MaintenanceCategory
  description: string
  photoUrl?: string
  status: MaintenanceStatus
  repairCost?: number
  createdAt: string
  resolvedAt?: string
  acknowledgedBy?: string
  acknowledgedAt?: string
  staffNote?: string
}

export interface SubmitMaintenanceTicketInput {
  buildingId: string
  unitId: string
  unitCode: string
  tenantName: string
  category: MaintenanceCategory
  description: string
  photoUrl?: string
}

export interface CaretakerStaff {
  id: string
  buildingId: string
  fullName: string
  phone?: string
  isActive: boolean
  createdAt: string
}

export interface AddCaretakerStaffInput {
  fullName: string
  phone?: string
  accessPin: string
}

export interface CaretakerSession {
  staffId: string | null
  fullName: string
}

export type AuditActionType =
  | 'meter_reading'
  | 'repair'
  | 'payment'
  | 'sms_batch'
  | 'unit_update'
  | 'move_out'
  | 'caretaker'

export interface AuditLogEntry {
  id: string
  buildingId: string
  unitId?: string
  unitCode?: string
  actorName: string
  actorRole: 'landlord' | 'caretaker'
  actionType: AuditActionType
  summary: string
  createdAt: string
}

export interface LogAuditInput {
  buildingId?: string
  unitId?: string
  unitCode?: string
  actionType: AuditActionType
  summary: string
  actorName?: string
  actorRole?: 'landlord' | 'caretaker'
}

export interface RapidMeterReadingInput {
  unitId: string
  water?: number
  electricity?: number
}

export interface UpdateMaintenanceTicketInput {
  status: MaintenanceStatus
  repairCost?: number
  staffNote?: string
}

export interface CustomRecurringCharge {
  id: string
  label: string
  amount: number
}

export interface KenyanBank {
  name: string
  paybill: string
}

export const KENYAN_BANKS: KenyanBank[] = [
  { name: 'KCB', paybill: '522522' },
  { name: 'Co-operative Bank', paybill: '400200' },
  { name: 'Equity Bank', paybill: '247247' },
  { name: 'NCBA Bank', paybill: '880100' },
  { name: 'Absa Bank', paybill: '303030' },
  { name: 'Family Bank', paybill: '222111' },
  { name: 'Stanbic Bank', paybill: '600100' },
  { name: 'I&M Bank', paybill: '542542' },
  { name: 'HF Group', paybill: '100400' },
  { name: 'Diamond Trust Bank', paybill: '516600' },
]

export interface InvoiceLineItem {
  id: string
  type: 'rent' | UtilityType | 'garbage' | 'arrears' | 'custom'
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
  securityDepositHeld: number
  nationalId: string
  kraPin: string
  tenantDocUrl: string
  secondaryPhones: string[]
  bankPayerName: string
  openingBalance: number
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
  plotOrBuildingNo: string
  streetOrRoad: string
  areaOrEstate: string
  townAndCounty: string
  contactPhone: string
  customRecurringCharges: CustomRecurringCharge[]
  settlementType: SettlementType
  payingBank: string
  accountOrShortcode: string
  latePenaltyPercent: number
  currentBillingPeriod: string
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
  ownerName?: string
  location?: string
  waterRatePerCubicMeter: number
  electricityRatePerKwh: number | null
  garbageFeeMonthly: number
  electricityBillingMode?: BillingMode
  fixedElectricityFee?: number | null
  plotOrBuildingNo?: string
  streetOrRoad?: string
  areaOrEstate?: string
  townAndCounty?: string
  contactPhone?: string
  customRecurringCharges?: CustomRecurringCharge[]
  settlementType?: SettlementType
  payingBank?: string
  accountOrShortcode?: string
  latePenaltyPercent?: number
}

export interface UpdatePropertyInput extends Partial<AddPropertyInput> {
  id: string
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
  securityDepositHeld?: number
  nationalId?: string
  kraPin?: string
  tenantDocUrl?: string
  secondaryPhones?: string[]
  bankPayerName?: string
  openingBalance?: number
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
  securityDepositHeld?: number
  nationalId?: string
  kraPin?: string
  tenantDocUrl?: string
  secondaryPhones?: string[]
  bankPayerName?: string
  openingBalance?: number
}

export interface VacateSettlementInput {
  moveOutDate: string
  finalWaterReading: number
  finalElectricityReading: number
  waterCharge: number
  electricityCharge: number
  outstandingRent: number
  deductions: number
  deductionNotes: string
  securityDepositHeld: number
}

export interface VacateSettlementResult {
  unitId: string
  unitNumber: string
  tenantName: string
  tenantPhone: string
  moveOutDate: string
  settledAt: string
  clearanceReference: string
  waterReadingPrevious: number
  waterReadingFinal: number
  electricityReadingPrevious: number
  electricityReadingFinal: number
  waterCharge: number
  electricityCharge: number
  outstandingRent: number
  deductions: number
  deductionNotes: string
  totalCharges: number
  depositHeld: number
  netSettlement: number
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

export type PropertyExpenseCategory =
  | 'Repairs & Maintenance'
  | 'Caretaker & Wages'
  | 'Security'
  | 'Cleaning & Garbage'
  | 'Master Utilities'
  | 'Supplies & Materials'
  | 'Agency / Legal / Admin'
  | 'Other'

export type PropertyExpensePaymentMethod =
  | 'M-Pesa'
  | 'Cash'
  | 'Bank Transfer'
  | 'Cheque'
  | 'Other'

export interface PropertyExpense {
  id: string
  userId: string | null
  propertyId: string | null
  unitId: string | null
  billingPeriod: string
  expenseDate: string
  category: PropertyExpenseCategory
  vendorName: string
  description: string
  amount: number
  paymentMethod: PropertyExpensePaymentMethod
  referenceCode: string
  notes: string
  createdAt: string
  updatedAt: string
}

export interface SavePropertyExpenseInput {
  id?: string
  propertyId: string | null
  unitId?: string | null
  billingPeriod: string
  expenseDate: string
  category: PropertyExpenseCategory
  vendorName?: string
  description: string
  amount: number
  paymentMethod?: PropertyExpensePaymentMethod
  referenceCode?: string
  notes?: string
}

export interface UnitMeterReading {
  id: string
  userId: string | null
  propertyId: string | null
  unitId: string
  billingPeriod: string
  utilityType: UtilityType
  previousReading: number
  currentReading: number
  unitsConsumed: number
  ratePerUnit: number
  totalCharge: number
  readingDate: string
  photoStoragePath: string
  photoUrl: string
  notes: string
  appliedToBill: boolean
  createdAt: string
  updatedAt: string
}

export interface SaveUnitMeterReadingInput {
  id?: string
  unitId: string
  billingPeriod: string
  utilityType: UtilityType
  previousReading: number
  currentReading: number
  ratePerUnit: number
  readingDate: string
  photoStoragePath?: string
  photoUrl?: string
  notes?: string
  overrideNote?: string
}

export interface MeterReadingSaveFailure {
  unitId: string
  message: string
}

export interface MeterReadingSaveResult {
  saved: UnitMeterReading[]
  failed: MeterReadingSaveFailure[]
  syncedUnitIds: string[]
}

export type TenancyAgreementStatus = 'draft' | 'pending_signature' | 'signed'
export type TenancyLeaseType = 'month-to-month' | '12-months'
export type MoveInConditionStatus = 'good' | 'minor_wear' | 'needs_repair'

export interface TenancyChecklistItem {
  key: string
  label: string
  status: MoveInConditionStatus
  notes: string
}

export interface TenancyAgreement {
  id: string
  unitId: string
  propertyId: string
  userId: string | null
  propertyName: string
  unitLabel: string
  landlordName: string
  tenantName: string
  tenantPhone: string
  leaseStartDate: string
  leaseType: TenancyLeaseType
  noticePeriodDays: number
  monthlyRent: number
  securityDeposit: number
  waterTerms: string
  electricityTerms: string
  garbageTerms: string
  clauses: string[]
  checklist: TenancyChecklistItem[]
  openingWaterReading: number
  openingElectricityReading: number
  status: TenancyAgreementStatus
  signatureName: string | null
  tenantIdNumber: string | null
  signedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface SaveTenancyAgreementInput {
  unitId: string
  leaseStartDate: string
  leaseType: TenancyLeaseType
  noticePeriodDays: number
  monthlyRent: number
  securityDeposit: number
  waterTerms: string
  electricityTerms: string
  garbageTerms: string
  clauses: string[]
  checklist: TenancyChecklistItem[]
  openingWaterReading: number
  openingElectricityReading: number
}

export type MoveOutSettlementStatus =
  | 'draft'
  | 'finalized'
  | 'acknowledged'
  | 'completed'

export interface MoveOutChecklistItem {
  key: string
  label: string
  moveInStatus: MoveInConditionStatus
  moveInNotes: string
  moveOutStatus: MoveInConditionStatus
  moveOutNotes: string
}

export interface MoveOutSettlement {
  id: string
  unitId: string
  userId: string | null
  agreementId: string | null
  propertyName: string
  unitLabel: string
  tenantName: string
  tenantPhone: string
  moveOutDate: string
  securityDeposit: number
  openingWaterReading: number
  closingWaterReading: number
  openingKplcReading: number
  closingKplcReading: number
  arrearsDeduction: number
  utilityDeduction: number
  damageDeduction: number
  cleaningDeduction: number
  deductionNotes: string
  totalDeductions: number
  netRefund: number
  checklist: MoveOutChecklistItem[]
  status: MoveOutSettlementStatus
  sentToTenantAt: string | null
  tenantAcknowledgedAt: string | null
  tenantAcknowledgedName: string
  tenantNote: string
  createdAt: string
  updatedAt: string
}

export interface SaveMoveOutSettlementInput {
  id?: string
  unitId: string
  agreementId: string | null
  tenantName: string
  tenantPhone: string
  moveOutDate: string
  securityDeposit: number
  openingWaterReading: number
  closingWaterReading: number
  openingKplcReading: number
  closingKplcReading: number
  arrearsDeduction: number
  utilityDeduction: number
  damageDeduction: number
  cleaningDeduction: number
  deductionNotes: string
  checklist: MoveOutChecklistItem[]
  status?: MoveOutSettlementStatus
}

export interface MasterUtilityBill {
  id: string
  userId: string | null
  propertyName: string
  billingPeriod: string
  masterWaterUnits: number
  masterWaterCost: number
  masterKplcUnits: number
  masterKplcCost: number
  masterGarbageCost: number
  notes: string
  createdAt: string
  updatedAt: string
}

export interface SaveMasterUtilityBillInput {
  id?: string
  propertyName: string
  billingPeriod: string
  masterWaterUnits: number
  masterWaterCost: number
  masterKplcUnits: number
  masterKplcCost: number
  masterGarbageCost: number
  notes: string
}

export type RentalApplicationStatus = 'pending' | 'approved' | 'declined'

export interface PublicVacantUnit {
  unitId: string
  userId: string | null
  propertyName: string
  unitLabel: string
  unitType: string
  floor: number
  monthlyRent: number
  deposit: number
  waterRate: number
  electricityRate: number
  electricityBillingMode: BillingMode
  fixedElectricityFee: number
  garbageFee: number
}

export interface RentalApplication {
  id: string
  unitId: string
  userId: string | null
  propertyName: string
  unitLabel: string
  applicantName: string
  applicantPhone: string
  applicantEmail: string
  idNumber: string
  occupation: string
  preferredMoveIn: string | null
  occupants: number
  notes: string
  status: RentalApplicationStatus
  createdAt: string
  updatedAt: string
}

export interface SubmitRentalApplicationInput {
  unitId: string
  applicantName: string
  applicantPhone: string
  applicantEmail?: string
  idNumber?: string
  occupation?: string
  preferredMoveIn?: string | null
  occupants?: number
  notes?: string
}

export interface UnitPhoto {
  id: string
  unitId: string
  userId: string | null
  storagePath: string
  publicUrl: string
  roomLabel: string
  caption: string
  sortOrder: number
  isCover: boolean
  createdAt: string
}

export interface AddUnitPhotoInput {
  unitId: string
  file: File
  roomLabel: string
  caption?: string
  isCover?: boolean
}

export interface UpdateUnitPhotoInput {
  roomLabel?: string
  caption?: string
  isCover?: boolean
  sortOrder?: number
}

export interface BillingRollover {
  id: string
  userId: string | null
  billingPeriod: string
  unitsRolled: number
  totalArrearsCarried: number
  ranAt: string
}

export interface MonthEndRolloverBuildingPreview {
  propertyId: string
  propertyName: string
  activePeriod: string
  needsRollover: boolean
  occupiedUnits: number
  unitsToRoll: number
  arrearsCarryingForward: number
  tenantCredits: number
}

export interface MonthEndRolloverPreview {
  targetPeriod: string
  buildings: MonthEndRolloverBuildingPreview[]
  buildingsToRoll: number
  occupiedUnits: number
  unitsToRoll: number
  totalArrearsCarryingForward: number
  totalTenantCredits: number
}

export interface MonthEndRolloverResult {
  alreadyRan: boolean
  period: string
  unitsRolled: number
  totalArrearsCarried: number
  ranAt: string
}

export const MOVE_IN_CHECKLIST_LABELS: { key: string; label: string }[] = [
  { key: 'walls_paint', label: 'Walls & Paint' },
  { key: 'doors_locks_keys', label: 'Doors, Locks & Keys' },
  { key: 'windows_glass', label: 'Windows & Glass' },
  { key: 'plumbing_taps_drainage', label: 'Plumbing, Taps & Drainage' },
  { key: 'electrical_sockets_lighting', label: 'Electrical Sockets & Lighting' },
  { key: 'kitchen_sink_fittings', label: 'Kitchen Sink & Fittings' },
  { key: 'bathroom_shower', label: 'Bathroom & Shower' },
]

export const MOVE_IN_CONDITION_LABELS: Record<MoveInConditionStatus, string> = {
  good: 'Good',
  minor_wear: 'Minor Wear',
  needs_repair: 'Needs Repair',
}

export function formatBuildingPhysicalAddress(
  building: Pick<
    Property,
    | 'plotOrBuildingNo'
    | 'streetOrRoad'
    | 'areaOrEstate'
    | 'townAndCounty'
    | 'location'
  >,
): string {
  const parts = [
    building.plotOrBuildingNo,
    building.streetOrRoad,
    building.areaOrEstate,
    building.townAndCounty,
  ]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)

  return parts.length > 0 ? parts.join(', ') : (building.location ?? '').trim()
}
