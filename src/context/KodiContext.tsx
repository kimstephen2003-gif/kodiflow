import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session, SupabaseClient, User } from '@supabase/supabase-js'
import {
  INITIAL_EXPENSES,
  INITIAL_MAINTENANCE_TICKETS,
  INITIAL_OPENING_ARREARS,
  INITIAL_PAYMENTS,
  INITIAL_WORKSPACES,
} from '../data/mockData'
import { buildPropertyBilling, buildUnitBilling, isPaymentInCycle } from '../lib/billing'
import {
  billingRolloverFromRow,
  buildMonthEndRolloverPreview,
  type BillingRolloverRow,
} from '../lib/billingRollover'
import { formatDate, formatKes, formatNumber } from '../lib/format'
import { isValidKenyanPhone, sanitizeText } from '../lib/security'
import { supabase } from '../lib/supabase'
import {
  moveOutSettlementFromRow,
  type MoveOutSettlementRow,
} from '../lib/moveOutSettlement'
import {
  masterUtilityBillFromRow,
  type MasterUtilityBillRow,
} from '../lib/utilityReconciliation'
import {
  meterReadingKey,
  persistStoredMeterReadings,
  readStoredMeterReadings,
  unitMeterReadingFromRow,
  type UnitMeterReadingRow,
} from '../lib/meterReadings'
import {
  ensureDemoPropertyExpenses,
  isValidBillingPeriod,
  normalizePropertyExpenseCategory,
  normalizePropertyExpensePaymentMethod,
  persistPropertyExpenses,
  periodOfDate,
  propertyExpenseFromRow,
  readStoredPropertyExpenses,
  type PropertyExpenseRow,
} from '../lib/propertyExpenses'
import {
  normalizeRentalApplicationStatus,
  rentalApplicationFromRow,
  type RentalApplicationRow,
} from '../lib/vacantListings'
import {
  UNIT_PHOTO_BUCKET,
  UNIT_PHOTO_MAX_PER_UNIT,
  compressUnitPhoto,
  sortUnitPhotos,
  unitPhotoFromRow,
  type UnitPhotoRow,
} from '../lib/unitPhoto'
import {
  tenancyAgreementFromRow,
  type TenancyAgreementRow,
} from '../lib/tenancyAgreement'
import { normalizeKenyanPhone } from '../lib/validation'
import type {
  AddCaretakerStaffInput,
  AddExpenseInput,
  AddPropertyInput,
  AddUnitInput,
  AddUnitPhotoInput,
  AuditActionType,
  AuditLogEntry,
  BillingCycleSummary,
  BillingMode,
  BillingRollover,
  BulkUnitInput,
  BulkUnitResult,
  CaretakerSession,
  CaretakerStaff,
  CreateWorkspaceInput,
  CustomRecurringCharge,
  DashboardSection,
  Expense,
  ExpenseCategory,
  LogAuditInput,
  MaintenanceCategory,
  MaintenanceStatus,
  MaintenanceTicket,
  MasterUtilityBill,
  MeterPhotoProof,
  MeterReadingSaveFailure,
  MeterReadingSaveResult,
  MonthlyTrend,
  MonthEndRolloverPreview,
  MonthEndRolloverResult,
  MoveOutSettlement,
  NavView,
  Payment,
  PaymentMethod,
  Property,
  PropertyBilling,
  PropertyExpense,
  PropertyMetrics,
  RapidMeterReadingInput,
  RecordPaymentInput,
  RentalApplication,
  RentalApplicationStatus,
  ResetTenantAccountInput,
  Role,
  SaveMasterUtilityBillInput,
  SaveMoveOutSettlementInput,
  SavePropertyExpenseInput,
  SaveTenancyAgreementInput,
  SaveUnitMeterReadingInput,
  SettlementType,
  SubmitMaintenanceTicketInput,
  SubmitMeterReadingInput,
  SubmitRentalApplicationInput,
  TenancyAgreement,
  Unit,
  UnitBilling,
  UnitMeterReading,
  UnitPhoto,
  UnitStatus,
  UpdateMaintenanceTicketInput,
  UpdatePropertyInput,
  UpdateUnitInput,
  UpdateUnitPhotoInput,
  UtilityType,
  VacateSettlementInput,
  VacateSettlementResult,
  Workspace,
  WorkspacePlan,
} from '../types/kodi'

export type AuthMode = 'signin' | 'signup'

export interface AccountStatus {
  plan: string
  status: string
  maxUnits: number | null
  planExpiresAt: string | null
}

export interface TenantPortalRequest {
  unitId?: string
  phone?: string
}

export interface PublicListingRequest {
  ownerId?: string
  unitId?: string
}

export interface KodiContextValue {
  activePage: NavView
  setActivePage: (page: NavView) => void
  activeRole: Role
  setActiveRole: (role: Role) => void
  authResolved: boolean
  demoMode: boolean
  enterDemoMode: () => void
  caretakerLocked: boolean
  lockToCaretakerMode: () => void
  unlockLandlordAccess: (pin: string) => boolean
  caretakerPin: string
  updateCaretakerPin: (pin: string) => void
  caretakerStaff: CaretakerStaff[]
  addCaretakerStaff: (input: AddCaretakerStaffInput) => CaretakerStaff
  setCaretakerStaffActive: (staffId: string, isActive: boolean) => void
  resetCaretakerPin: (staffId: string, newPin: string) => Promise<void>
  caretakerSession: CaretakerSession | null
  startCaretakerSession: (staffId: string | null, pin: string) => Promise<boolean>
  endCaretakerSession: () => void
  auditLog: AuditLogEntry[]
  logAudit: (input: LogAuditInput) => AuditLogEntry
  activeBuildingId: string
  dashboardSection: DashboardSection
  setDashboardSection: (section: DashboardSection) => void
  dashboardUnitsFocus: boolean
  dashboardUnitsFocusToken: number
  focusDashboardUnits: () => void
  workspaces: Workspace[]
  activeWorkspace: Workspace
  ownerDisplayName: string
  activeProperty: Property
  activeWorkspaceBillings: PropertyBilling[]
  activePropertyBilling: PropertyBilling
  activeUnitBillings: UnitBilling[]
  activePropertyMetrics: PropertyMetrics
  payments: Payment[]
  expenses: Expense[]
  propertyExpenses: PropertyExpense[]
  savePropertyExpense: (input: SavePropertyExpenseInput) => Promise<PropertyExpense>
  deletePropertyExpense: (expenseId: string) => Promise<void>
  maintenanceTickets: MaintenanceTicket[]
  syncMaintenanceTickets: (tickets: MaintenanceTicket[]) => void
  syncUnitPayments: (payments: Payment[]) => void
  tenancyAgreements: TenancyAgreement[]
  getTenancyAgreement: (unitId: string) => TenancyAgreement | undefined
  loadTenancyAgreement: (unitId: string) => Promise<TenancyAgreement | null>
  saveTenancyAgreement: (input: SaveTenancyAgreementInput) => Promise<TenancyAgreement>
  moveOutSettlements: MoveOutSettlement[]
  getMoveOutSettlement: (unitId: string) => MoveOutSettlement | undefined
  saveMoveOutSettlement: (input: SaveMoveOutSettlementInput) => Promise<MoveOutSettlement>
  finalizeMoveOutSettlement: (
    input: SaveMoveOutSettlementInput,
  ) => Promise<MoveOutSettlement>
  loadMoveOutSettlement: (unitId: string) => Promise<MoveOutSettlement | null>
  acknowledgeMoveOutSettlement: (
    settlementId: string,
    unitId: string,
    acknowledgedName: string,
    tenantNote: string,
  ) => Promise<MoveOutSettlement | null>
  completeMoveOutSettlement: (
    settlementId: string,
    unitId: string,
  ) => Promise<MoveOutSettlement>
  masterUtilityBills: MasterUtilityBill[]
  getMasterUtilityBill: (
    propertyName: string,
    billingPeriod: string,
  ) => MasterUtilityBill | undefined
  saveMasterUtilityBill: (
    input: SaveMasterUtilityBillInput,
  ) => Promise<MasterUtilityBill>
  rentalApplications: RentalApplication[]
  submitRentalApplication: (
    input: SubmitRentalApplicationInput,
  ) => Promise<{ id: string; status: RentalApplicationStatus }>
  updateRentalApplicationStatus: (
    applicationId: string,
    status: RentalApplicationStatus,
  ) => Promise<void>
  unitPhotos: UnitPhoto[]
  getUnitPhotos: (unitId: string) => UnitPhoto[]
  addUnitPhoto: (input: AddUnitPhotoInput) => Promise<UnitPhoto>
  updateUnitPhoto: (photoId: string, patch: UpdateUnitPhotoInput) => Promise<void>
  deleteUnitPhoto: (photoId: string) => Promise<void>
  submitMaintenanceTicket: (input: SubmitMaintenanceTicketInput) => MaintenanceTicket
  updateMaintenanceTicket: (ticketId: string, input: UpdateMaintenanceTicketInput) => void
  tenantPortal: TenantPortalRequest | null
  openTenantPortal: (request?: TenantPortalRequest) => void
  closeTenantPortal: () => void
  publicListing: PublicListingRequest | null
  openPublicListing: (request?: PublicListingRequest) => void
  closePublicListing: () => void
  verifiedTenantPhone: string | null
  loadVerifiedTenantPortal: (phone: string, secret: string) => Promise<void>
  clearVerifiedTenantPortal: () => void
  receiptPaymentId: string | null
  openReceipt: (paymentId: string) => void
  closeReceipt: () => void
  inspectUnitId: string | null
  inspectUnit: (unitId: string) => void
  clearInspectUnit: () => void
  selectWorkspace: (workspaceId: string) => void
  selectProperty: (propertyId: string) => void
  getUnitBilling: (unitId: string) => UnitBilling | undefined
  getUnitBillingFor: (unitId: string) => UnitBilling | undefined
  createWorkspace: (
    ownerName: string,
    portfolioName: string,
    propertyName: string,
    location: string,
  ) => Workspace
  recordPayment: (input: RecordPaymentInput) => Payment & { saved: Promise<void> }
  deletePayment: (paymentId: string) => void
  resetTenantAccount: (input: ResetTenantAccountInput) => Promise<void>
  previewBillingCycle: () => BillingCycleSummary
  startNewBillingCycle: (targetPeriod?: string) => Promise<BillingCycleSummary>
  billingRollovers: BillingRollover[]
  previewMonthEndRollover: () => MonthEndRolloverPreview
  runMonthEndRollover: () => Promise<MonthEndRolloverResult>
  submitMeterReading: (input: SubmitMeterReadingInput) => void
  saveRapidMeterReadings: (entries: RapidMeterReadingInput[]) => number
  meterPhotos: MeterPhotoMap
  getMeterPhoto: (unitId: string, utility: UtilityType) => MeterPhotoProof | null
  saveMeterPhoto: (unitId: string, utility: UtilityType, photo: MeterPhotoProof) => void
  removeMeterPhoto: (unitId: string, utility: UtilityType) => void
  unitMeterReadings: UnitMeterReading[]
  saveUnitMeterReadings: (
    entries: SaveUnitMeterReadingInput[],
    options?: { syncCharges?: boolean },
  ) => Promise<MeterReadingSaveResult>
  deleteUnitMeterReading: (readingId: string) => Promise<void>
  addExpense: (input: AddExpenseInput) => Expense
  deleteExpense: (expenseId: string) => void
  updateUnitStatus: (unitId: string, status: UnitStatus) => void
  addProperty: (input: AddPropertyInput, initialUnits?: AddUnitInput[]) => Property
  updateProperty: (input: UpdatePropertyInput) => void
  addUnit: (input: AddUnitInput) => Unit
  bulkAddUnits: (input: BulkUnitInput) => BulkUnitResult
  updateUnit: (unitId: string, input: UpdateUnitInput) => void
  vacateUnit: (
    unitId: string,
    settlement: VacateSettlementInput,
  ) => VacateSettlementResult
  deleteUnit: (unitId: string) => void
  clearSamplePortfolio: () => Promise<void>
  resetWorkspaceData: () => Promise<void>
  session: Session | null
  user: User | null
  accountStatus: AccountStatus | null
  isAuthModalOpen: boolean
  authMode: AuthMode
  isSyncing: boolean
  syncError: string | null
  openAuthModal: (mode?: AuthMode) => void
  closeAuthModal: () => void
  setAuthMode: (mode: AuthMode) => void
  signIn: (email: string, password: string) => Promise<void>
  signUp: (ownerName: string, email: string, password: string) => Promise<boolean>
  signOut: () => Promise<void>
}

const KodiContext = createContext<KodiContextValue | null>(null)

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

// Postgres uuid columns reject prefixed ids like "ticket-...", so rows written
// to maintenance_tickets, payments, caretaker_staff and activity_audit_logs
// always use RFC-4122 v4 ids.
function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  const bytes = new Uint8Array(16)

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(
    16,
    20,
  )}-${hex.slice(20)}`
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function currentBillingPeriod(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

function defaultPropertyExtras(): Pick<
  Property,
  | 'plotOrBuildingNo'
  | 'streetOrRoad'
  | 'areaOrEstate'
  | 'townAndCounty'
  | 'contactPhone'
  | 'customRecurringCharges'
  | 'settlementType'
  | 'payingBank'
  | 'accountOrShortcode'
  | 'latePenaltyPercent'
  | 'currentBillingPeriod'
> {
  return {
    plotOrBuildingNo: '',
    streetOrRoad: '',
    areaOrEstate: '',
    townAndCounty: '',
    contactPhone: '',
    customRecurringCharges: [],
    settlementType: 'paybill',
    payingBank: '',
    accountOrShortcode: '',
    latePenaltyPercent: 0,
    currentBillingPeriod: currentBillingPeriod(),
  }
}

function defaultUnitExtras(): Pick<
  Unit,
  | 'securityDepositHeld'
  | 'nationalId'
  | 'kraPin'
  | 'tenantDocUrl'
  | 'secondaryPhones'
  | 'bankPayerName'
  | 'openingBalance'
> {
  return {
    securityDepositHeld: 0,
    nationalId: '',
    kraPin: '',
    tenantDocUrl: '',
    secondaryPhones: [],
    bankPayerName: '',
    openingBalance: 0,
  }
}

export type MeterPhotoMap = Record<string, MeterPhotoProof>

const METER_PHOTOS_STORAGE_KEY = 'kodiflow.meter-photos.v1'
const CARETAKER_PIN_STORAGE_KEY = 'kodiflow.caretaker-pin.v1'
const CARETAKER_LOCK_STORAGE_KEY = 'kodiflow.caretaker-lock.v1'
const DEMO_MODE_STORAGE_KEY = 'kodiflow.demo-mode.v1'
const MAINTENANCE_TICKETS_STORAGE_KEY = 'kodiflow.maintenance-tickets.v1'
const DEFAULT_CARETAKER_PIN = '1234'

function normalizePin(value: string): string | null {
  const pin = value.trim()
  return /^\d{4}$/.test(pin) ? pin : null
}

function readStoredCaretakerPin(): string {
  if (typeof window === 'undefined') {
    return DEFAULT_CARETAKER_PIN
  }

  try {
    const raw = window.localStorage.getItem(CARETAKER_PIN_STORAGE_KEY)
    return (raw && normalizePin(raw)) || DEFAULT_CARETAKER_PIN
  } catch {
    return DEFAULT_CARETAKER_PIN
  }
}

function persistCaretakerPin(pin: string): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(CARETAKER_PIN_STORAGE_KEY, pin)
  } catch {
    // The PIN stays in memory when storage is unavailable.
  }
}

function readInitialLockState(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  const params = new URLSearchParams(window.location.search)

  if (params.get('mode') === 'caretaker' || params.get('caretaker')) {
    return true
  }

  try {
    return window.localStorage.getItem(CARETAKER_LOCK_STORAGE_KEY) === 'locked'
  } catch {
    return false
  }
}

function readDemoMode(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  try {
    return window.sessionStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'active'
  } catch {
    return false
  }
}

function persistDemoMode(active: boolean): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    if (active) {
      window.sessionStorage.setItem(DEMO_MODE_STORAGE_KEY, 'active')
    } else {
      window.sessionStorage.removeItem(DEMO_MODE_STORAGE_KEY)
    }
  } catch {
    // Demo state stays in memory when storage is unavailable.
  }
}

function persistLockState(locked: boolean): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    if (locked) {
      window.localStorage.setItem(CARETAKER_LOCK_STORAGE_KEY, 'locked')
    } else {
      window.localStorage.removeItem(CARETAKER_LOCK_STORAGE_KEY)
    }
  } catch {
    // Lock state stays in memory when storage is unavailable.
  }
}

function readInitialBuildingId(): string | null {
  if (typeof window === 'undefined') {
    return null
  }

  const params = new URLSearchParams(window.location.search)
  return params.get('caretaker') ?? params.get('building')
}

function readInitialTenantPortalRequest(): TenantPortalRequest | null {
  if (typeof window === 'undefined') {
    return null
  }

  const params = new URLSearchParams(window.location.search)
  const unitId = params.get('pay') ?? undefined
  const phone = params.get('phone') ?? undefined

  if (unitId || phone || params.get('tenant') === '1') {
    return { unitId, phone }
  }

  return null
}

function readInitialListingRequest(): PublicListingRequest | null {
  if (typeof window === 'undefined') {
    return null
  }

  const params = new URLSearchParams(window.location.search)

  if (params.get('listings') !== '1') {
    return null
  }

  return {
    ownerId: params.get('owner') || undefined,
    unitId: params.get('unit') || undefined,
  }
}

function readInitialReceiptId(): string | null {
  if (typeof window === 'undefined') {
    return null
  }

  return new URLSearchParams(window.location.search).get('receipt')
}

const SCREEN_RESTORE_STORAGE_PREFIX = 'kodiflow.screen.v1'
const DASHBOARD_SECTIONS: DashboardSection[] = [
  'overview',
  'billing',
  'arrears',
  'utilities',
  'kra',
  'settings',
]
// Only modals that are safe to reopen automatically after Android discards the
// tab. Auth, payment and destructive dialogs are deliberately excluded.
const SAFE_RESTORE_MODALS = new Set(['unit'])

interface RestorableScreen {
  page: NavView
  activeTab: DashboardSection
  unitsFocus: boolean
  unitId: string | null
  modal: string | null
}

function screenRestoreStorageKey(scope: string): string {
  return `${SCREEN_RESTORE_STORAGE_PREFIX}:${scope}`
}

function isTenantOrListingRoute(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  const params = new URLSearchParams(window.location.search)
  return params.get('tenant') === '1' || params.get('listings') === '1'
}

function readRestorableScreen(scope: string): RestorableScreen | null {
  if (typeof window === 'undefined' || isTenantOrListingRoute()) {
    return null
  }

  try {
    const raw = window.sessionStorage.getItem(screenRestoreStorageKey(scope))

    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw) as Partial<RestorableScreen> | null

    if (!parsed || typeof parsed !== 'object') {
      return null
    }

    return {
      page: parsed.page === 'workspace' ? 'workspace' : 'showcase',
      activeTab: DASHBOARD_SECTIONS.includes(parsed.activeTab as DashboardSection)
        ? (parsed.activeTab as DashboardSection)
        : 'overview',
      unitsFocus: parsed.unitsFocus === true,
      unitId: typeof parsed.unitId === 'string' && parsed.unitId ? parsed.unitId : null,
      modal:
        typeof parsed.modal === 'string' && SAFE_RESTORE_MODALS.has(parsed.modal)
          ? parsed.modal
          : null,
    }
  } catch {
    return null
  }
}

function persistRestorableScreen(scope: string, screen: RestorableScreen): void {
  if (typeof window === 'undefined' || isTenantOrListingRoute()) {
    return
  }

  try {
    window.sessionStorage.setItem(screenRestoreStorageKey(scope), JSON.stringify(screen))
  } catch {
    // Screen restore is a safety net; the app keeps working without storage.
  }
}

function clearRestorableScreen(scope: string): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.sessionStorage.removeItem(screenRestoreStorageKey(scope))
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

function updateUrlParams(mutate: (params: URLSearchParams) => void): void {
  if (typeof window === 'undefined') {
    return
  }

  const url = new URL(window.location.href)
  mutate(url.searchParams)
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
}

function isMissingTableError(message: string): boolean {
  const normalized = message.toLowerCase()
  return (
    normalized.includes('does not exist') ||
    normalized.includes('could not find the table') ||
    normalized.includes('schema cache') ||
    (normalized.includes('relation') && normalized.includes('not exist'))
  )
}

function isMissingColumnError(message: string, column: string): boolean {
  const normalized = message.toLowerCase()
  return (
    normalized.includes(column.toLowerCase()) &&
    (normalized.includes('does not exist') ||
      normalized.includes('could not find') ||
      normalized.includes('schema cache'))
  )
}

const REPAIR_ACK_COLUMNS = ['acknowledged_by', 'acknowledged_at', 'staff_note']

// Older databases may not have the acknowledgment columns yet; writes retry
// without them instead of failing the whole update.
function isMissingAckColumnError(message: string): boolean {
  const normalized = message.toLowerCase()
  const mentionsAckColumn = REPAIR_ACK_COLUMNS.some((column) =>
    normalized.includes(column),
  )
  return (
    mentionsAckColumn &&
    (normalized.includes('does not exist') ||
      normalized.includes('could not find') ||
      normalized.includes('schema cache'))
  )
}

function meterPhotoKey(unitId: string, utility: UtilityType): string {
  return `${unitId}:${utility}`
}

function readStoredMeterPhotos(): MeterPhotoMap {
  if (typeof window === 'undefined') {
    return {}
  }

  try {
    const raw = window.localStorage.getItem(METER_PHOTOS_STORAGE_KEY)

    if (!raw) {
      return {}
    }

    const parsed: unknown = JSON.parse(raw)

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    const photos: MeterPhotoMap = {}

    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') {
        continue
      }

      const photo = value as Record<string, unknown>

      if (typeof photo.dataUrl !== 'string' || typeof photo.capturedAt !== 'string') {
        continue
      }

      photos[key] = {
        dataUrl: photo.dataUrl,
        capturedAt: photo.capturedAt,
        source: photo.source === 'gallery' ? 'gallery' : 'camera',
      }
    }

    return photos
  } catch {
    return {}
  }
}

function persistMeterPhotos(photos: MeterPhotoMap): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(METER_PHOTOS_STORAGE_KEY, JSON.stringify(photos))
  } catch {
    // Photos stay in memory when storage is full or unavailable.
  }
}

// Backup cache: tickets survive a refresh even when the maintenance table is
// unreachable, and Supabase rows later overwrite them by id.
function readStoredMaintenanceTickets(): MaintenanceTicket[] | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(MAINTENANCE_TICKETS_STORAGE_KEY)

    if (!raw) {
      return null
    }

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return null
    }

    const tickets: MaintenanceTicket[] = []

    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') {
        continue
      }

      const ticket = entry as Record<string, unknown>

      if (
        typeof ticket.id !== 'string' ||
        typeof ticket.buildingId !== 'string' ||
        typeof ticket.description !== 'string' ||
        typeof ticket.createdAt !== 'string'
      ) {
        continue
      }

      tickets.push({
        id: ticket.id,
        buildingId: ticket.buildingId,
        unitId: typeof ticket.unitId === 'string' ? ticket.unitId : '',
        unitCode: typeof ticket.unitCode === 'string' ? ticket.unitCode : '',
        tenantName: typeof ticket.tenantName === 'string' ? ticket.tenantName : 'Tenant',
        category: normalizeMaintenanceCategory(
          typeof ticket.category === 'string' ? ticket.category : null,
        ),
        description: ticket.description,
        photoUrl: typeof ticket.photoUrl === 'string' ? ticket.photoUrl : undefined,
        status: normalizeMaintenanceStatus(
          typeof ticket.status === 'string' ? ticket.status : null,
        ),
        repairCost:
          typeof ticket.repairCost === 'number' && Number.isFinite(ticket.repairCost)
            ? ticket.repairCost
            : undefined,
        createdAt: ticket.createdAt,
        resolvedAt: typeof ticket.resolvedAt === 'string' ? ticket.resolvedAt : undefined,
        acknowledgedBy:
          typeof ticket.acknowledgedBy === 'string' ? ticket.acknowledgedBy : undefined,
        acknowledgedAt:
          typeof ticket.acknowledgedAt === 'string' ? ticket.acknowledgedAt : undefined,
        staffNote: typeof ticket.staffNote === 'string' ? ticket.staffNote : undefined,
      })
    }

    return tickets
  } catch {
    return null
  }
}

function persistMaintenanceTickets(tickets: MaintenanceTicket[]): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(
      MAINTENANCE_TICKETS_STORAGE_KEY,
      JSON.stringify(tickets),
    )
  } catch {
    // Tickets stay in memory when storage is full or unavailable.
  }
}

const MOVE_OUT_SETTLEMENTS_STORAGE_KEY = 'kodiflow.move-out-settlements.v1'
const UNIT_PHOTOS_STORAGE_KEY = 'kodiflow.unit-photos.v1'

function readStoredUnitPhotos(): UnitPhoto[] {
  if (typeof window === 'undefined') {
    return []
  }

  try {
    const raw = window.localStorage.getItem(UNIT_PHOTOS_STORAGE_KEY)

    if (!raw) {
      return []
    }

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.filter(
      (entry): entry is UnitPhoto =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as UnitPhoto).id === 'string' &&
        typeof (entry as UnitPhoto).unitId === 'string' &&
        typeof (entry as UnitPhoto).publicUrl === 'string',
    )
  } catch {
    return []
  }
}

function persistUnitPhotos(photos: UnitPhoto[]): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(UNIT_PHOTOS_STORAGE_KEY, JSON.stringify(photos))
  } catch {
    // Photos stay in memory when storage is full or unavailable.
  }
}

// Demo Mode keeps sent move-out statements and tenant acknowledgments in
// localStorage so the landlord view and /?tenant=1 stay in sync without
// touching Supabase.
function readStoredMoveOutSettlements(): MoveOutSettlement[] {
  if (typeof window === 'undefined') {
    return []
  }

  try {
    const raw = window.localStorage.getItem(MOVE_OUT_SETTLEMENTS_STORAGE_KEY)

    if (!raw) {
      return []
    }

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.flatMap((entry): MoveOutSettlement[] => {
      if (!entry || typeof entry !== 'object') {
        return []
      }

      const record = entry as Partial<MoveOutSettlement>

      if (typeof record.id !== 'string' || typeof record.unitId !== 'string') {
        return []
      }

      return [
        {
          ...record,
          checklist: Array.isArray(record.checklist) ? record.checklist : [],
          status:
            record.status === 'finalized' ||
            record.status === 'acknowledged' ||
            record.status === 'completed'
              ? record.status
              : 'draft',
          sentToTenantAt: record.sentToTenantAt ?? null,
          tenantAcknowledgedAt: record.tenantAcknowledgedAt ?? null,
          tenantAcknowledgedName: record.tenantAcknowledgedName ?? '',
          tenantNote: record.tenantNote ?? '',
        } as MoveOutSettlement,
      ]
    })
  } catch {
    return []
  }
}

function persistMoveOutSettlements(settlements: MoveOutSettlement[]): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(
      MOVE_OUT_SETTLEMENTS_STORAGE_KEY,
      JSON.stringify(settlements),
    )
  } catch {
    // Settlements stay in memory when storage is full or unavailable.
  }
}

function findUnit(workspaces: Workspace[], unitId: string): Unit | undefined {
  for (const workspace of workspaces) {
    for (const property of workspace.properties) {
      const unit = property.units.find((candidate) => candidate.id === unitId)
      if (unit) {
        return unit
      }
    }
  }

  return undefined
}

function findPropertyId(workspaces: Workspace[], unitId: string): string | null {
  for (const workspace of workspaces) {
    for (const property of workspace.properties) {
      if (property.units.some((unit) => unit.id === unitId)) {
        return property.id
      }
    }
  }

  return null
}

function findProperty(workspaces: Workspace[], unitId: string): Property | undefined {
  for (const workspace of workspaces) {
    for (const property of workspace.properties) {
      if (property.units.some((unit) => unit.id === unitId)) {
        return property
      }
    }
  }

  return undefined
}

function updateUnit(
  workspaces: Workspace[],
  unitId: string,
  updater: (unit: Unit) => Unit,
): Workspace[] {
  return workspaces.map((workspace) => ({
    ...workspace,
    properties: workspace.properties.map((property) => {
      if (!property.units.some((unit) => unit.id === unitId)) {
        return property
      }

      return {
        ...property,
        units: property.units.map((unit) => (unit.id === unitId ? updater(unit) : unit)),
      }
    }),
  }))
}

function removeUnit(workspaces: Workspace[], unitId: string): Workspace[] {
  return workspaces.map((workspace) => ({
    ...workspace,
    properties: workspace.properties.map((property) => ({
      ...property,
      units: property.units.filter((unit) => unit.id !== unitId),
    })),
  }))
}

function updateProperty(
  workspaces: Workspace[],
  propertyId: string,
  updater: (property: Property) => Property,
): Workspace[] {
  return workspaces.map((workspace) => ({
    ...workspace,
    properties: workspace.properties.map((property) =>
      property.id === propertyId ? updater(property) : property,
    ),
  }))
}

function deriveFloor(unitNumber: string): number {
  const numericPart = Number.parseInt(unitNumber.replace(/\D/g, ''), 10)

  if (!Number.isFinite(numericPart) || numericPart <= 0) {
    return 1
  }

  return Math.max(1, Math.floor(numericPart / 100) || 1)
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function buildUnitFromInput(input: AddUnitInput): Unit {
  const unitNumber = sanitizeText(input.unitNumber, 20)

  if (!unitNumber) {
    throw new Error('Unit code is required.')
  }

  if (!Number.isFinite(input.rentAmount) || input.rentAmount < 0) {
    throw new Error('Rent must be zero or greater.')
  }

  const isOccupied = input.status === 'occupied'

  if (isOccupied && !input.tenantName?.trim()) {
    throw new Error('Occupied units need a tenant name.')
  }

  const waterOpening = Number.isFinite(input.waterMeterOpening)
    ? (input.waterMeterOpening as number)
    : 0
  const electricityOpening = Number.isFinite(input.electricityMeterOpening)
    ? (input.electricityMeterOpening as number)
    : 0

  return {
    id: createId('unit'),
    unitNumber,
    floor: input.floor && input.floor > 0 ? input.floor : 1,
    type: sanitizeText(input.type, 40) || 'Bedsitter',
    rentAmount: Math.round(input.rentAmount * 100) / 100,
    status: input.status,
    tenantName: isOccupied ? sanitizeText(input.tenantName ?? '', 80) || null : null,
    tenantPhone: isOccupied ? input.tenantPhone?.trim() || null : null,
    moveInDate: isOccupied ? new Date().toISOString().slice(0, 10) : null,
    depositAmount: Number.isFinite(input.depositAmount)
      ? Math.max(0, input.depositAmount as number)
      : 0,
    waterMeterPrevious: waterOpening,
    waterMeterCurrent: waterOpening,
    electricityMeterPrevious: electricityOpening,
    electricityMeterCurrent: electricityOpening,
    meterPhotoVerified: false,
    meterReadingAt: null,
    arrears: 0,
    securityDepositHeld: Number.isFinite(input.securityDepositHeld)
      ? Math.max(0, input.securityDepositHeld as number)
      : 0,
    nationalId: input.nationalId?.trim() ?? '',
    kraPin: input.kraPin?.trim() ?? '',
    tenantDocUrl: input.tenantDocUrl?.trim() ?? '',
    secondaryPhones: normalizeStringArray(input.secondaryPhones),
    bankPayerName: input.bankPayerName?.trim() ?? '',
    openingBalance: Number.isFinite(input.openingBalance)
      ? (input.openingBalance as number)
      : 0,
  }
}

function rolloverProperty(
  property: Property,
  payments: Payment[],
  openingArrears: Record<string, number>,
  period: string,
  rolledAt: string,
): Property {
  return {
    ...property,
    currentBillingPeriod: period,
    billingCycleStartedAt: rolledAt,
    units: property.units.map((unit) => {
      if (unit.status !== 'occupied') {
        return unit
      }

      const billing = buildUnitBilling(unit, property, payments, openingArrears)
      const openingCredit = Math.max(0, -unit.openingBalance)
      const balance = roundMoney(billing.totalBilled - billing.totalPaid - openingCredit)

      return {
        ...unit,
        arrears: balance >= 0 ? balance : 0,
        openingBalance: balance >= 0 ? 0 : balance,
        waterMeterPrevious: unit.waterMeterCurrent,
        electricityMeterPrevious: unit.electricityMeterCurrent,
      }
    }),
  }
}

function rolloverWorkspacesForPeriod(
  workspaces: Workspace[],
  payments: Payment[],
  openingArrears: Record<string, number>,
  period: string,
  rolledAt: string,
): { workspaces: Workspace[]; rolledUnitIds: string[] } {
  const rolledUnitIds: string[] = []

  return {
    workspaces: workspaces.map((workspace) => ({
      ...workspace,
      properties: workspace.properties.map((property) => {
        if ((property.currentBillingPeriod || '') >= period) {
          return property
        }

        const hasOccupied = property.units.some((unit) => unit.status === 'occupied')

        if (!hasOccupied) {
          return { ...property, currentBillingPeriod: period }
        }

        for (const unit of property.units) {
          if (unit.status === 'occupied') {
            rolledUnitIds.push(unit.id)
          }
        }

        return rolloverProperty(property, payments, openingArrears, period, rolledAt)
      }),
    })),
    rolledUnitIds,
  }
}

function buildStarterWorkspace(input: CreateWorkspaceInput): Workspace {
  const name = input.name.trim()
  const ownerName = input.ownerName.trim()

  if (!name) {
    throw new Error('Workspace name is required.')
  }

  if (!ownerName) {
    throw new Error('Owner name is required.')
  }

  const workspaceId = createId('org')
  const propertyId = createId('prop')
  const createdUnits: Unit[] = ['101', '102', '103', '104'].map((unitNumber, index) => ({
    id: createId('unit'),
    unitNumber,
    floor: deriveFloor(unitNumber),
    type: 'Bedsitter',
    rentAmount: 12000,
    status: 'vacant',
    tenantName: null,
    tenantPhone: null,
    moveInDate: null,
    depositAmount: 0,
    waterMeterPrevious: index * 40,
    waterMeterCurrent: index * 40,
    electricityMeterPrevious: index * 100,
    electricityMeterCurrent: index * 100,
    meterPhotoVerified: false,
    meterReadingAt: null,
    arrears: 0,
    ...defaultUnitExtras(),
  }))

  const ownerEmail =
    input.ownerEmail?.trim() ||
    `${slugify(ownerName) || 'owner'}@kodiflow.app`

  return {
    id: workspaceId,
    name,
    portfolioName: name,
    ownerName,
    ownerEmail,
    phone: input.phone?.trim() || '+254 700 000 000',
    location: input.location?.trim() || 'Nairobi, Kenya',
    plan: input.plan ?? 'starter',
    createdAt: new Date().toISOString(),
    properties: [
      {
        id: propertyId,
        name: input.propertyName?.trim() || 'Main Property',
        location: input.location?.trim() || 'Nairobi, Kenya',
        address: input.location?.trim() || 'Nairobi, Kenya',
        waterRatePerCubicMeter: 150,
        electricityBillingMode: 'metered',
        electricityRatePerKwh: 28,
        fixedElectricityFee: null,
        garbageFeeMonthly: 300,
        monthlyTrends: [],
        billingCycleStartedAt: null,
        ...defaultPropertyExtras(),
        units: createdUnits,
      },
    ],
  }
}

/* ------------------------------------------------------------------ */
/* Supabase row mapping                                                */
/* ------------------------------------------------------------------ */

interface OwnerAccountRow {
  id: string
  name: string
  portfolio_name: string | null
  owner_name: string | null
  owner_email: string | null
  phone: string | null
  location: string | null
  plan: string | null
  created_at: string | null
}

interface PropertyRow {
  id: string
  owner_account_id: string
  name: string
  location: string | null
  address: string | null
  water_rate_per_cubic_meter: number | null
  electricity_billing_mode: string | null
  electricity_rate_per_kwh: number | null
  fixed_electricity_fee: number | null
  garbage_fee_monthly: number | null
  monthly_trends: unknown
  billing_cycle_started_at: string | null
  plot_or_building_no?: string | null
  street_or_road?: string | null
  area_or_estate?: string | null
  town_and_county?: string | null
  contact_phone?: string | null
  custom_recurring_charges?: unknown
  settlement_type?: string | null
  paying_bank?: string | null
  account_or_shortcode?: string | null
  late_penalty_percent?: number | null
  current_billing_period?: string | null
}

interface UnitRow {
  id: string
  property_id: string
  unit_number: string
  floor: number | null
  type: string | null
  rent_amount: number | null
  status: string | null
  tenant_name: string | null
  tenant_phone: string | null
  phone?: string | null
  move_in_date: string | null
  deposit_amount: number | null
  water_meter_previous: number | null
  water_meter_current: number | null
  electricity_meter_previous: number | null
  electricity_meter_current: number | null
  meter_photo_verified: boolean | null
  meter_reading_at: string | null
  arrears: number | null
  security_deposit_held?: number | null
  national_id?: string | null
  kra_pin?: string | null
  tenant_doc_url?: string | null
  secondary_phones?: unknown
  bank_payer_name?: string | null
  opening_balance?: number | null
}

interface PaymentRow {
  id: string
  unit_id: string
  amount: number | null
  reference: string
  method: string | null
  paid_at: string | null
  recorded_by: string | null
}

interface ExpenseRow {
  id: string
  property_id: string
  unit_id: string | null
  unit_number: string | null
  category: string | null
  description: string
  amount: number | null
  spent_at: string | null
  vendor: string | null
  receipt_attached: boolean | null
}

interface MaintenanceTicketRow {
  id: string
  property_id: string
  unit_id: string | null
  unit_code: string
  tenant_name: string | null
  category: string | null
  description: string
  photo_url: string | null
  status: string | null
  repair_cost: number | null
  created_at: string | null
  resolved_at: string | null
  acknowledged_by?: string | null
  acknowledged_at?: string | null
  staff_note?: string | null
}

interface CaretakerStaffRow {
  id: string
  building_id?: string | null
  property_id?: string | null
  full_name?: string | null
  name?: string | null
  phone: string | null
  is_active: boolean | null
  created_at: string | null
}

interface AuditLogRow {
  id: string
  property_id: string
  unit_id: string | null
  unit_code: string | null
  actor_name: string | null
  actor_role: string | null
  action_type: string | null
  summary: string
  created_at: string | null
}

const UNIT_STATUSES: UnitStatus[] = ['occupied', 'vacant', 'maintenance']
const PAYMENT_METHODS: PaymentMethod[] = ['M-Pesa', 'Bank Transfer', 'Cash']
const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'utilities',
  'repairs',
  'security',
  'management',
  'salaries',
  'garbage',
  'taxes',
  'other',
]
const BILLING_MODES: BillingMode[] = ['metered', 'fixed', 'direct_token']
const MAINTENANCE_CATEGORIES: MaintenanceCategory[] = [
  'plumbing',
  'electrical',
  'door_lock',
  'other',
]
const MAINTENANCE_STATUSES: MaintenanceStatus[] = ['open', 'in_progress', 'resolved']

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function normalizeUnitStatus(value: string | null): UnitStatus {
  return UNIT_STATUSES.includes(value as UnitStatus) ? (value as UnitStatus) : 'vacant'
}

function normalizePaymentMethod(value: string | null): PaymentMethod {
  return PAYMENT_METHODS.includes(value as PaymentMethod)
    ? (value as PaymentMethod)
    : 'M-Pesa'
}

function normalizeExpenseCategory(value: string | null): ExpenseCategory {
  return EXPENSE_CATEGORIES.includes(value as ExpenseCategory)
    ? (value as ExpenseCategory)
    : 'other'
}

function normalizeBillingMode(value: string | null): BillingMode {
  return BILLING_MODES.includes(value as BillingMode)
    ? (value as BillingMode)
    : 'metered'
}

function normalizeMaintenanceCategory(value: string | null): MaintenanceCategory {
  return MAINTENANCE_CATEGORIES.includes(value as MaintenanceCategory)
    ? (value as MaintenanceCategory)
    : 'other'
}

function normalizeMaintenanceStatus(value: string | null): MaintenanceStatus {
  return MAINTENANCE_STATUSES.includes(value as MaintenanceStatus)
    ? (value as MaintenanceStatus)
    : 'open'
}

function normalizePlan(value: string | null): WorkspacePlan {
  return value === 'pro' ? 'pro' : 'starter'
}

function normalizeMonthlyTrends(value: unknown): MonthlyTrend[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') {
      return []
    }

    const trend = entry as Record<string, unknown>

    if (typeof trend.month !== 'string') {
      return []
    }

    return [
      {
        month: trend.month,
        expected: toNumber(trend.expected),
        collected: toNumber(trend.collected),
        expenses: toNumber(trend.expenses),
      },
    ]
  })
}

function normalizeCustomCharges(value: unknown): CustomRecurringCharge[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.flatMap((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      return []
    }

    const charge = entry as Record<string, unknown>
    const label = typeof charge.label === 'string' ? charge.label.trim() : ''
    const amount = toNumber(charge.amount)

    if (!label) {
      return []
    }

    return [
      {
        id: typeof charge.id === 'string' && charge.id ? charge.id : `charge-${index}`,
        label,
        amount,
      },
    ]
  })
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

function normalizeSettlementType(value: string | null): SettlementType {
  return value === 'bank' || value === 'till' ? value : 'paybill'
}

function rowToUnit(row: UnitRow): Unit {
  return {
    id: row.id,
    unitNumber: row.unit_number,
    floor: row.floor ?? deriveFloor(row.unit_number),
    type: row.type ?? 'Bedsitter',
    rentAmount: toNumber(row.rent_amount),
    status: normalizeUnitStatus(row.status),
    tenantName: row.tenant_name,
    tenantPhone: row.tenant_phone ?? row.phone ?? null,
    moveInDate: row.move_in_date,
    depositAmount: toNumber(row.deposit_amount),
    waterMeterPrevious: toNumber(row.water_meter_previous),
    waterMeterCurrent: toNumber(row.water_meter_current),
    electricityMeterPrevious: toNumber(row.electricity_meter_previous),
    electricityMeterCurrent: toNumber(row.electricity_meter_current),
    meterPhotoVerified: Boolean(row.meter_photo_verified),
    meterReadingAt: row.meter_reading_at,
    arrears: toNumber(row.arrears),
    securityDepositHeld: toNumber(row.security_deposit_held),
    nationalId: row.national_id ?? '',
    kraPin: row.kra_pin ?? '',
    tenantDocUrl: row.tenant_doc_url ?? '',
    secondaryPhones: normalizeStringArray(row.secondary_phones),
    bankPayerName: row.bank_payer_name ?? '',
    openingBalance: toNumber(row.opening_balance),
  }
}

function rowToProperty(row: PropertyRow, units: Unit[]): Property {
  return {
    id: row.id,
    name: row.name,
    location: row.location ?? '',
    address: row.address ?? row.location ?? '',
    waterRatePerCubicMeter: toNumber(row.water_rate_per_cubic_meter, 150),
    electricityBillingMode: normalizeBillingMode(row.electricity_billing_mode),
    electricityRatePerKwh:
      row.electricity_rate_per_kwh === null ? null : toNumber(row.electricity_rate_per_kwh),
    fixedElectricityFee:
      row.fixed_electricity_fee === null ? null : toNumber(row.fixed_electricity_fee),
    garbageFeeMonthly: toNumber(row.garbage_fee_monthly),
    monthlyTrends: normalizeMonthlyTrends(row.monthly_trends),
    billingCycleStartedAt: row.billing_cycle_started_at ?? null,
    plotOrBuildingNo: row.plot_or_building_no ?? '',
    streetOrRoad: row.street_or_road ?? '',
    areaOrEstate: row.area_or_estate ?? '',
    townAndCounty: row.town_and_county ?? '',
    contactPhone: row.contact_phone ?? '',
    customRecurringCharges: normalizeCustomCharges(row.custom_recurring_charges),
    settlementType: normalizeSettlementType(row.settlement_type ?? null),
    payingBank: row.paying_bank ?? '',
    accountOrShortcode: row.account_or_shortcode ?? '',
    latePenaltyPercent: toNumber(row.late_penalty_percent),
    currentBillingPeriod: row.current_billing_period ?? currentBillingPeriod(),
    units,
  }
}

function rowToPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    unitId: row.unit_id,
    amount: toNumber(row.amount),
    reference: row.reference,
    method: normalizePaymentMethod(row.method),
    date: row.paid_at ?? new Date().toISOString(),
    recordedBy: row.recorded_by ?? '',
  }
}

function rowToExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    propertyId: row.property_id,
    unitId: row.unit_id,
    unitNumber: row.unit_number,
    category: normalizeExpenseCategory(row.category),
    description: row.description,
    amount: toNumber(row.amount),
    date: row.spent_at ?? new Date().toISOString(),
    vendor: row.vendor,
    receiptAttached: Boolean(row.receipt_attached),
  }
}

function rowToMaintenanceTicket(row: MaintenanceTicketRow): MaintenanceTicket {
  return {
    id: row.id,
    buildingId: row.property_id,
    unitId: row.unit_id ?? '',
    unitCode: row.unit_code,
    tenantName: row.tenant_name ?? 'Tenant',
    category: normalizeMaintenanceCategory(row.category),
    description: row.description,
    photoUrl: row.photo_url ?? undefined,
    status: normalizeMaintenanceStatus(row.status),
    repairCost:
      row.repair_cost === null || row.repair_cost === undefined
        ? undefined
        : toNumber(row.repair_cost),
    createdAt: row.created_at ?? new Date().toISOString(),
    resolvedAt: row.resolved_at ?? undefined,
    acknowledgedBy: row.acknowledged_by ?? undefined,
    acknowledgedAt: row.acknowledged_at ?? undefined,
    staffNote: row.staff_note ?? undefined,
  }
}

const AUDIT_ACTION_TYPES: AuditActionType[] = [
  'meter_reading',
  'repair',
  'payment',
  'sms_batch',
  'unit_update',
  'move_out',
  'caretaker',
]

function normalizeAuditActionType(value: string | null): AuditActionType {
  return AUDIT_ACTION_TYPES.includes(value as AuditActionType)
    ? (value as AuditActionType)
    : 'unit_update'
}

function rowToCaretakerStaff(row: CaretakerStaffRow): CaretakerStaff {
  return {
    id: row.id,
    buildingId: row.building_id ?? row.property_id ?? '',
    fullName: row.full_name ?? row.name ?? '',
    phone: row.phone ?? undefined,
    isActive: row.is_active ?? true,
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

function rowToAuditLog(row: AuditLogRow): AuditLogEntry {
  return {
    id: row.id,
    buildingId: row.property_id,
    unitId: row.unit_id ?? undefined,
    unitCode: row.unit_code ?? undefined,
    actorName: row.actor_name ?? 'Unknown',
    actorRole: row.actor_role === 'caretaker' ? 'caretaker' : 'landlord',
    actionType: normalizeAuditActionType(row.action_type),
    summary: row.summary,
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

function rowsToWorkspaces(
  accounts: OwnerAccountRow[],
  properties: PropertyRow[],
  units: UnitRow[],
): Workspace[] {
  const unitsByProperty = new Map<string, Unit[]>()

  for (const row of units) {
    const list = unitsByProperty.get(row.property_id) ?? []
    list.push(rowToUnit(row))
    unitsByProperty.set(row.property_id, list)
  }

  const propertiesByAccount = new Map<string, Property[]>()

  for (const row of properties) {
    const list = propertiesByAccount.get(row.owner_account_id) ?? []
    list.push(rowToProperty(row, unitsByProperty.get(row.id) ?? []))
    propertiesByAccount.set(row.owner_account_id, list)
  }

  return accounts
    .map((row) => ({
      id: row.id,
      name: row.name,
      portfolioName: row.portfolio_name ?? row.name,
      ownerName: row.owner_name ?? row.name,
      ownerEmail: row.owner_email ?? '',
      phone: row.phone ?? '',
      location: row.location ?? '',
      plan: normalizePlan(row.plan),
      createdAt: row.created_at ?? new Date().toISOString(),
      properties: propertiesByAccount.get(row.id) ?? [],
    }))
    .filter((workspace) => workspace.properties.length > 0)
}

/* ------------------------------------------------------------------ */
/* Supabase reads, seeding, and writes                                 */
/* ------------------------------------------------------------------ */

interface CloudSnapshot {
  workspaces: Workspace[]
  payments: Payment[]
  expenses: Expense[]
  maintenanceTickets?: MaintenanceTicket[]
  caretakerStaff?: CaretakerStaff[]
  caretakerError?: string
  auditLog?: AuditLogEntry[]
  tenancyAgreements?: TenancyAgreement[]
  moveOutSettlements?: MoveOutSettlement[]
  masterUtilityBills?: MasterUtilityBill[]
  propertyExpenses?: PropertyExpense[]
  unitMeterReadings?: UnitMeterReading[]
  rentalApplications?: RentalApplication[]
  billingRollovers?: BillingRollover[]
  unitPhotos?: UnitPhoto[]
}

async function fetchOwnerAccounts(
  client: SupabaseClient,
  userId: string,
): Promise<OwnerAccountRow[]> {
  const { data, error } = await client
    .from('owner_accounts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })

  if (error) {
    throw new Error(error.message)
  }

  return (data ?? []) as OwnerAccountRow[]
}

interface CaretakerStaffQueryResult {
  rows: CaretakerStaffRow[]
  loaded: boolean
  error: string | null
}

// The live schema stores the caretaker's building under building_id; older
// deployments created the same column as property_id. Query the current name
// first and fall back so saved caretakers survive a refresh on either schema.
async function fetchCaretakerStaffRows(
  client: SupabaseClient,
  buildingIds: string[],
): Promise<CaretakerStaffQueryResult> {
  if (buildingIds.length === 0) {
    return { rows: [], loaded: true, error: null }
  }

  const primary = await client
    .from('caretaker_staff')
    .select('id, building_id, full_name, phone, is_active, created_at')
    .in('building_id', buildingIds)
    .order('created_at', { ascending: true })

  if (!primary.error) {
    return {
      rows: (primary.data ?? []) as CaretakerStaffRow[],
      loaded: true,
      error: null,
    }
  }

  if (!isMissingColumnError(primary.error.message, 'building_id')) {
    return { rows: [], loaded: false, error: primary.error.message }
  }

  const fallback = await client
    .from('caretaker_staff')
    .select('id, property_id, full_name, phone, is_active, created_at')
    .in('property_id', buildingIds)
    .order('created_at', { ascending: true })

  if (fallback.error) {
    return { rows: [], loaded: false, error: fallback.error.message }
  }

  return {
    rows: (fallback.data ?? []) as CaretakerStaffRow[],
    loaded: true,
    error: null,
  }
}

async function deleteCaretakerStaffForBuildings(
  client: SupabaseClient,
  buildingIds: string[],
): Promise<{ error: { message: string } | null }> {
  const primary = await client
    .from('caretaker_staff')
    .delete()
    .in('building_id', buildingIds)

  if (!primary.error || !isMissingColumnError(primary.error.message, 'building_id')) {
    return { error: primary.error }
  }

  const fallback = await client
    .from('caretaker_staff')
    .delete()
    .in('property_id', buildingIds)

  return { error: fallback.error }
}

async function fetchCloudSnapshot(
  client: SupabaseClient,
  userId: string,
): Promise<CloudSnapshot> {
  const accounts = await fetchOwnerAccounts(client, userId)
  const accountIds = accounts.map((account) => account.id)

  if (accountIds.length === 0) {
    return { workspaces: [], payments: [], expenses: [] }
  }

  const { data: propertyData, error: propertyError } = await client
    .from('properties')
    .select('*')
    .in('owner_account_id', accountIds)
    .order('created_at', { ascending: true })

  if (propertyError) {
    throw new Error(propertyError.message)
  }

  const propertyRows = (propertyData ?? []) as PropertyRow[]
  const propertyIds = propertyRows.map((property) => property.id)
  let unitRows: UnitRow[] = []
  let paymentRows: PaymentRow[] = []
  let expenseRows: ExpenseRow[] = []
  let maintenanceRows: MaintenanceTicketRow[] = []
  let maintenanceLoaded = false
  let caretakerRows: CaretakerStaffRow[] = []
  let caretakerLoaded = false
  let caretakerError: string | null = null
  let auditRows: AuditLogRow[] = []
  let auditLoaded = false
  let tenancyRows: TenancyAgreementRow[] = []
  let tenancyLoaded = false
  let settlementRows: MoveOutSettlementRow[] = []
  let settlementsLoaded = false
  let masterBillRows: MasterUtilityBillRow[] = []
  let masterBillsLoaded = false
  let propertyExpenseRows: PropertyExpenseRow[] = []
  let propertyExpensesLoaded = false
  let meterReadingRows: UnitMeterReadingRow[] = []
  let meterReadingsLoaded = false
  let applicationRows: RentalApplicationRow[] = []
  let applicationsLoaded = false
  let rolloverRows: BillingRolloverRow[] = []
  let rolloversLoaded = false
  let photoRows: UnitPhotoRow[] = []
  let photosLoaded = false

  if (propertyIds.length > 0) {
    const [
      unitsResult,
      paymentsResult,
      expensesResult,
      maintenanceResult,
      auditResult,
      tenancyResult,
      settlementResult,
      masterBillResult,
      applicationResult,
      rolloverResult,
      unitPhotoResult,
    ] = await Promise.all([
      client.from('units').select('*').in('property_id', propertyIds).order('unit_number'),
      client.from('payments').select('*').in('property_id', propertyIds).order('paid_at'),
      client.from('expenses').select('*').in('property_id', propertyIds).order('spent_at'),
      client
        .from('maintenance_tickets')
        .select('*')
        .in('property_id', propertyIds)
        .order('created_at', { ascending: false }),
      client
        .from('activity_audit_logs')
        .select('*')
        .in('property_id', propertyIds)
        .order('created_at', { ascending: false })
        .limit(500),
      client
        .from('tenancy_agreements')
        .select('*')
        .in('property_id', propertyIds)
        .order('updated_at', { ascending: false }),
      client
        .from('move_out_settlements')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      client
        .from('master_utility_bills')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      client
        .from('rental_applications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      client
        .from('billing_rollovers')
        .select('*')
        .eq('user_id', userId)
        .order('ran_at', { ascending: false }),
      client
        .from('unit_photos')
        .select('*')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true }),
    ])

    if (unitsResult.error) {
      throw new Error(unitsResult.error.message)
    }

    if (paymentsResult.error) {
      throw new Error(paymentsResult.error.message)
    }

    if (expensesResult.error) {
      throw new Error(expensesResult.error.message)
    }

    unitRows = (unitsResult.data ?? []) as UnitRow[]
    paymentRows = (paymentsResult.data ?? []) as PaymentRow[]
    expenseRows = (expensesResult.data ?? []) as ExpenseRow[]

    // The maintenance, caretaker and audit tables ship as migrations: fall
    // back to local state until they exist.
    if (!maintenanceResult.error) {
      maintenanceRows = (maintenanceResult.data ?? []) as MaintenanceTicketRow[]
      maintenanceLoaded = true
    }

    const caretakerResult = await fetchCaretakerStaffRows(client, propertyIds)

    if (caretakerResult.loaded) {
      caretakerRows = caretakerResult.rows
      caretakerLoaded = true
    } else if (
      caretakerResult.error &&
      !isMissingTableError(caretakerResult.error)
    ) {
      caretakerError = caretakerResult.error
    }

    if (!auditResult.error) {
      auditRows = (auditResult.data ?? []) as AuditLogRow[]
      auditLoaded = true
    }

    if (!tenancyResult.error) {
      tenancyRows = (tenancyResult.data ?? []) as TenancyAgreementRow[]
      tenancyLoaded = true
    }

    if (!settlementResult.error) {
      settlementRows = (settlementResult.data ?? []) as MoveOutSettlementRow[]
      settlementsLoaded = true
    }

    if (!masterBillResult.error) {
      masterBillRows = (masterBillResult.data ?? []) as MasterUtilityBillRow[]
      masterBillsLoaded = true
    }

    if (!applicationResult.error) {
      applicationRows = (applicationResult.data ?? []) as RentalApplicationRow[]
      applicationsLoaded = true
    }

    if (!rolloverResult.error) {
      rolloverRows = (rolloverResult.data ?? []) as BillingRolloverRow[]
      rolloversLoaded = true
    }

    if (!unitPhotoResult.error) {
      photoRows = (unitPhotoResult.data ?? []) as UnitPhotoRow[]
      photosLoaded = true
    }
  }

  // Portfolio-wide expenses have no property, so this read is scoped by owner
  // instead of the building ids above.
  const { data: propertyExpenseData, error: propertyExpenseError } = await client
    .from('property_expenses')
    .select('*')
    .eq('user_id', userId)
    .order('expense_date', { ascending: false })

  if (!propertyExpenseError) {
    propertyExpenseRows = (propertyExpenseData ?? []) as PropertyExpenseRow[]
    propertyExpensesLoaded = true
  }

  const { data: meterReadingData, error: meterReadingError } = await client
    .from('unit_meter_readings')
    .select('*')
    .eq('user_id', userId)
    .order('billing_period', { ascending: false })

  if (!meterReadingError) {
    meterReadingRows = (meterReadingData ?? []) as UnitMeterReadingRow[]
    meterReadingsLoaded = true
  }

  return {
    workspaces: rowsToWorkspaces(accounts, propertyRows, unitRows),
    payments: paymentRows.map(rowToPayment),
    expenses: expenseRows.map(rowToExpense),
    maintenanceTickets: maintenanceLoaded
      ? maintenanceRows.map(rowToMaintenanceTicket)
      : undefined,
    caretakerStaff: caretakerLoaded ? caretakerRows.map(rowToCaretakerStaff) : undefined,
    caretakerError: caretakerError ?? undefined,
    auditLog: auditLoaded ? auditRows.map(rowToAuditLog) : undefined,
    tenancyAgreements: tenancyLoaded
      ? tenancyRows.map(tenancyAgreementFromRow)
      : undefined,
    moveOutSettlements: settlementsLoaded
      ? settlementRows.map(moveOutSettlementFromRow)
      : undefined,
    masterUtilityBills: masterBillsLoaded
      ? masterBillRows.map(masterUtilityBillFromRow)
      : undefined,
    propertyExpenses: propertyExpensesLoaded
      ? propertyExpenseRows.map(propertyExpenseFromRow)
      : undefined,
    unitMeterReadings: meterReadingsLoaded
      ? meterReadingRows.map(unitMeterReadingFromRow)
      : undefined,
    rentalApplications: applicationsLoaded
      ? applicationRows.map(rentalApplicationFromRow)
      : undefined,
    billingRollovers: rolloversLoaded
      ? rolloverRows.map(billingRolloverFromRow)
      : undefined,
    unitPhotos: photosLoaded ? photoRows.map(unitPhotoFromRow) : undefined,
  }
}

interface VerifiedTenantPortalEntry {
  unit: UnitRow
  property: PropertyRow
  account: OwnerAccountRow | null
  payments: PaymentRow[]
  tickets: MaintenanceTicketRow[]
}

// get_verified_tenant_portal(p_phone, p_secret) returns only the rows that
// belong to the verified tenant: their unit, its building, and that unit's
// payments and repair tickets. Accept a single entry or a list (a tenant can
// hold more than one unit) and tolerate snake_case aliases.
function parseVerifiedTenantPortal(data: unknown): VerifiedTenantPortalEntry[] {
  const entries = Array.isArray(data) ? data : data ? [data] : []
  const parsed: VerifiedTenantPortalEntry[] = []

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') {
      continue
    }

    const record = entry as Record<string, unknown>
    const unit = record.unit as UnitRow | undefined
    const property = (record.property ?? record.building) as PropertyRow | undefined

    if (
      !unit ||
      typeof unit.id !== 'string' ||
      !property ||
      typeof property.id !== 'string'
    ) {
      continue
    }

    const payments = record.payments
    const tickets =
      record.maintenance_tickets ?? record.tickets ?? record.repair_tickets

    parsed.push({
      unit,
      property,
      account: (record.owner_account ?? record.account ?? null) as OwnerAccountRow | null,
      payments: Array.isArray(payments) ? (payments as PaymentRow[]) : [],
      tickets: Array.isArray(tickets) ? (tickets as MaintenanceTicketRow[]) : [],
    })
  }

  return parsed
}

interface CaretakerPublicRow {
  id?: unknown
  full_name?: unknown
  phone?: unknown
  is_active?: unknown
  created_at?: unknown
}


/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

export function KodiProvider({ children }: { children: ReactNode }) {
  const initialBuildingIdRef = useRef<string | null>(readInitialBuildingId())
  const [activePage, setActivePage] = useState<NavView>(
    readInitialLockState() ? 'workspace' : 'showcase',
  )
  const [activeRole, setActiveRoleState] = useState<Role>(
    readInitialLockState() ? 'caretaker' : 'landlord',
  )
  const [demoMode, setDemoMode] = useState(readDemoMode)
  const [caretakerLocked, setCaretakerLocked] = useState<boolean>(readInitialLockState)
  const [caretakerPin, setCaretakerPin] = useState<string>(readStoredCaretakerPin)
  const [dashboardSection, setDashboardSectionState] = useState<DashboardSection>('overview')
  const [dashboardUnitsFocus, setDashboardUnitsFocus] = useState(false)
  const [dashboardUnitsFocusToken, setDashboardUnitsFocusToken] = useState(0)
  const [workspaces, setWorkspaces] = useState<Workspace[]>(INITIAL_WORKSPACES)
  const [payments, setPayments] = useState<Payment[]>(INITIAL_PAYMENTS)
  const [expenses, setExpenses] = useState<Expense[]>(INITIAL_EXPENSES)
  const [propertyExpenses, setPropertyExpenses] = useState<PropertyExpense[]>(() =>
    supabase ? [] : readStoredPropertyExpenses(),
  )
  const [maintenanceTickets, setMaintenanceTickets] = useState<MaintenanceTicket[]>(
    () => readStoredMaintenanceTickets() ?? INITIAL_MAINTENANCE_TICKETS,
  )
  const [tenancyAgreements, setTenancyAgreements] = useState<TenancyAgreement[]>([])
  const [moveOutSettlements, setMoveOutSettlements] = useState<MoveOutSettlement[]>(
    () => (supabase ? [] : readStoredMoveOutSettlements()),
  )
  const [masterUtilityBills, setMasterUtilityBills] = useState<MasterUtilityBill[]>([])
  const [unitPhotos, setUnitPhotos] = useState<UnitPhoto[]>(() =>
    supabase ? [] : readStoredUnitPhotos(),
  )
  const [rentalApplications, setRentalApplications] = useState<RentalApplication[]>([])
  const [billingRollovers, setBillingRollovers] = useState<BillingRollover[]>([])
  const [caretakerStaff, setCaretakerStaff] = useState<CaretakerStaff[]>([])
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([])
  const [caretakerSessionState, setCaretakerSessionState] = useState<
    (CaretakerSession & { buildingId: string }) | null
  >(null)
  const [tenantPortal, setTenantPortal] = useState<TenantPortalRequest | null>(
    readInitialTenantPortalRequest,
  )
  const [publicListing, setPublicListing] = useState<PublicListingRequest | null>(
    readInitialListingRequest,
  )
  const [verifiedTenantPhone, setVerifiedTenantPhone] = useState<string | null>(null)
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(
    readInitialReceiptId,
  )
  const [meterPhotos, setMeterPhotos] = useState<MeterPhotoMap>(readStoredMeterPhotos)
  const [unitMeterReadings, setUnitMeterReadings] = useState<UnitMeterReading[]>(
    readStoredMeterReadings,
  )
  const [openingArrears, setOpeningArrears] =
    useState<Record<string, number>>(INITIAL_OPENING_ARREARS)
  const [inspectUnitId, setInspectUnitId] = useState<string | null>(null)
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(INITIAL_WORKSPACES[0].id)
  const [activePropertyId, setActivePropertyId] = useState(
    INITIAL_WORKSPACES[0].properties[0].id,
  )
  // A caretaker session belongs to one building; switching buildings ends it.
  const caretakerSession = useMemo<CaretakerSession | null>(
    () =>
      caretakerSessionState && caretakerSessionState.buildingId === activePropertyId
        ? {
            staffId: caretakerSessionState.staffId,
            fullName: caretakerSessionState.fullName,
          }
        : null,
    [activePropertyId, caretakerSessionState],
  )
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [authResolved, setAuthResolved] = useState(!supabase)
  const [accountStatus, setAccountStatus] = useState<AccountStatus | null>(null)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>('signin')
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const accountStatusUserIdRef = useRef<string | null>(null)
  const signedInUserIdRef = useRef<string | null>(null)
  const hydratedUserIdRef = useRef<string | null>(null)
  const hydratedUserRef = useRef<User | null>(null)
  const hydratedSnapshotUserIdRef = useRef<string | null>(null)
  const restoredScreenScopeRef = useRef<string | null>(null)
  const syncRef = useRef<{ userId: string; promise: Promise<CloudSnapshot> } | null>(null)
  const liveUnitIdsRef = useRef<Set<string>>(new Set())
  const clearedPortfolioRef = useRef(false)
  const clearedUserIdRef = useRef<string | null>(null)
  const rolledPeriodsRef = useRef<Set<string>>(new Set())

  // Merge cloud rows into local state without writing back to Supabase: the
  // tenant portal uses these to restore a unit's balance and repair tracking
  // after a refresh.
  const syncMaintenanceTickets = useCallback((tickets: MaintenanceTicket[]) => {
    if (tickets.length === 0) {
      return
    }

    setMaintenanceTickets((current) => {
      const merged = new Map(current.map((ticket) => [ticket.id, ticket]))

      for (const ticket of tickets) {
        merged.set(ticket.id, ticket)
      }

      return [...merged.values()].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
    })
  }, [])

  const syncUnitPayments = useCallback((unitPayments: Payment[]) => {
    if (unitPayments.length === 0) {
      return
    }

    setPayments((current) => {
      const merged = new Map(current.map((payment) => [payment.id, payment]))
      const references = new Set(
        current
          .map((payment) => payment.reference.trim().toLowerCase())
          .filter((reference) => reference !== ''),
      )

      for (const payment of unitPayments) {
        const reference = payment.reference.trim().toLowerCase()

        // Skip the same payment arriving again under a different local id
        // (optimistic STK entry vs. the Supabase row) so balances never double.
        if (merged.has(payment.id) || (reference !== '' && references.has(reference))) {
          continue
        }

        merged.set(payment.id, payment)

        if (reference !== '') {
          references.add(reference)
        }
      }

      return [...merged.values()]
    })
  }, [])

  // Re-read the caretaker directory straight from caretaker_staff so the
  // in-memory team matches exactly what a refresh (F5) hydrates.
  const refreshCaretakerStaff = useCallback(async (): Promise<void> => {
    if (!supabase || !user) {
      return
    }

    const buildingIds = workspaces.flatMap((workspace) =>
      workspace.properties.map((property) => property.id),
    )

    if (buildingIds.length === 0) {
      return
    }

    const result = await fetchCaretakerStaffRows(supabase, buildingIds)

    if (!result.loaded) {
      if (result.error && !isMissingTableError(result.error)) {
        setSyncError(`Caretaker team could not be refreshed: ${result.error}`)
      }

      return
    }

    setCaretakerStaff(result.rows.map(rowToCaretakerStaff))
  }, [user, workspaces])

  // Branding for the signed-in owner's private workspace. Demo Mode keeps the
  // original Kamau Properties Ltd identity; a real owner is always labelled
  // with their own company/owner name from auth metadata or their buildings.
  const ownerDisplayName = useMemo(() => {
    const signedInUser = session?.user ?? user

    if (!signedInUser) {
      return 'Kamau Properties Ltd'
    }

    const metadata = signedInUser.user_metadata ?? {}
    const metadataOwnerName =
      typeof metadata.owner_name === 'string' ? metadata.owner_name.trim() : ''
    const metadataFullName =
      typeof metadata.full_name === 'string' ? metadata.full_name.trim() : ''
    const metadataName =
      typeof metadata.name === 'string' ? metadata.name.trim() : ''

    return (
      metadataOwnerName ||
      metadataFullName ||
      metadataName ||
      workspaces[0]?.ownerName ||
      signedInUser.email?.split('@')[0] ||
      'My Portfolio'
    )
  }, [session, user, workspaces])

  const emptyWorkspace = useMemo<Workspace>(
    () => ({
      id: '',
      name: 'My Portfolio',
      portfolioName: 'My Portfolio',
      ownerName: ownerDisplayName,
      ownerEmail: '',
      phone: '',
      location: '',
      plan: 'starter',
      createdAt: '',
      properties: [],
    }),
    [ownerDisplayName],
  )
  const emptyProperty = useMemo<Property>(
    () => ({
      id: '',
      name: 'No building yet',
      location: '',
      address: '',
      waterRatePerCubicMeter: 150,
      electricityBillingMode: 'metered',
      electricityRatePerKwh: 28,
      fixedElectricityFee: null,
      garbageFeeMonthly: 0,
      units: [],
      monthlyTrends: [],
      billingCycleStartedAt: null,
      ...defaultPropertyExtras(),
    }),
    [],
  )

  const activeWorkspace =
    workspaces.find((workspace) => workspace.id === activeWorkspaceId) ??
    workspaces[0] ??
    emptyWorkspace

  const activeProperty =
    activeWorkspace.properties.find((property) => property.id === activePropertyId) ??
    activeWorkspace.properties[0] ??
    emptyProperty

  const activeWorkspaceBillings = useMemo(
    () =>
      activeWorkspace.properties.map((property) =>
        buildPropertyBilling(property, payments, expenses, openingArrears),
      ),
    [activeWorkspace, payments, expenses, openingArrears],
  )

  const activePropertyBilling =
    activeWorkspaceBillings.find((billing) => billing.property.id === activeProperty.id) ??
    activeWorkspaceBillings[0] ?? {
      property: activeProperty,
      units: [],
      metrics: {
        grossExpected: 0,
        totalCollected: 0,
        totalArrears: 0,
        totalExpenses: 0,
        netOperatingIncome: 0,
        bulkKplcPaid: 0,
        tenantElecBilled: 0,
        waterRevenue: 0,
        occupiedUnits: 0,
        totalUnits: 0,
        occupancy: 0,
      },
    }

  const activeUnitBillings = activePropertyBilling.units
  const activePropertyMetrics = activePropertyBilling.metrics

  useEffect(() => {
    persistLockState(caretakerLocked)
  }, [caretakerLocked])

  useEffect(() => {
    const buildingId = initialBuildingIdRef.current

    if (!buildingId || workspaces.length === 0) {
      return
    }

    for (const workspace of workspaces) {
      if (workspace.properties.some((property) => property.id === buildingId)) {
        setActiveWorkspaceId(workspace.id)
        setActivePropertyId(buildingId)
        initialBuildingIdRef.current = null
        return
      }
    }
  }, [workspaces])

  useEffect(() => {
    persistMeterPhotos(meterPhotos)
  }, [meterPhotos])

  // Demo Mode keeps meter readings and compressed photo data URLs in
  // localStorage only. Quota failures surface as a sync warning.
  useEffect(() => {
    if (user || !authResolved) {
      return
    }

    const error = persistStoredMeterReadings(unitMeterReadings)

    if (error) {
      setSyncError(error)
    }
  }, [authResolved, unitMeterReadings, user])

  useEffect(() => {
    if (!supabase) {
      persistMoveOutSettlements(moveOutSettlements)
    }
  }, [moveOutSettlements])

  useEffect(() => {
    if (!supabase) {
      persistUnitPhotos(unitPhotos)
    }
  }, [unitPhotos])

  useEffect(() => {
    persistMaintenanceTickets(maintenanceTickets)
  }, [maintenanceTickets])

  // Demo Mode keeps property expenses strictly in localStorage: seed the
  // sample ledger once, then mirror every add, edit and delete. Waiting for
  // auth means a signed-in owner never sees the demo ledger.
  useEffect(() => {
    if (user || !authResolved) {
      return
    }

    const next = ensureDemoPropertyExpenses(propertyExpenses)
    persistPropertyExpenses(next)

    if (next !== propertyExpenses) {
      setPropertyExpenses(next)
    }
  }, [authResolved, propertyExpenses, user])

  useEffect(() => {
    if (!supabase) {
      return
    }

    const client = supabase
    let active = true

    const userChanged = (nextUser: User): boolean => {
      const currentUser = hydratedUserRef.current

      if (!currentUser || currentUser.id !== nextUser.id) {
        return true
      }

      return (
        currentUser.email !== nextUser.email ||
        currentUser.phone !== nextUser.phone ||
        JSON.stringify(currentUser.user_metadata ?? {}) !==
          JSON.stringify(nextUser.user_metadata ?? {})
      )
    }

    const applySession = (nextSession: Session | null, event: string = 'INITIAL_READ') => {
      if (!active) {
        return
      }

      const nextUser = nextSession?.user ?? null
      const nextUserId = nextUser?.id ?? null

      if (!nextUser) {
        // A stale empty read must not sign out a user whose session is already
        // hydrated; only an explicit sign-out clears the workspace.
        if (event !== 'SIGNED_OUT' && hydratedUserIdRef.current) {
          return
        }

        hydratedUserIdRef.current = null
        hydratedUserRef.current = null
        hydratedSnapshotUserIdRef.current = null
        restoredScreenScopeRef.current = null
        setSession(null)
        setUser(null)
        return
      }

      if (nextUserId === hydratedUserIdRef.current) {
        // Token rotation when Android resumes the tab: update the session
        // quietly and keep the hydrated user object so effects keyed on `user`
        // do not re-run and reset the active screen.
        setSession((current) =>
          current && current.access_token === nextSession?.access_token
            ? current
            : nextSession,
        )

        if (userChanged(nextUser)) {
          hydratedUserRef.current = nextUser
          setUser(nextUser)
        }

        return
      }

      // A genuinely different user (or the first hydration): leave Demo Mode
      // immediately so a Google sign-in lands in the isolated owner account.
      setDemoMode(false)
      persistDemoMode(false)

      // A genuinely different user (or the first hydration): let the workspace
      // effects load that user's data from scratch.
      hydratedUserIdRef.current = nextUserId
      hydratedUserRef.current = nextUser
      hydratedSnapshotUserIdRef.current = null
      restoredScreenScopeRef.current = null
      setSession(nextSession)
      setUser(nextUser)
    }

    // Resolve the persisted session before any cloud reads run so a refresh
    // (F5) never queries Supabase as an anonymous user.
    void client.auth
      .getSession()
      .then(({ data }) => {
        applySession(data.session ?? null)
      })
      .finally(() => {
        if (active) {
          setAuthResolved(true)
        }
      })

    const { data } = client.auth.onAuthStateChange((event, nextSession) => {
      applySession(nextSession, event)
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  // Landlord plan/status comes from the platform admin migration. The RPC is
  // called once per authenticated user id; a missing migration fails silently
  // and keeps the account treated as active.
  useEffect(() => {
    const currentUserId = user?.id ?? null

    if (!supabase || !currentUserId) {
      accountStatusUserIdRef.current = null
      setAccountStatus(null)
      return
    }

    if (accountStatusUserIdRef.current === currentUserId) {
      return
    }

    accountStatusUserIdRef.current = currentUserId
    const client = supabase
    let active = true

    void (async () => {
      try {
        const { data, error } = await client.rpc('get_my_account_status')

        if (!active || error || !data) {
          return
        }

        const row = (Array.isArray(data) ? data[0] : data) as {
          plan?: string | null
          status?: string | null
          max_units?: number | null
          plan_expires_at?: string | null
        } | null

        if (!row) {
          return
        }

        setAccountStatus({
          plan: row.plan ?? 'free',
          status: row.status ?? 'active',
          maxUnits: row.max_units ?? null,
          planExpiresAt: row.plan_expires_at ?? null,
        })
      } catch {
        // Migration not deployed yet: keep the account active.
      }
    })()

    return () => {
      active = false
    }
  }, [user])

  const resetToDemoData = useCallback(() => {
    liveUnitIdsRef.current = new Set()
    setWorkspaces(clearedPortfolioRef.current ? [] : INITIAL_WORKSPACES)
    setPayments(clearedPortfolioRef.current ? [] : INITIAL_PAYMENTS)
    setExpenses(clearedPortfolioRef.current ? [] : INITIAL_EXPENSES)
    setMaintenanceTickets(
      clearedPortfolioRef.current ? [] : INITIAL_MAINTENANCE_TICKETS,
    )
    setTenancyAgreements([])
    setMoveOutSettlements(
      !supabase && !clearedPortfolioRef.current ? readStoredMoveOutSettlements() : [],
    )
    setMasterUtilityBills([])
    setPropertyExpenses(readStoredPropertyExpenses())
    setUnitMeterReadings(readStoredMeterReadings())
    setUnitPhotos([])
    setRentalApplications([])
    setCaretakerStaff([])
    setAuditLog([])
    setCaretakerSessionState(null)
    setOpeningArrears(clearedPortfolioRef.current ? {} : INITIAL_OPENING_ARREARS)
    setActiveWorkspaceId(clearedPortfolioRef.current ? '' : INITIAL_WORKSPACES[0].id)
    setActivePropertyId(
      clearedPortfolioRef.current ? '' : INITIAL_WORKSPACES[0].properties[0].id,
    )
    setSyncError(null)
  }, [])

  useEffect(() => {
    const nextUserId = user?.id ?? null
    const previousUserId = signedInUserIdRef.current
    signedInUserIdRef.current = nextUserId

    if (previousUserId && !nextUserId) {
      if (clearedUserIdRef.current === previousUserId) {
        clearedPortfolioRef.current = true
      }

      // A signed-out device must not restore the previous owner's screen.
      clearRestorableScreen(previousUserId)

      // Reload the shared tenant portfolio after a sign-out instead of
      // keeping the owner snapshot or stale demo data on screen.
      resetToDemoData()
    }
  }, [user, resetToDemoData])

  const signedInUserId = user?.id ?? null

  useEffect(() => {
    if (!supabase || !signedInUserId) {
      return
    }

    if (clearedPortfolioRef.current && clearedUserIdRef.current === signedInUserId) {
      return
    }

    const userId = signedInUserId
    const pending = syncRef.current
    const promise =
      pending && pending.userId === userId ? pending.promise : fetchCloudSnapshot(supabase, userId)
    let active = true

    syncRef.current = { userId, promise }
    setIsSyncing(true)
    setSyncError(null)

    promise
      .then((snapshot) => {
        if (!active) {
          return
        }

        hydratedSnapshotUserIdRef.current = userId

        if (snapshot.workspaces.length === 0) {
          // A fresh owner has no buildings yet: keep the workspace empty so the
          // dashboard shows its own onboarding card instead of another
          // portfolio's demo data.
          liveUnitIdsRef.current = new Set()
          setWorkspaces([])
          setPayments([])
          setExpenses([])
          setMaintenanceTickets([])
          setTenancyAgreements([])
          setMoveOutSettlements([])
    setMasterUtilityBills([])
    setPropertyExpenses([])
    setUnitMeterReadings([])
    setUnitPhotos(
      !supabase && !clearedPortfolioRef.current ? readStoredUnitPhotos() : [],
    )
    setRentalApplications([])
          setBillingRollovers([])
          setCaretakerStaff([])
          setAuditLog([])
          setOpeningArrears({})
          setActiveWorkspaceId('')
          setActivePropertyId('')
          setSyncError(null)
          return
        }

        liveUnitIdsRef.current = new Set(
          snapshot.workspaces.flatMap((workspace) =>
            workspace.properties.flatMap((property) => property.units.map((unit) => unit.id)),
          ),
        )
        setWorkspaces(snapshot.workspaces)
        setPayments(snapshot.payments)
        setExpenses(snapshot.expenses)

        if (snapshot.maintenanceTickets) {
          setMaintenanceTickets(snapshot.maintenanceTickets)
        }

        if (snapshot.tenancyAgreements) {
          setTenancyAgreements(snapshot.tenancyAgreements)
        }

        if (snapshot.moveOutSettlements) {
          setMoveOutSettlements(snapshot.moveOutSettlements)
        }

        if (snapshot.masterUtilityBills) {
          setMasterUtilityBills(snapshot.masterUtilityBills)
        }

        if (snapshot.propertyExpenses) {
          setPropertyExpenses(snapshot.propertyExpenses)
        }

        // Meter readings are owner-scoped: a signed-in owner must never keep
        // the demo ledger when the table is missing or empty.
        setUnitMeterReadings(snapshot.unitMeterReadings ?? [])

        if (snapshot.rentalApplications) {
          setRentalApplications(snapshot.rentalApplications)
        }

        if (snapshot.billingRollovers) {
          setBillingRollovers(snapshot.billingRollovers)
        }

        if (snapshot.caretakerStaff) {
          setCaretakerStaff(snapshot.caretakerStaff)
        }

        if (snapshot.auditLog) {
          setAuditLog(snapshot.auditLog)
        }

        if (snapshot.caretakerError) {
          setSyncError(`Caretaker team could not be loaded: ${snapshot.caretakerError}`)
        }

        setOpeningArrears({})
        setActiveWorkspaceId((currentId) =>
          snapshot.workspaces.some((workspace) => workspace.id === currentId)
            ? currentId
            : snapshot.workspaces[0].id,
        )
        setActivePropertyId((currentId) =>
          snapshot.workspaces.some((workspace) =>
            workspace.properties.some((property) => property.id === currentId),
          )
            ? currentId
            : (snapshot.workspaces[0].properties[0]?.id ?? ''),
        )
      })
      .catch((error: unknown) => {
        if (!active) {
          return
        }

        setSyncError(
          `Cloud sync unavailable: ${
            error instanceof Error ? error.message : 'unknown error'
          }. Showing demo data.`,
        )
      })
      .finally(() => {
        if (syncRef.current?.promise === promise) {
          syncRef.current = null
        }

        if (active) {
          setIsSyncing(false)
        }
      })

    return () => {
      active = false
    }
  }, [signedInUserId])

  // Android can discard the tab while the camera/gallery picker is open. Keep a
  // tiny snapshot of the current screen in sessionStorage (scoped per user) so
  // the app comes back where it left off instead of on the showcase page.
  useEffect(() => {
    if (!authResolved || tenantPortal || publicListing || caretakerLocked) {
      return
    }

    const scope = user?.id ?? 'demo'

    if (restoredScreenScopeRef.current === scope) {
      return
    }

    if (user && hydratedSnapshotUserIdRef.current !== user.id) {
      return
    }

    restoredScreenScopeRef.current = scope

    if (workspaces.length === 0) {
      return
    }

    const saved = readRestorableScreen(scope)

    if (!saved) {
      return
    }

    setActivePage(saved.page)
    setDashboardSectionState(saved.activeTab)
    setDashboardUnitsFocus(saved.unitsFocus)

    if (!saved.unitId || saved.modal !== 'unit') {
      return
    }

    const unitExists = workspaces.some((workspace) =>
      workspace.properties.some((property) =>
        property.units.some((unit) => unit.id === saved.unitId),
      ),
    )

    if (unitExists) {
      setInspectUnitId(saved.unitId)
    }
  }, [authResolved, caretakerLocked, publicListing, tenantPortal, user, workspaces])

  useEffect(() => {
    if (tenantPortal || publicListing || caretakerLocked) {
      return
    }

    const scope = user?.id ?? 'demo'

    if (restoredScreenScopeRef.current !== scope) {
      return
    }

    persistRestorableScreen(scope, {
      page: activePage,
      activeTab: dashboardSection,
      unitsFocus: dashboardUnitsFocus,
      unitId: inspectUnitId,
      modal: inspectUnitId ? 'unit' : null,
    })
  }, [
    activePage,
    caretakerLocked,
    dashboardSection,
    dashboardUnitsFocus,
    inspectUnitId,
    publicListing,
    tenantPortal,
    user?.id,
  ])

  // Caretaker field links have no owner session. Load only the public
  // directory (names, phones, active flag) for the active building: the PIN
  // is verified server-side by verify_caretaker_pin and never read here.
  useEffect(() => {
    if (!supabase || !activePropertyId || user || !caretakerLocked) {
      return
    }

    const client = supabase
    const buildingId = activePropertyId
    let active = true

    void client
      .rpc('get_building_caretakers_public', { p_building_id: buildingId })
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) {
          return
        }

        const staff = (data as CaretakerPublicRow[])
          .map((row) => ({
            id: typeof row.id === 'string' ? row.id : '',
            buildingId,
            fullName: sanitizeText(
              typeof row.full_name === 'string' ? row.full_name : 'Caretaker',
              80,
            ),
            phone: typeof row.phone === 'string' ? row.phone : undefined,
            isActive: row.is_active !== false,
            createdAt: typeof row.created_at === 'string' ? row.created_at : '',
          }))
          .filter((entry) => entry.id.length > 0 && entry.isActive)

        setCaretakerStaff(staff)
      })

    return () => {
      active = false
    }
  }, [activePropertyId, caretakerLocked, user])

  useEffect(() => {
    const thisPeriod = currentBillingPeriod()
    const rolledAt = new Date().toISOString()
    const initialised: Property[] = []
    const rolled: Property[] = []

    for (const workspace of workspaces) {
      for (const property of workspace.properties) {
        if (!property.currentBillingPeriod) {
          initialised.push({ ...property, currentBillingPeriod: thisPeriod })
          continue
        }

        if (property.currentBillingPeriod >= thisPeriod) {
          continue
        }

        const key = `${property.id}:${property.currentBillingPeriod}`

        if (rolledPeriodsRef.current.has(key)) {
          continue
        }

        rolledPeriodsRef.current.add(key)
        const hasOccupied = property.units.some((unit) => unit.status === 'occupied')
        rolled.push(
          hasOccupied
            ? rolloverProperty(property, payments, openingArrears, thisPeriod, rolledAt)
            : { ...property, currentBillingPeriod: thisPeriod },
        )
      }
    }

    if (initialised.length === 0 && rolled.length === 0) {
      return
    }

    const replacements = new Map<string, Property>()

    for (const property of [...initialised, ...rolled]) {
      replacements.set(property.id, property)
    }

    setWorkspaces((current) =>
      current.map((workspace) => ({
        ...workspace,
        properties: workspace.properties.map(
          (property) => replacements.get(property.id) ?? property,
        ),
      })),
    )

    if (rolled.length > 0) {
      const rolledUnitIds = new Set(
        rolled.flatMap((property) =>
          property.units
            .filter((unit) => unit.status === 'occupied')
            .map((unit) => unit.id),
        ),
      )

      setOpeningArrears((current) => {
        const next = { ...current }
        let changed = false

        for (const unitId of rolledUnitIds) {
          if (unitId in next) {
            delete next[unitId]
            changed = true
          }
        }

        return changed ? next : current
      })
    }

    if (!supabase || !user || rolled.length === 0) {
      return
    }

    const client = supabase

    void (async () => {
      for (const property of rolled) {
        const { error: propertyError } = await client
          .from('properties')
          .update({
            current_billing_period: property.currentBillingPeriod,
            billing_cycle_started_at: property.billingCycleStartedAt,
          })
          .eq('id', property.id)

        if (propertyError) {
          setSyncError(
            `Automatic billing rollover could not be saved: ${propertyError.message}`,
          )
          continue
        }

        for (const unit of property.units) {
          if (unit.status !== 'occupied') {
            continue
          }

          const { error: unitError } = await client
            .from('units')
            .update({
              arrears: unit.arrears,
              opening_balance: unit.openingBalance,
              water_meter_previous: unit.waterMeterPrevious,
              electricity_meter_previous: unit.electricityMeterPrevious,
              amount_paid: 0,
            })
            .eq('id', unit.id)

          if (unitError) {
            setSyncError(
              `Automatic billing rollover could not be applied to unit ${unit.unitNumber}: ${unitError.message}`,
            )
          }
        }
      }
    })()
  }, [openingArrears, payments, user, workspaces])

  const setDashboardSection = useCallback((section: DashboardSection) => {
    setDashboardSectionState(section)
    setDashboardUnitsFocus(false)
  }, [])

  const focusDashboardUnits = useCallback(() => {
    setDashboardSectionState('overview')
    setDashboardUnitsFocus(true)
    setDashboardUnitsFocusToken((token) => token + 1)
  }, [])

  const setActiveRole = useCallback(
    (role: Role) => {
      if (caretakerLocked) {
        return
      }

      setActiveRoleState(role)
    },
    [caretakerLocked],
  )

  const lockToCaretakerMode = useCallback(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.delete('mode')
      url.searchParams.delete('building')

      if (activePropertyId) {
        url.searchParams.set('caretaker', activePropertyId)
      }

      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    }

    setCaretakerLocked(true)
    setActiveRoleState('caretaker')
    setActivePage('workspace')
  }, [activePropertyId])

  const unlockLandlordAccess = useCallback(
    (pin: string): boolean => {
      if (normalizePin(pin) !== caretakerPin) {
        return false
      }

      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href)

        if (
          url.searchParams.has('mode') ||
          url.searchParams.has('building') ||
          url.searchParams.has('caretaker')
        ) {
          url.searchParams.delete('mode')
          url.searchParams.delete('building')
          url.searchParams.delete('caretaker')
          window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
        }
      }

      setCaretakerLocked(false)
      setActiveRoleState('landlord')
      setActivePage('workspace')
      return true
    },
    [caretakerPin],
  )

  const updateCaretakerPin = useCallback((pin: string) => {
    const normalized = normalizePin(pin)

    if (!normalized) {
      throw new Error('The caretaker PIN must be exactly 4 digits.')
    }

    setCaretakerPin(normalized)
    persistCaretakerPin(normalized)
  }, [])

  const logAudit = useCallback(
    (input: LogAuditInput): AuditLogEntry => {
      const entry: AuditLogEntry = {
        id: createUuid(),
        buildingId: input.buildingId ?? activeProperty.id,
        unitId: input.unitId,
        unitCode: input.unitCode,
        actorName:
          input.actorName ??
          caretakerSession?.fullName ??
          (caretakerLocked ? 'Caretaker' : activeWorkspace.ownerName),
        actorRole:
          input.actorRole ??
          (caretakerSession || caretakerLocked ? 'caretaker' : 'landlord'),
        actionType: input.actionType,
        summary: input.summary,
        createdAt: new Date().toISOString(),
      }

      setAuditLog((current) => [entry, ...current].slice(0, 500))

      if (supabase && user) {
        const client = supabase
        const userId = user.id

        void (async () => {
          const { error } = await client.from('activity_audit_logs').insert({
            id: entry.id,
            user_id: userId,
            property_id: entry.buildingId,
            unit_id: entry.unitId ?? null,
            unit_code: entry.unitCode ?? null,
            actor_name: entry.actorName,
            actor_role: entry.actorRole,
            action_type: entry.actionType,
            summary: entry.summary,
            created_at: entry.createdAt,
          })

          if (error && !isMissingTableError(error.message)) {
            setSyncError(`Audit entry could not be saved: ${error.message}`)
          }
        })()
      }

      return entry
    },
    [
      activeProperty.id,
      activeWorkspace.ownerName,
      caretakerLocked,
      caretakerSession,
      user,
    ],
  )

  const addCaretakerStaff = useCallback(
    (input: AddCaretakerStaffInput): CaretakerStaff => {
      const fullName = sanitizeText(input.fullName, 80)
      const accessPin = normalizePin(input.accessPin)

      if (!fullName) {
        throw new Error('Caretaker name is required.')
      }

      if (!accessPin) {
        throw new Error('The caretaker PIN must be exactly 4 digits.')
      }

      if (!activeProperty.id) {
        throw new Error('Select a building before adding a caretaker.')
      }

      // The PIN is sent once to Supabase and never kept in app state.
      const staff: CaretakerStaff = {
        id: createUuid(),
        buildingId: activeProperty.id,
        fullName,
        phone: input.phone?.trim() || undefined,
        isActive: true,
        createdAt: new Date().toISOString(),
      }

      setCaretakerStaff((current) => [...current, staff])

      if (supabase && user) {
        const client = supabase

        void (async () => {
          // The PIN is bcrypt-hashed inside the database function; it is
          // never written to the caretaker_staff row from the client.
          const { data, error } = await client.rpc('upsert_caretaker_staff_hashed', {
            p_building_id: staff.buildingId,
            p_full_name: staff.fullName,
            p_phone: staff.phone ?? null,
            p_pin: accessPin,
          })

          if (error) {
            setCaretakerStaff((current) => current.filter((entry) => entry.id !== staff.id))
            setSyncError(`Caretaker could not be saved: ${error.message}`)
            return
          }

          // The server owns the caretaker row id: reconcile the optimistic
          // entry so later PIN resets target the saved staff record.
          const savedRow = ((Array.isArray(data) ? data[0] : data) ?? null) as
            | Record<string, unknown>
            | null
          const savedId =
            savedRow && typeof savedRow.id === 'string' ? savedRow.id : null
          const savedStaff: CaretakerStaff = {
            id: savedId ?? staff.id,
            buildingId: staff.buildingId,
            fullName:
              savedRow && typeof savedRow.full_name === 'string'
                ? savedRow.full_name
                : staff.fullName,
            phone:
              savedRow && typeof savedRow.phone === 'string'
                ? savedRow.phone
                : staff.phone,
            isActive:
              savedRow && typeof savedRow.is_active === 'boolean'
                ? savedRow.is_active
                : true,
            createdAt:
              savedRow && typeof savedRow.created_at === 'string'
                ? savedRow.created_at
                : staff.createdAt,
          }

          setCaretakerStaff((current) => [
            ...current.filter(
              (entry) => entry.id !== staff.id && entry.id !== savedStaff.id,
            ),
            savedStaff,
          ])

          // Hydrate from caretaker_staff so the team list before and after a
          // refresh is identical.
          await refreshCaretakerStaff()
        })()
      }

      logAudit({
        buildingId: staff.buildingId,
        actionType: 'caretaker',
        summary: `Caretaker ${staff.fullName} added to the team.`,
      })

      return staff
    },
    [activeProperty.id, logAudit, refreshCaretakerStaff, user],
  )

  const setCaretakerStaffActive = useCallback(
    (staffId: string, isActive: boolean) => {
      const target = caretakerStaff.find((entry) => entry.id === staffId)

      if (!target) {
        return
      }

      setCaretakerStaff((current) =>
        current.map((entry) => (entry.id === staffId ? { ...entry, isActive } : entry)),
      )

      if (caretakerSession?.staffId === staffId && !isActive) {
        setCaretakerSessionState(null)
      }

      if (supabase && user) {
        const client = supabase

        void (async () => {
          const { error } = await client
            .from('caretaker_staff')
            .update({ is_active: isActive })
            .eq('id', staffId)

          if (error && !isMissingTableError(error.message)) {
            setCaretakerStaff((current) =>
              current.map((entry) =>
                entry.id === staffId ? { ...entry, isActive: target.isActive } : entry,
              ),
            )
            setSyncError(`Caretaker could not be updated: ${error.message}`)
          }
        })()
      }

      logAudit({
        buildingId: target.buildingId,
        actionType: 'caretaker',
        summary: `Caretaker ${target.fullName} ${isActive ? 'reactivated' : 'deactivated'}.`,
      })
    },
    [caretakerSession?.staffId, caretakerStaff, logAudit, user],
  )

  const resetCaretakerPin = useCallback(
    async (staffId: string, newPin: string) => {
      const normalized = normalizePin(newPin)

      if (!normalized) {
        throw new Error('The caretaker PIN must be exactly 4 digits.')
      }

      const target = caretakerStaff.find((entry) => entry.id === staffId)

      if (!target) {
        throw new Error('Caretaker not found in this building.')
      }

      if (!supabase) {
        throw new Error('Cloud sync is not configured. Add Supabase environment variables.')
      }

      if (!user) {
        throw new Error('Sign in to your owner account before resetting a caretaker PIN.')
      }

      const { error } = await supabase.rpc('reset_caretaker_pin', {
        p_staff_id: staffId,
        p_new_pin: normalized,
      })

      if (error) {
        throw new Error(error.message)
      }

      logAudit({
        buildingId: target.buildingId,
        actionType: 'caretaker',
        summary: `Caretaker ${target.fullName} PIN reset. Share the new PIN privately.`,
      })
    },
    [caretakerStaff, logAudit, user],
  )

  const startCaretakerSession = useCallback(
    async (staffId: string | null, pin: string): Promise<boolean> => {
      const normalized = normalizePin(pin)

      if (!normalized) {
        return false
      }

      const activeStaff = caretakerStaff.filter(
        (entry) => entry.buildingId === activeProperty.id && entry.isActive,
      )

      if (activeStaff.length > 0) {
        const staff = staffId
          ? activeStaff.find((entry) => entry.id === staffId)
          : null

        if (!staff) {
          return false
        }

        if (supabase) {
          // PINs live only in the database: compare them server-side.
          const { data, error } = await supabase.rpc('verify_caretaker_pin', {
            p_building_id: activeProperty.id,
            p_staff_id: staff.id,
            p_pin: normalized,
          })

          if (error) {
            setSyncError(`Caretaker PIN could not be verified: ${error.message}`)
            return false
          }

          const verified =
            data === true ||
            (data !== null &&
              typeof data === 'object' &&
              (data as { verified?: unknown }).verified === true)

          if (!verified) {
            return false
          }
        } else if (normalized !== caretakerPin) {
          // Demo mode keeps no staff PINs in memory, so only the landlord PIN
          // can unlock field mode.
          return false
        }

        setCaretakerSessionState({
          staffId: staff.id,
          fullName: staff.fullName,
          buildingId: activeProperty.id,
        })
        return true
      }

      if (normalized !== caretakerPin) {
        return false
      }

      setCaretakerSessionState({
        staffId: null,
        fullName: 'Caretaker',
        buildingId: activeProperty.id,
      })
      return true
    },
    [activeProperty.id, caretakerPin, caretakerStaff],
  )

  const endCaretakerSession = useCallback(() => {
    setCaretakerSessionState(null)
  }, [])

  const openAuthModal = useCallback((mode: AuthMode = 'signin') => {
    setAuthMode(mode)
    setIsAuthModalOpen(true)
  }, [])

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false)
  }, [])

  const enterDemoMode = useCallback(() => {
    if (!user) {
      setDemoMode(true)
      persistDemoMode(true)
    }

    setActivePage('workspace')
    setActiveRoleState('landlord')
    setIsAuthModalOpen(false)
    updateUrlParams((params) => {
      params.delete('home')
      params.delete('welcome')
    })
  }, [user])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Cloud sign-in is not configured. Add Supabase environment variables.')
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) {
      throw new Error(error.message)
    }
  }, [])

  const signUp = useCallback(
    async (ownerName: string, email: string, password: string): Promise<boolean> => {
      if (!supabase) {
        throw new Error('Cloud sign-up is not configured. Add Supabase environment variables.')
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            owner_name: ownerName.trim(),
          },
        },
      })

      if (error) {
        throw new Error(error.message)
      }

      return Boolean(data.session)
    },
    [],
  )

  const signOut = useCallback(async () => {
    if (!supabase) {
      return
    }

    const { error } = await supabase.auth.signOut()

    if (error) {
      setSyncError(error.message)
    }
  }, [])

  const inspectUnit = useCallback((unitId: string) => {
    setInspectUnitId(unitId)
  }, [])

  const clearInspectUnit = useCallback(() => {
    setInspectUnitId(null)
  }, [])

  const selectWorkspace = useCallback(
    (workspaceId: string) => {
      const workspace = workspaces.find((candidate) => candidate.id === workspaceId)

      if (!workspace) {
        return
      }

      setActiveWorkspaceId(workspace.id)
      setActivePropertyId(workspace.properties[0]?.id ?? '')
    },
    [workspaces],
  )

  const selectProperty = useCallback(
    (propertyId: string) => {
      for (const workspace of workspaces) {
        if (workspace.properties.some((property) => property.id === propertyId)) {
          setActiveWorkspaceId(workspace.id)
          setActivePropertyId(propertyId)
          return
        }
      }
    },
    [workspaces],
  )

  const getUnitBilling = useCallback(
    (unitId: string) => activeUnitBillings.find((billing) => billing.unit.id === unitId),
    [activeUnitBillings],
  )

  const getUnitBillingFor = useCallback(
    (unitId: string): UnitBilling | undefined => {
      for (const workspace of workspaces) {
        for (const property of workspace.properties) {
          const unit = property.units.find((candidate) => candidate.id === unitId)

          if (unit) {
            return buildUnitBilling(unit, property, payments, openingArrears)
          }
        }
      }

      return undefined
    },
    [openingArrears, payments, workspaces],
  )

  const openTenantPortal = useCallback((request: TenantPortalRequest = {}) => {
    setSyncError(null)
    setTenantPortal(request)
    updateUrlParams((params) => {
      params.delete('receipt')
      params.delete('tenant')

      if (request.unitId) {
        params.set('pay', request.unitId)
      } else {
        params.delete('pay')
      }

      // Never keep a phone number in the URL: it is only a prefill hint and
      // must not be treated as proof of identity after a refresh.
      params.delete('phone')

      if (!request.unitId) {
        params.set('tenant', '1')
      }
    })
  }, [])

  const closeTenantPortal = useCallback(() => {
    setSyncError(null)
    setTenantPortal(null)
    updateUrlParams((params) => {
      params.delete('pay')
      params.delete('tenant')
      params.delete('phone')
    })
  }, [])

  const closePublicListing = useCallback(() => {
    setPublicListing(null)
    updateUrlParams((params) => {
      params.delete('listings')
      params.delete('owner')
      params.delete('unit')
    })
  }, [])

  const openPublicListing = useCallback((request: PublicListingRequest = {}) => {
    setPublicListing(request)
    updateUrlParams((params) => {
      params.set('listings', '1')
      params.delete('tenant')
      params.delete('pay')
      params.delete('phone')

      if (request.ownerId) {
        params.set('owner', request.ownerId)
      } else {
        params.delete('owner')
      }

      if (request.unitId) {
        params.set('unit', request.unitId)
      } else {
        params.delete('unit')
      }
    })
  }, [])

  // Signed-out tenants never read the portfolio directly. Their unit,
  // building, payments, and repair tickets come from one server-side scoped
  // RPC that re-checks the phone + secret pair.
  const loadVerifiedTenantPortal = useCallback(
    async (phone: string, secret: string) => {
      if (!supabase) {
        throw new Error(
          'Cloud sign-in is not configured. Add Supabase environment variables.',
        )
      }

      const normalized = normalizeKenyanPhone(phone)

      if (!normalized || !isValidKenyanPhone(normalized)) {
        throw new Error('Enter a valid Kenyan phone number: 07…, 01…, or +254…')
      }

      if (secret.length < 4) {
        throw new Error('Your PIN or password must be at least 4 characters.')
      }

      const { data, error } = await supabase.rpc('get_verified_tenant_portal', {
        p_phone: normalized,
        p_secret: secret,
      })

      if (error) {
        throw new Error(error.message)
      }

      const entries = parseVerifiedTenantPortal(data)

      if (entries.length === 0) {
        throw new Error('No unit was found for this tenant account.')
      }

      const properties = new Map<string, Property>()
      const workspaceMeta = new Map<
        string,
        { accountId: string; account: OwnerAccountRow | null }
      >()
      const scopedPayments = new Map<string, Payment>()
      const scopedTickets = new Map<string, MaintenanceTicket>()

      for (const entry of entries) {
        const unit = rowToUnit(entry.unit)
        const existing = properties.get(entry.property.id)

        properties.set(
          entry.property.id,
          existing
            ? { ...existing, units: [...existing.units, unit] }
            : rowToProperty(entry.property, [unit]),
        )

        if (!workspaceMeta.has(entry.property.id)) {
          workspaceMeta.set(entry.property.id, {
            accountId: entry.property.owner_account_id || entry.property.id,
            account: entry.account,
          })
        }

        for (const row of entry.payments) {
          const payment = rowToPayment(row)
          scopedPayments.set(payment.id, payment)
        }

        for (const row of entry.tickets) {
          const ticket = rowToMaintenanceTicket(row)
          scopedTickets.set(ticket.id, ticket)
        }
      }

      const scopedWorkspaces = new Map<string, Workspace>()

      for (const property of properties.values()) {
        const meta = workspaceMeta.get(property.id)
        const accountId = meta?.accountId ?? property.id
        const account = meta?.account ?? null
        const existing = scopedWorkspaces.get(accountId)

        if (existing) {
          existing.properties.push(property)
          continue
        }

        scopedWorkspaces.set(accountId, {
          id: accountId,
          name: account?.name ?? property.name,
          portfolioName: account?.portfolio_name ?? property.name,
          ownerName: account?.owner_name ?? '',
          ownerEmail: account?.owner_email ?? '',
          phone: account?.phone ?? '',
          location: account?.location ?? property.location ?? '',
          plan: normalizePlan(account?.plan ?? null),
          createdAt: account?.created_at ?? new Date().toISOString(),
          properties: [property],
        })
      }

      const nextWorkspaces = [...scopedWorkspaces.values()]

      setWorkspaces(nextWorkspaces)
      setPayments([...scopedPayments.values()])

      if (scopedTickets.size > 0) {
        syncMaintenanceTickets([...scopedTickets.values()])
      }

      setOpeningArrears({})
      setActiveWorkspaceId(nextWorkspaces[0].id)
      setActivePropertyId(nextWorkspaces[0].properties[0]?.id ?? '')
      setVerifiedTenantPhone(normalized)
      setSyncError(null)
    },
    [syncMaintenanceTickets],
  )

  const clearVerifiedTenantPortal = useCallback(() => {
    setVerifiedTenantPhone(null)
    setPayments([])
    setInspectUnitId(null)

    if (!user) {
      // Nothing owner-side is loaded: return to the pristine demo state so a
      // shared device does not keep the previous tenant's scoped data.
      resetToDemoData()
    }
  }, [resetToDemoData, user])

  const getTenancyAgreement = useCallback(
    (unitId: string) =>
      tenancyAgreements.find((agreement) => agreement.unitId === unitId),
    [tenancyAgreements],
  )

  const loadTenancyAgreement = useCallback(
    async (unitId: string): Promise<TenancyAgreement | null> => {
      const local =
        tenancyAgreements.find((agreement) => agreement.unitId === unitId) ?? null

      if (!supabase || !user) {
        return local
      }

      const { data, error } = await supabase
        .from('tenancy_agreements')
        .select('*')
        .eq('unit_id', unitId)
        .maybeSingle()

      if (error) {
        throw new Error(error.message)
      }

      if (!data) {
        return local
      }

      const agreement = tenancyAgreementFromRow(data as TenancyAgreementRow)

      setTenancyAgreements((current) => [
        ...current.filter((entry) => entry.unitId !== unitId),
        agreement,
      ])

      return agreement
    },
    [tenancyAgreements, user],
  )

  const saveTenancyAgreement = useCallback(
    async (input: SaveTenancyAgreementInput): Promise<TenancyAgreement> => {
      const unit = findUnit(workspaces, input.unitId)

      if (!unit) {
        throw new Error('Unit not found.')
      }

      const property = findProperty(workspaces, input.unitId)
      const workspace = workspaces.find((entry) =>
        entry.properties.some((candidate) => candidate.id === property?.id),
      )
      const existing = tenancyAgreements.find(
        (agreement) => agreement.unitId === input.unitId,
      )
      const now = new Date().toISOString()
      const keepsSignature = existing?.status === 'signed'
      const next: TenancyAgreement = {
        id: existing?.id ?? createUuid(),
        unitId: unit.id,
        propertyId: property?.id ?? activeProperty.id,
        userId: user?.id ?? existing?.userId ?? null,
        propertyName: property?.name ?? activeProperty.name,
        unitLabel: unit.unitNumber,
        landlordName: workspace?.ownerName || activeWorkspace.ownerName,
        tenantName: unit.tenantName ?? existing?.tenantName ?? '',
        tenantPhone: unit.tenantPhone ?? existing?.tenantPhone ?? '',
        leaseStartDate: input.leaseStartDate,
        leaseType: input.leaseType,
        noticePeriodDays: Math.max(0, Math.round(input.noticePeriodDays)),
        monthlyRent: Math.max(0, input.monthlyRent),
        securityDeposit: Math.max(0, input.securityDeposit),
        waterTerms: input.waterTerms.trim(),
        electricityTerms: input.electricityTerms.trim(),
        garbageTerms: input.garbageTerms.trim(),
        clauses: input.clauses.map((clause) => clause.trim()).filter(Boolean),
        checklist: input.checklist,
        openingWaterReading: Math.max(0, input.openingWaterReading),
        openingElectricityReading: Math.max(0, input.openingElectricityReading),
        status: keepsSignature ? 'signed' : 'pending_signature',
        signatureName: keepsSignature ? (existing?.signatureName ?? null) : null,
        tenantIdNumber: keepsSignature ? (existing?.tenantIdNumber ?? null) : null,
        signedAt: keepsSignature ? (existing?.signedAt ?? null) : null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
      let saved = next

      if (supabase && user) {
        const { data, error } = await supabase
          .from('tenancy_agreements')
          .upsert(
            {
              id: next.id,
              user_id: user.id,
              property_id: next.propertyId || null,
              unit_id: next.unitId,
              property_name: next.propertyName,
              unit_label: next.unitLabel,
              landlord_name: next.landlordName,
              tenant_name: next.tenantName,
              tenant_phone: next.tenantPhone,
              lease_start_date: next.leaseStartDate || null,
              lease_type: next.leaseType,
              notice_period_days: next.noticePeriodDays,
              monthly_rent: next.monthlyRent,
              security_deposit: next.securityDeposit,
              water_terms: next.waterTerms,
              electricity_terms: next.electricityTerms,
              garbage_terms: next.garbageTerms,
              clauses: next.clauses,
              checklist: next.checklist,
              opening_water_reading: next.openingWaterReading,
              opening_electricity_reading: next.openingElectricityReading,
              status: next.status,
              signature_name: next.signatureName,
              tenant_id_number: next.tenantIdNumber,
              signed_at: next.signedAt,
            },
            { onConflict: 'unit_id' },
          )
          .select('*')
          .maybeSingle()

        if (error) {
          throw new Error(`Tenancy agreement could not be saved: ${error.message}`)
        }

        if (data) {
          saved = tenancyAgreementFromRow(data as TenancyAgreementRow)
        }
      }

      setTenancyAgreements((current) => [
        ...current.filter((agreement) => agreement.unitId !== saved.unitId),
        saved,
      ])

      logAudit({
        buildingId: saved.propertyId || activeProperty.id,
        unitId: saved.unitId,
        unitCode: saved.unitLabel,
        actionType: 'unit_update',
        summary:
          saved.status === 'signed'
            ? `Tenancy agreement for Unit ${saved.unitLabel} updated; the tenant signature was preserved.`
            : `Tenancy agreement for Unit ${saved.unitLabel} saved and sent to the tenant for signature.`,
      })

      return saved
    },
    [
      activeProperty.id,
      activeProperty.name,
      activeWorkspace.ownerName,
      logAudit,
      tenancyAgreements,
      user,
      workspaces,
    ],
  )

  const getMoveOutSettlement = useCallback(
    (unitId: string) =>
      [...moveOutSettlements]
        .filter((settlement) => settlement.unitId === unitId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0],
    [moveOutSettlements],
  )

  const saveMoveOutSettlement = useCallback(
    async (input: SaveMoveOutSettlementInput): Promise<MoveOutSettlement> => {
      const unit = findUnit(workspaces, input.unitId)

      if (!unit) {
        throw new Error('Unit not found.')
      }

      const property = findProperty(workspaces, input.unitId)
      const existing = moveOutSettlements.find((settlement) =>
        input.id ? settlement.id === input.id : settlement.unitId === input.unitId,
      )

      if (existing?.status === 'completed') {
        throw new Error(
          'This move-out settlement is completed and can no longer be edited.',
        )
      }

      const now = new Date().toISOString()
      const nonNegative = (value: number): number =>
        Number.isFinite(value) ? Math.max(0, roundMoney(value)) : 0
      const securityDeposit = nonNegative(input.securityDeposit)
      const arrearsDeduction = nonNegative(input.arrearsDeduction)
      const utilityDeduction = nonNegative(input.utilityDeduction)
      const damageDeduction = nonNegative(input.damageDeduction)
      const cleaningDeduction = nonNegative(input.cleaningDeduction)
      const totalDeductions = roundMoney(
        arrearsDeduction + utilityDeduction + damageDeduction + cleaningDeduction,
      )
      const netRefund = roundMoney(securityDeposit - totalDeductions)
      const tenantName = input.tenantName.trim() || unit.tenantName || ''

      if (!tenantName) {
        throw new Error('The tenant name is required for a move-out settlement.')
      }

      const next: MoveOutSettlement = {
        id: existing?.id ?? createUuid(),
        unitId: unit.id,
        userId: user?.id ?? existing?.userId ?? null,
        agreementId: input.agreementId ?? existing?.agreementId ?? null,
        propertyName: property?.name ?? activeProperty.name,
        unitLabel: unit.unitNumber,
        tenantName,
        tenantPhone: input.tenantPhone.trim(),
        moveOutDate: input.moveOutDate || now.slice(0, 10),
        securityDeposit,
        openingWaterReading: nonNegative(input.openingWaterReading),
        closingWaterReading: nonNegative(input.closingWaterReading),
        openingKplcReading: nonNegative(input.openingKplcReading),
        closingKplcReading: nonNegative(input.closingKplcReading),
        arrearsDeduction,
        utilityDeduction,
        damageDeduction,
        cleaningDeduction,
        deductionNotes: input.deductionNotes.trim(),
        totalDeductions,
        netRefund,
        checklist: input.checklist,
        status: input.status === 'finalized' ? 'finalized' : 'draft',
        sentToTenantAt: input.status === 'finalized' ? now : null,
        tenantAcknowledgedAt: null,
        tenantAcknowledgedName: '',
        tenantNote: '',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
      let saved = next

      if (supabase && user) {
        const { data, error } = await supabase
          .from('move_out_settlements')
          .upsert(
            {
              id: next.id,
              unit_id: next.unitId,
              user_id: user.id,
              agreement_id:
                next.agreementId && isUuid(next.agreementId) ? next.agreementId : null,
              property_name: next.propertyName,
              unit_label: next.unitLabel,
              tenant_name: next.tenantName,
              tenant_phone: next.tenantPhone || null,
              move_out_date: next.moveOutDate,
              security_deposit: next.securityDeposit,
              opening_water_reading: next.openingWaterReading,
              closing_water_reading: next.closingWaterReading,
              opening_kplc_reading: next.openingKplcReading,
              closing_kplc_reading: next.closingKplcReading,
              arrears_deduction: next.arrearsDeduction,
              utility_deduction: next.utilityDeduction,
              damage_deduction: next.damageDeduction,
              cleaning_deduction: next.cleaningDeduction,
              deduction_notes: next.deductionNotes,
              total_deductions: next.totalDeductions,
              net_refund: next.netRefund,
              checklist: next.checklist,
              status: next.status,
              sent_to_tenant_at: next.sentToTenantAt,
              tenant_acknowledged_at: next.tenantAcknowledgedAt,
              tenant_acknowledged_name: next.tenantAcknowledgedName || null,
              tenant_note: next.tenantNote || null,
              updated_at: next.updatedAt,
            },
            { onConflict: 'id' },
          )
          .select('*')
          .maybeSingle()

        if (error) {
          throw new Error(`Move-out settlement could not be saved: ${error.message}`)
        }

        if (data) {
          saved = moveOutSettlementFromRow(data as MoveOutSettlementRow)
        }
      }

      setMoveOutSettlements((current) => [
        ...current.filter((settlement) => settlement.id !== saved.id),
        saved,
      ])

      logAudit({
        buildingId: property?.id ?? activeProperty.id,
        unitId: saved.unitId,
        unitCode: saved.unitLabel,
        actionType: 'unit_update',
        summary:
          saved.status === 'finalized'
            ? `Move-out statement for Unit ${saved.unitLabel} sent to the tenant: ${formatKes(saved.totalDeductions)} deductions, ${formatKes(Math.abs(saved.netRefund))} ${saved.netRefund >= 0 ? 'refund due' : 'payable by tenant'}.`
            : `Move-out settlement draft for Unit ${saved.unitLabel} saved (hidden from the tenant).`,
      })

      return saved
    },
    [
      activeProperty.id,
      activeProperty.name,
      logAudit,
      moveOutSettlements,
      user,
      workspaces,
    ],
  )

  const finalizeMoveOutSettlement = useCallback(
    (input: SaveMoveOutSettlementInput): Promise<MoveOutSettlement> =>
      saveMoveOutSettlement({ ...input, status: 'finalized' }),
    [saveMoveOutSettlement],
  )

  const loadMoveOutSettlement = useCallback(
    async (unitId: string): Promise<MoveOutSettlement | null> => {
      const local =
        [...moveOutSettlements]
          .filter((settlement) => settlement.unitId === unitId)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null

      if (!supabase || !user) {
        return local
      }

      const { data, error } = await supabase
        .from('move_out_settlements')
        .select('*')
        .eq('unit_id', unitId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error) {
        throw new Error(error.message)
      }

      if (!data) {
        return local
      }

      const settlement = moveOutSettlementFromRow(data as MoveOutSettlementRow)

      setMoveOutSettlements((current) => [
        ...current.filter((entry) => entry.id !== settlement.id),
        settlement,
      ])

      return settlement
    },
    [moveOutSettlements, user],
  )

  const acknowledgeMoveOutSettlement = useCallback(
    async (
      settlementId: string,
      unitId: string,
      acknowledgedName: string,
      tenantNote: string,
    ): Promise<MoveOutSettlement | null> => {
      const name = acknowledgedName.trim()

      if (name.length < 2) {
        throw new Error('Enter your full legal name to acknowledge the statement.')
      }

      if (supabase) {
        const { data, error } = await supabase.rpc(
          'acknowledge_move_out_settlement',
          {
            p_settlement_id: settlementId,
            p_unit_id: unitId,
            p_acknowledged_name: name,
            p_tenant_note: tenantNote.trim() || null,
          },
        )

        if (error) {
          throw new Error(error.message)
        }

        if (!data) {
          return null
        }

        const settlement = moveOutSettlementFromRow(
          data as unknown as MoveOutSettlementRow,
        )

        setMoveOutSettlements((current) => [
          ...current.filter((entry) => entry.id !== settlement.id),
          settlement,
        ])

        return settlement
      }

      const existing = moveOutSettlements.find(
        (entry) => entry.id === settlementId && entry.unitId === unitId,
      )

      if (!existing) {
        return null
      }

      const now = new Date().toISOString()
      const acknowledged: MoveOutSettlement = {
        ...existing,
        status: existing.status === 'completed' ? 'completed' : 'acknowledged',
        tenantAcknowledgedAt: now,
        tenantAcknowledgedName: name,
        tenantNote: tenantNote.trim(),
        updatedAt: now,
      }

      setMoveOutSettlements((current) =>
        current.map((entry) => (entry.id === settlementId ? acknowledged : entry)),
      )

      return acknowledged
    },
    [moveOutSettlements],
  )

  const completeMoveOutSettlement = useCallback(
    async (settlementId: string, unitId: string): Promise<MoveOutSettlement> => {
      const settlement = moveOutSettlements.find((entry) => entry.id === settlementId)
      const unit = findUnit(workspaces, unitId)

      if (!settlement) {
        throw new Error('Save and send the move-out statement before completing it.')
      }

      if (!settlement.sentToTenantAt) {
        throw new Error(
          'Send the statement to the tenant before marking the unit vacant.',
        )
      }

      if (!unit) {
        throw new Error('Unit not found.')
      }

      if (settlement.status === 'completed') {
        return settlement
      }

      const now = new Date().toISOString()
      const completed: MoveOutSettlement = {
        ...settlement,
        status: 'completed',
        updatedAt: now,
      }
      const previousSettlements = moveOutSettlements
      const previousWorkspaces = workspaces

      // Complete the handover: the settlement, payment history and the signed
      // lease all stay; only the unit's occupancy and open balances clear.
      setMoveOutSettlements((current) =>
        current.map((entry) => (entry.id === settlementId ? completed : entry)),
      )
      setWorkspaces((current) =>
        updateUnit(current, unitId, (currentUnit) => ({
          ...currentUnit,
          status: 'vacant',
          tenantName: null,
          tenantPhone: null,
          moveInDate: null,
          waterMeterPrevious: settlement.closingWaterReading,
          waterMeterCurrent: settlement.closingWaterReading,
          electricityMeterPrevious: settlement.closingKplcReading,
          electricityMeterCurrent: settlement.closingKplcReading,
          meterPhotoVerified: false,
          meterReadingAt: null,
          arrears: 0,
          securityDepositHeld: 0,
          openingBalance: 0,
        })),
      )

      if (supabase && user) {
        const { error: settlementError } = await supabase
          .from('move_out_settlements')
          .update({ status: 'completed', updated_at: now })
          .eq('id', settlementId)

        if (settlementError) {
          setMoveOutSettlements(previousSettlements)
          throw new Error(
            `Move-out settlement could not be completed: ${settlementError.message}`,
          )
        }

        const { error: unitError } = await supabase
          .from('units')
          .update({
            status: 'vacant',
            tenant_name: null,
            tenant_phone: null,
            move_in_date: null,
            water_meter_previous: settlement.closingWaterReading,
            water_meter_current: settlement.closingWaterReading,
            electricity_meter_previous: settlement.closingKplcReading,
            electricity_meter_current: settlement.closingKplcReading,
            meter_photo_verified: false,
            meter_reading_at: null,
            arrears: 0,
            security_deposit_held: 0,
            opening_balance: 0,
          })
          .eq('id', unitId)

        if (unitError) {
          await supabase
            .from('move_out_settlements')
            .update({ status: settlement.status, updated_at: settlement.updatedAt })
            .eq('id', settlementId)
          setMoveOutSettlements(previousSettlements)
          setWorkspaces(previousWorkspaces)
          setSyncError(`Unit could not be marked vacant: ${unitError.message}`)
          throw new Error(unitError.message)
        }
      }

      logAudit({
        buildingId: findPropertyId(workspaces, unitId) ?? activeProperty.id,
        unitId,
        unitCode: unit.unitNumber,
        actionType: 'move_out',
        summary: `Unit ${unit.unitNumber} marked vacant after the move-out settlement (${settlement.tenantName || unit.tenantName || 'tenant'}).`,
      })

      return completed
    },
    [activeProperty.id, logAudit, moveOutSettlements, user, workspaces],
  )

  const getMasterUtilityBill = useCallback(
    (propertyName: string, billingPeriod: string) =>
      masterUtilityBills.find(
        (bill) =>
          bill.propertyName === propertyName && bill.billingPeriod === billingPeriod,
      ),
    [masterUtilityBills],
  )

  const saveMasterUtilityBill = useCallback(
    async (input: SaveMasterUtilityBillInput): Promise<MasterUtilityBill> => {
      const propertyName = input.propertyName.trim()
      const billingPeriod = input.billingPeriod.trim()

      if (!propertyName) {
        throw new Error('Choose a building before saving master bills.')
      }

      if (!/^\d{4}-\d{2}$/.test(billingPeriod)) {
        throw new Error('Choose the billing period (YYYY-MM).')
      }

      const existing = masterUtilityBills.find((bill) =>
        input.id
          ? bill.id === input.id
          : bill.propertyName === propertyName &&
            bill.billingPeriod === billingPeriod,
      )
      const now = new Date().toISOString()
      const nonNegative = (value: number): number =>
        Number.isFinite(value) ? Math.max(0, roundMoney(value)) : 0
      const next: MasterUtilityBill = {
        id: existing?.id ?? createUuid(),
        userId: user?.id ?? existing?.userId ?? null,
        propertyName,
        billingPeriod,
        masterWaterUnits: nonNegative(input.masterWaterUnits),
        masterWaterCost: nonNegative(input.masterWaterCost),
        masterKplcUnits: nonNegative(input.masterKplcUnits),
        masterKplcCost: nonNegative(input.masterKplcCost),
        masterGarbageCost: nonNegative(input.masterGarbageCost),
        notes: input.notes.trim(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
      let saved = next

      if (supabase && user) {
        const { data, error } = await supabase
          .from('master_utility_bills')
          .upsert(
            {
              id: next.id,
              user_id: user.id,
              property_name: next.propertyName,
              billing_period: next.billingPeriod,
              master_water_units: next.masterWaterUnits,
              master_water_cost: next.masterWaterCost,
              master_kplc_units: next.masterKplcUnits,
              master_kplc_cost: next.masterKplcCost,
              master_garbage_cost: next.masterGarbageCost,
              notes: next.notes,
              updated_at: next.updatedAt,
            },
            { onConflict: 'id' },
          )
          .select('*')
          .maybeSingle()

        if (error) {
          throw new Error(`Master utility bill could not be saved: ${error.message}`)
        }

        if (data) {
          saved = masterUtilityBillFromRow(data as MasterUtilityBillRow)
        }
      }

      setMasterUtilityBills((current) => [
        ...current.filter((bill) => bill.id !== saved.id),
        saved,
      ])

      logAudit({
        buildingId: activeProperty.id,
        actionType: 'meter_reading',
        summary: `Master utility bills saved for ${saved.propertyName} · ${saved.billingPeriod}: water ${saved.masterWaterUnits} m³ / ${formatKes(saved.masterWaterCost)}, KPLC ${saved.masterKplcUnits} kWh / ${formatKes(saved.masterKplcCost)}, garbage ${formatKes(saved.masterGarbageCost)}.`,
      })

      return saved
    },
    [activeProperty.id, logAudit, masterUtilityBills, user],
  )

  const submitRentalApplication = useCallback(
    async (
      input: SubmitRentalApplicationInput,
    ): Promise<{ id: string; status: RentalApplicationStatus }> => {
      const name = input.applicantName.trim()
      const phone = input.applicantPhone.trim()

      if (name.length < 2) {
        throw new Error('Enter the applicant full name.')
      }

      if (phone.replace(/\D/g, '').length < 9) {
        throw new Error('Enter a valid applicant phone number.')
      }

      const occupants = Math.min(50, Math.max(1, Math.round(input.occupants ?? 1)))

      if (!supabase) {
        // Demo Mode: mock applications stay in local state, never Supabase.
        const now = new Date().toISOString()
        const unit = findUnit(workspaces, input.unitId)
        const property = findProperty(workspaces, input.unitId)
        const application: RentalApplication = {
          id: createUuid(),
          unitId: input.unitId,
          userId: user?.id ?? activeWorkspace.id,
          propertyName: property?.name ?? activeProperty.name,
          unitLabel: unit?.unitNumber ?? '',
          applicantName: name,
          applicantPhone: phone,
          applicantEmail: input.applicantEmail?.trim() ?? '',
          idNumber: input.idNumber?.trim() ?? '',
          occupation: input.occupation?.trim() ?? '',
          preferredMoveIn: input.preferredMoveIn || null,
          occupants,
          notes: input.notes?.trim() ?? '',
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        }

        setRentalApplications((current) => [application, ...current])
        return { id: application.id, status: 'pending' }
      }

      const { data, error } = await supabase.rpc('submit_rental_application', {
        p_unit_id: input.unitId,
        p_applicant_name: name,
        p_applicant_phone: phone,
        p_applicant_email: input.applicantEmail?.trim() || null,
        p_id_number: input.idNumber?.trim() || null,
        p_occupation: input.occupation?.trim() || null,
        p_preferred_move_in: input.preferredMoveIn || null,
        p_occupants: occupants,
        p_notes: input.notes?.trim() || null,
      })

      if (error) {
        throw new Error(error.message)
      }

      const record = (data ?? {}) as { id?: string; status?: string }

      return {
        id: record.id ?? '',
        status: normalizeRentalApplicationStatus(record.status ?? 'pending'),
      }
    },
    [activeProperty.name, activeWorkspace.id, user, workspaces],
  )

  const updateRentalApplicationStatus = useCallback(
    async (
      applicationId: string,
      status: RentalApplicationStatus,
    ): Promise<void> => {
      const existing = rentalApplications.find(
        (application) => application.id === applicationId,
      )

      if (!existing) {
        throw new Error('Application not found.')
      }

      const updatedAt = new Date().toISOString()

      setRentalApplications((current) =>
        current.map((application) =>
          application.id === applicationId ? { ...application, status, updatedAt } : application,
        ),
      )

      if (supabase && user) {
        const { error } = await supabase
          .from('rental_applications')
          .update({ status, updated_at: updatedAt })
          .eq('id', applicationId)

        if (error) {
          setRentalApplications((current) =>
            current.map((application) =>
              application.id === applicationId ? existing : application,
            ),
          )
          throw new Error(`Application status could not be saved: ${error.message}`)
        }
      }
    },
    [rentalApplications, user],
  )

  const getUnitPhotos = useCallback(
    (unitId: string) =>
      sortUnitPhotos(unitPhotos.filter((photo) => photo.unitId === unitId)),
    [unitPhotos],
  )

  const addUnitPhoto = useCallback(
    async (input: AddUnitPhotoInput): Promise<UnitPhoto> => {
      const unit = findUnit(workspaces, input.unitId)

      if (!unit) {
        throw new Error('Unit not found.')
      }

      const current = unitPhotos.filter((photo) => photo.unitId === input.unitId)

      if (current.length >= UNIT_PHOTO_MAX_PER_UNIT) {
        throw new Error(
          `Each unit can have at most ${UNIT_PHOTO_MAX_PER_UNIT} room photos.`,
        )
      }

      const compressed = await compressUnitPhoto(input.file)
      const now = new Date().toISOString()
      const nextSortOrder =
        current.reduce((max, photo) => Math.max(max, photo.sortOrder), -1) + 1
      const makeCover = input.isCover === true || current.length === 0
      let storagePath = ''
      let publicUrl = compressed.dataUrl

      if (supabase && user) {
        storagePath = `${user.id}/${unit.id}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}.${compressed.extension}`
        const { error: uploadError } = await supabase.storage
          .from(UNIT_PHOTO_BUCKET)
          .upload(storagePath, compressed.blob, {
            upsert: false,
            contentType: compressed.mimeType,
          })

        if (uploadError) {
          throw new Error(`Photo could not be uploaded: ${uploadError.message}`)
        }

        const { data: urlData } = supabase.storage
          .from(UNIT_PHOTO_BUCKET)
          .getPublicUrl(storagePath)
        publicUrl = urlData.publicUrl
      }

      const photo: UnitPhoto = {
        id: createUuid(),
        unitId: unit.id,
        userId: user?.id ?? null,
        storagePath,
        publicUrl,
        roomLabel: input.roomLabel.trim() || 'Living Room',
        caption: input.caption?.trim() ?? '',
        sortOrder: nextSortOrder,
        isCover: makeCover,
        createdAt: now,
      }
      let saved = photo

      if (supabase && user) {
        if (makeCover) {
          await supabase
            .from('unit_photos')
            .update({ is_cover: false })
            .eq('unit_id', unit.id)
        }

        const { data, error } = await supabase
          .from('unit_photos')
          .insert({
            id: photo.id,
            unit_id: photo.unitId,
            user_id: user.id,
            storage_path: photo.storagePath,
            public_url: photo.publicUrl,
            room_label: photo.roomLabel,
            caption: photo.caption || null,
            sort_order: photo.sortOrder,
            is_cover: photo.isCover,
          })
          .select('*')
          .maybeSingle()

        if (error) {
          await supabase.storage.from(UNIT_PHOTO_BUCKET).remove([storagePath])
          throw new Error(`Photo could not be saved: ${error.message}`)
        }

        if (data) {
          saved = unitPhotoFromRow(data as UnitPhotoRow)
        }
      }

      setUnitPhotos((current) => [
        ...current.map((entry) =>
          saved.isCover && entry.unitId === saved.unitId
            ? { ...entry, isCover: false }
            : entry,
        ),
        saved,
      ])

      logAudit({
        buildingId: findPropertyId(workspaces, unit.id) ?? activeProperty.id,
        unitId: unit.id,
        unitCode: unit.unitNumber,
        actionType: 'unit_update',
        summary: `Room photo "${saved.roomLabel}" added for Unit ${unit.unitNumber}.`,
      })

      return saved
    },
    [activeProperty.id, logAudit, unitPhotos, user, workspaces],
  )

  const updateUnitPhoto = useCallback(
    async (photoId: string, patch: UpdateUnitPhotoInput): Promise<void> => {
      const existing = unitPhotos.find((photo) => photo.id === photoId)

      if (!existing) {
        throw new Error('Photo not found.')
      }

      const next: UnitPhoto = {
        ...existing,
        roomLabel:
          patch.roomLabel !== undefined
            ? patch.roomLabel.trim() || existing.roomLabel
            : existing.roomLabel,
        caption:
          patch.caption !== undefined ? patch.caption.trim() : existing.caption,
        sortOrder:
          patch.sortOrder !== undefined ? patch.sortOrder : existing.sortOrder,
        isCover: patch.isCover !== undefined ? patch.isCover : existing.isCover,
      }
      const previous = unitPhotos

      setUnitPhotos((current) =>
        current.map((photo) => {
          if (photo.id === photoId) {
            return next
          }

          if (next.isCover && photo.unitId === next.unitId) {
            return { ...photo, isCover: false }
          }

          return photo
        }),
      )

      if (supabase && user) {
        if (next.isCover) {
          const { error: clearError } = await supabase
            .from('unit_photos')
            .update({ is_cover: false })
            .eq('unit_id', next.unitId)
            .neq('id', photoId)

          if (clearError) {
            setUnitPhotos(previous)
            throw new Error(`Cover photo could not be updated: ${clearError.message}`)
          }
        }

        const { error } = await supabase
          .from('unit_photos')
          .update({
            room_label: next.roomLabel,
            caption: next.caption || null,
            sort_order: next.sortOrder,
            is_cover: next.isCover,
          })
          .eq('id', photoId)

        if (error) {
          setUnitPhotos(previous)
          throw new Error(`Photo could not be updated: ${error.message}`)
        }
      }
    },
    [unitPhotos, user],
  )

  const deleteUnitPhoto = useCallback(
    async (photoId: string): Promise<void> => {
      const existing = unitPhotos.find((photo) => photo.id === photoId)

      if (!existing) {
        return
      }

      const previous = unitPhotos
      setUnitPhotos((current) => current.filter((photo) => photo.id !== photoId))

      if (supabase && user) {
        if (existing.storagePath) {
          await supabase.storage.from(UNIT_PHOTO_BUCKET).remove([existing.storagePath])
        }

        const { error } = await supabase
          .from('unit_photos')
          .delete()
          .eq('id', photoId)

        if (error) {
          setUnitPhotos(previous)
          throw new Error(`Photo could not be deleted: ${error.message}`)
        }
      }
    },
    [unitPhotos, user],
  )

  const openReceipt = useCallback((paymentId: string) => {
    setReceiptPaymentId(paymentId)
    updateUrlParams((params) => params.set('receipt', paymentId))
  }, [])

  const closeReceipt = useCallback(() => {
    setReceiptPaymentId(null)
    updateUrlParams((params) => params.delete('receipt'))
  }, [])

  const recordPayment = useCallback(
    (input: RecordPaymentInput): Payment & { saved: Promise<void> } => {
      const amount = Math.round(input.amount * 100) / 100
      const reference = input.reference.trim()

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('Payment amount must be greater than zero.')
      }

      if (!reference) {
        throw new Error('M-Pesa reference is required.')
      }

      const unit = findUnit(workspaces, input.unitId)

      if (!unit) {
        throw new Error('Unit not found.')
      }

      const normalizedReference = reference.toLowerCase()
      const duplicate = payments.find(
        (payment) => payment.reference.trim().toLowerCase() === normalizedReference,
      )

      if (duplicate) {
        const duplicateUnit = findUnit(workspaces, duplicate.unitId)
        const unitLabel = duplicateUnit ? `Unit ${duplicateUnit.unitNumber}` : 'another unit'
        const referenceLabel =
          duplicate.method === 'M-Pesa' ? 'M-Pesa reference' : 'Payment reference'

        throw new Error(
          `${referenceLabel} ${duplicate.reference} was already recorded for ${unitLabel} on ${formatDate(duplicate.date)}.`,
        )
      }

      const payment: Payment = {
        id: createUuid(),
        unitId: input.unitId,
        amount,
        reference,
        method: input.method ?? 'M-Pesa',
        date: input.date ?? new Date().toISOString(),
        recordedBy: input.recordedBy ?? activeWorkspace.ownerName,
      }
      const previousPayments = payments

      setPayments((current) => [...current, payment])

      const paymentProperty = findProperty(workspaces, unit.id)

      logAudit({
        buildingId: paymentProperty?.id ?? activeProperty.id,
        unitId: unit.id,
        unitCode: unit.unitNumber,
        actionType: 'payment',
        summary: `Payment ${formatKes(payment.amount)} (${payment.method} · ${payment.reference}) recorded for Unit ${unit.unitNumber}.`,
      })

      // Tenants pay without an owner account, so this must not depend on a
      // session. The database trigger fills user_id from the unit's building.
      const isLiveUnit = liveUnitIdsRef.current.has(unit.id)

      // Demo/fallback units (seeded or not loaded from Supabase) must settle
      // locally so STK Push never writes to public.payments for a demo row.
      if (!supabase || (!user && !isLiveUnit)) {
        return { ...payment, saved: Promise.resolve() }
      }

      const client = supabase
      const userId = user?.id ? user.id : null
      const propertyId = findPropertyId(workspaces, unit.id)
      const unitProperty = findProperty(workspaces, unit.id)
      const unitPaidBefore = previousPayments
        .filter(
          (entry) =>
            entry.unitId === unit.id &&
            (!unitProperty || isPaymentInCycle(unitProperty, entry)),
        )
        .reduce((sum, entry) => sum + entry.amount, 0)

      const saved = (async () => {
        const { error: paymentError } = await client.from('payments').insert({
          id: payment.id,
          user_id: userId,
          unit_id: unit.id,
          property_id: propertyId,
          amount: payment.amount,
          reference: payment.reference,
          method: payment.method,
          paid_at: payment.date,
          recorded_by: payment.recordedBy,
        })

        if (paymentError) {
          setPayments(previousPayments)
          setSyncError(`Payment could not be saved: ${paymentError.message}`)
          throw new Error(paymentError.message)
        }

        // Only the owner can write to the unit row; skip the denormalized
        // amount_paid for anonymous tenant payments.
        if (!userId) {
          return
        }

        const { error: unitError } = await client
          .from('units')
          .update({
            amount_paid: unitPaidBefore + payment.amount,
            status: unit.status,
          })
          .eq('id', unit.id)

        if (unitError) {
          setPayments(previousPayments)
          setSyncError(`Payment could not be applied to the unit: ${unitError.message}`)
          throw new Error(unitError.message)
        }
      })()

      // Avoid unhandled rejections for callers that do not await `saved`.
      saved.catch(() => undefined)

      return { ...payment, saved }
    },
    [activeProperty.id, activeWorkspace.ownerName, logAudit, payments, user, workspaces],
  )

  const deletePayment = useCallback(
    (paymentId: string) => {
      const previousPayments = payments
      const target = previousPayments.find((payment) => payment.id === paymentId)

      setPayments((current) => current.filter((payment) => payment.id !== paymentId))

      if (supabase && user && target) {
        const client = supabase
        const targetProperty = findProperty(workspaces, target.unitId)
        const remainingTotal = previousPayments
          .filter(
            (payment) =>
              payment.unitId === target.unitId &&
              payment.id !== paymentId &&
              (!targetProperty || isPaymentInCycle(targetProperty, payment)),
          )
          .reduce((sum, payment) => sum + payment.amount, 0)

        void (async () => {
          const { error } = await client.from('payments').delete().eq('id', paymentId)

          if (error) {
            setPayments(previousPayments)
            setSyncError(`Payment could not be deleted: ${error.message}`)
            return
          }

          const { error: unitError } = await client
            .from('units')
            .update({ amount_paid: remainingTotal })
            .eq('id', target.unitId)

          if (unitError) {
            setSyncError(
              `Payment was deleted but the unit balance could not be updated: ${unitError.message}`,
            )
          }
        })()
      }
    },
    [payments, user, workspaces],
  )

  const resetTenantAccount = useCallback(
    async (input: ResetTenantAccountInput) => {
      const normalized = normalizeKenyanPhone(input.phone)

      if (!normalized) {
        throw new Error('This unit has no valid tenant phone number on file.')
      }

      if (supabase && !user) {
        throw new Error('Sign in to your owner account before resetting a tenant account.')
      }

      if (supabase) {
        const { error } = await supabase.rpc('admin_reset_tenant_account', {
          p_phone: normalized,
        })

        if (error) {
          throw new Error(error.message)
        }
      }

      logAudit({
        buildingId: input.buildingId ?? activeProperty.id,
        unitId: input.unitId,
        unitCode: input.unitCode,
        actionType: 'unit_update',
        summary: `Tenant account reset for +${normalized}${
          input.unitCode ? ` (Unit ${input.unitCode})` : ''
        }. The tenant can create a new PIN.`,
      })
    },
    [activeProperty.id, logAudit, user],
  )

  const submitMeterReading = useCallback(
    (input: SubmitMeterReadingInput) => {
      if (!Number.isFinite(input.currentReading) || input.currentReading < 0) {
        throw new Error('Current reading must be zero or greater.')
      }

      const unit = findUnit(workspaces, input.unitId)

      if (!unit) {
        throw new Error('Unit not found.')
      }

      const previousReading =
        input.utility === 'water' ? unit.waterMeterPrevious : unit.electricityMeterPrevious
      const isMeterReset = input.currentReading < previousReading

      if (isMeterReset && !input.confirmReset) {
        throw new Error(
          `Current ${input.utility} reading (${input.currentReading}) is below the previous baseline (${previousReading}). Confirm a meter reset or replacement to continue.`,
        )
      }

      const readingAt = new Date().toISOString()
      const previousWorkspaces = workspaces

      setWorkspaces((current) =>
        updateUnit(current, input.unitId, (currentUnit) =>
          input.utility === 'water'
            ? {
                ...currentUnit,
                waterMeterPrevious: isMeterReset
                  ? input.currentReading
                  : currentUnit.waterMeterPrevious,
                waterMeterCurrent: input.currentReading,
                meterPhotoVerified: input.photoVerified ?? false,
                meterReadingAt: readingAt,
              }
            : {
                ...currentUnit,
                electricityMeterPrevious: isMeterReset
                  ? input.currentReading
                  : currentUnit.electricityMeterPrevious,
                electricityMeterCurrent: input.currentReading,
                meterPhotoVerified: input.photoVerified ?? false,
                meterReadingAt: readingAt,
              },
        ),
      )

      if (supabase && user) {
        const client = supabase
        const column: 'water_meter_current' | 'electricity_meter_current' =
          input.utility === 'water' ? 'water_meter_current' : 'electricity_meter_current'
        const previousColumn: 'water_meter_previous' | 'electricity_meter_previous' =
          input.utility === 'water' ? 'water_meter_previous' : 'electricity_meter_previous'
        const patch: Record<string, number | boolean | string> = {
          [column]: input.currentReading,
          meter_photo_verified: input.photoVerified ?? false,
          meter_reading_at: readingAt,
          status: unit.status,
        }

        if (isMeterReset) {
          patch[previousColumn] = input.currentReading
        }

        void (async () => {
          const { error } = await client.from('units').update(patch).eq('id', unit.id)

          if (error) {
            setWorkspaces(previousWorkspaces)
            setSyncError(`Meter reading could not be saved: ${error.message}`)
          }
        })()
      }
    },
    [user, workspaces],
  )

  const saveRapidMeterReadings = useCallback(
    (entries: RapidMeterReadingInput[]): number => {
      const prepared = entries
        .map((entry) => {
          const unit = findUnit(workspaces, entry.unitId)

          if (!unit) {
            throw new Error('Unit not found.')
          }

          if (entry.water !== undefined) {
            if (!Number.isFinite(entry.water) || entry.water < 0) {
              throw new Error(`Unit ${unit.unitNumber}: enter a valid water reading.`)
            }

            if (entry.water < unit.waterMeterPrevious) {
              throw new Error(
                `Unit ${unit.unitNumber}: Cannot be less than prior reading.`,
              )
            }
          }

          if (entry.electricity !== undefined) {
            if (!Number.isFinite(entry.electricity) || entry.electricity < 0) {
              throw new Error(`Unit ${unit.unitNumber}: enter a valid KPLC reading.`)
            }

            if (entry.electricity < unit.electricityMeterPrevious) {
              throw new Error(
                `Unit ${unit.unitNumber}: Cannot be less than prior reading.`,
              )
            }
          }

          return { entry, unit }
        })
        .filter(
          ({ entry, unit }) =>
            (entry.water !== undefined && entry.water !== unit.waterMeterCurrent) ||
            (entry.electricity !== undefined &&
              entry.electricity !== unit.electricityMeterCurrent),
        )

      if (prepared.length === 0) {
        throw new Error('Enter at least one new reading before saving.')
      }

      const readingAt = new Date().toISOString()
      const previousWorkspaces = workspaces

      setWorkspaces((current) => {
        let next = current

        for (const { entry } of prepared) {
          next = updateUnit(next, entry.unitId, (unit) => ({
            ...unit,
            waterMeterCurrent: entry.water ?? unit.waterMeterCurrent,
            electricityMeterCurrent:
              entry.electricity ?? unit.electricityMeterCurrent,
            meterReadingAt: readingAt,
          }))
        }

        return next
      })

      if (supabase && user) {
        const client = supabase

        void (async () => {
          for (const { entry, unit } of prepared) {
            const { error } = await client
              .from('units')
              .update({
                water_meter_current: entry.water ?? unit.waterMeterCurrent,
                electricity_meter_current:
                  entry.electricity ?? unit.electricityMeterCurrent,
                meter_reading_at: readingAt,
                status: unit.status,
              })
              .eq('id', unit.id)

            if (error) {
              setWorkspaces(previousWorkspaces)
              setSyncError(`Meter readings could not be saved: ${error.message}`)
              return
            }
          }
        })()
      }

      const waterTotal = prepared.reduce(
        (sum, { entry, unit }) =>
          sum +
          (entry.water !== undefined && entry.water !== unit.waterMeterCurrent
            ? entry.water - unit.waterMeterPrevious
            : 0),
        0,
      )
      const powerTotal = prepared.reduce(
        (sum, { entry, unit }) =>
          sum +
          (entry.electricity !== undefined &&
          entry.electricity !== unit.electricityMeterCurrent
            ? entry.electricity - unit.electricityMeterPrevious
            : 0),
        0,
      )
      const floorCount = new Set(prepared.map(({ unit }) => unit.floor)).size

      logAudit({
        buildingId: activeProperty.id,
        actionType: 'meter_reading',
        summary: `Rapid meter sheet saved for ${prepared.length} ${
          prepared.length === 1 ? 'unit' : 'units'
        } across ${floorCount} ${floorCount === 1 ? 'floor' : 'floors'} · water ${formatNumber(
          waterTotal,
        )} m³ · KPLC ${formatNumber(powerTotal)} kWh.`,
      })

      return prepared.length
    },
    [activeProperty.id, logAudit, user, workspaces],
  )

  const getMeterPhoto = useCallback(
    (unitId: string, utility: UtilityType): MeterPhotoProof | null =>
      meterPhotos[meterPhotoKey(unitId, utility)] ?? null,
    [meterPhotos],
  )

  const saveMeterPhoto = useCallback(
    (unitId: string, utility: UtilityType, photo: MeterPhotoProof) => {
      setMeterPhotos((current) => ({ ...current, [meterPhotoKey(unitId, utility)]: photo }))
    },
    [],
  )

  const removeMeterPhoto = useCallback((unitId: string, utility: UtilityType) => {
    setMeterPhotos((current) => {
      const key = meterPhotoKey(unitId, utility)

      if (!(key in current)) {
        return current
      }

      const next = { ...current }
      delete next[key]
      return next
    })
  }, [])

  const saveUnitMeterReadings = useCallback(
    async (
      entries: SaveUnitMeterReadingInput[],
      options: { syncCharges?: boolean } = {},
    ): Promise<MeterReadingSaveResult> => {
      const saved: UnitMeterReading[] = []
      const failed: MeterReadingSaveFailure[] = []
      const syncedUnitIds: string[] = []

      if (entries.length === 0) {
        return { saved, failed, syncedUnitIds }
      }

      const prepared = entries.map((input) => {
        const unit = findUnit(workspaces, input.unitId)

        if (!unit) {
          throw new Error('Unit not found.')
        }

        if (!isValidBillingPeriod(input.billingPeriod)) {
          throw new Error(`Unit ${unit.unitNumber}: choose a valid billing period (YYYY-MM).`)
        }

        const previousReading = roundMoney(input.previousReading)
        const currentReading = roundMoney(input.currentReading)
        const ratePerUnit = roundMoney(input.ratePerUnit)

        if (!Number.isFinite(previousReading) || previousReading < 0) {
          throw new Error(`Unit ${unit.unitNumber}: enter a valid previous reading.`)
        }

        if (!Number.isFinite(currentReading) || currentReading < 0) {
          throw new Error(`Unit ${unit.unitNumber}: enter a valid new reading.`)
        }

        if (!Number.isFinite(ratePerUnit) || ratePerUnit < 0) {
          throw new Error(`Unit ${unit.unitNumber}: enter a valid rate per unit.`)
        }

        if (currentReading < previousReading && !input.overrideNote?.trim()) {
          throw new Error(
            `Unit ${unit.unitNumber}: negative usage needs a short override note.`,
          )
        }

        const unitsConsumed = roundMoney(currentReading - previousReading)
        const totalCharge = roundMoney(unitsConsumed * ratePerUnit)
        const propertyId = findPropertyId(workspaces, unit.id)
        const property = propertyId
          ? workspaces
              .flatMap((workspace) => workspace.properties)
              .find((candidate) => candidate.id === propertyId)
          : undefined
        const shouldApply = Boolean(
          options.syncCharges &&
            property?.currentBillingPeriod === input.billingPeriod &&
            unitsConsumed >= 0,
        )
        const existing = unitMeterReadings.find(
          (reading) =>
            reading.unitId === unit.id &&
            reading.billingPeriod === input.billingPeriod &&
            reading.utilityType === input.utilityType,
        )
        const now = new Date().toISOString()
        const overrideNote = input.overrideNote?.trim()
        const notes = overrideNote
          ? [sanitizeText(input.notes ?? '', 500), `Override: ${sanitizeText(overrideNote, 200)}`]
              .filter(Boolean)
              .join(' ')
          : sanitizeText(input.notes ?? '', 500)
        const reading: UnitMeterReading = {
          id: existing?.id ?? input.id ?? createUuid(),
          userId: user?.id ?? existing?.userId ?? null,
          propertyId,
          unitId: unit.id,
          billingPeriod: input.billingPeriod,
          utilityType: input.utilityType,
          previousReading,
          currentReading,
          unitsConsumed,
          ratePerUnit,
          totalCharge,
          readingDate: input.readingDate || new Date().toISOString().slice(0, 10),
          photoStoragePath: input.photoStoragePath ?? '',
          photoUrl: input.photoUrl ?? '',
          notes,
          appliedToBill: shouldApply ? true : (existing?.appliedToBill ?? false),
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        }

        return { reading, unit, shouldApply }
      })

      if (supabase && user) {
        for (const entry of prepared) {
          const { data, error } = await supabase
            .from('unit_meter_readings')
            .upsert(
              {
                id: entry.reading.id,
                user_id: user.id,
                property_id: entry.reading.propertyId,
                unit_id: entry.reading.unitId,
                billing_period: entry.reading.billingPeriod,
                utility_type: entry.reading.utilityType,
                previous_reading: entry.reading.previousReading,
                current_reading: entry.reading.currentReading,
                units_consumed: entry.reading.unitsConsumed,
                rate_per_unit: entry.reading.ratePerUnit,
                total_charge: entry.reading.totalCharge,
                reading_date: entry.reading.readingDate,
                photo_storage_path: entry.reading.photoStoragePath || null,
                photo_url: entry.reading.photoUrl || null,
                notes: entry.reading.notes || null,
                applied_to_bill: entry.reading.appliedToBill,
                updated_at: entry.reading.updatedAt,
              },
              { onConflict: 'user_id,unit_id,billing_period,utility_type' },
            )
            .select('*')
            .maybeSingle()

          if (error) {
            failed.push({
              unitId: entry.unit.id,
              message: `Unit ${entry.unit.unitNumber}: ${error.message}`,
            })
            continue
          }

          saved.push(
            data ? unitMeterReadingFromRow(data as UnitMeterReadingRow) : entry.reading,
          )
        }
      } else {
        saved.push(...prepared.map((entry) => entry.reading))
      }

      if (saved.length > 0) {
        setUnitMeterReadings((current) => {
          const next = [...current]

          for (const reading of saved) {
            const index = next.findIndex(
              (entry) =>
                entry.id === reading.id ||
                meterReadingKey(entry.unitId, entry.billingPeriod, entry.utilityType) ===
                  meterReadingKey(
                    reading.unitId,
                    reading.billingPeriod,
                    reading.utilityType,
                  ),
            )

            if (index >= 0) {
              next[index] = reading
            } else {
              next.push(reading)
            }
          }

          return next
        })
      }

      if (options.syncCharges) {
        const savedKeys = new Set(
          saved.map((reading) =>
            meterReadingKey(reading.unitId, reading.billingPeriod, reading.utilityType),
          ),
        )
        const patches = new Map<string, Record<string, number | boolean | string>>()

        for (const entry of prepared) {
          if (!entry.shouldApply) {
            continue
          }

          const key = meterReadingKey(
            entry.reading.unitId,
            entry.reading.billingPeriod,
            entry.reading.utilityType,
          )

          if (!savedKeys.has(key)) {
            continue
          }

          const patch = patches.get(entry.unit.id) ?? {
            meter_reading_at: new Date().toISOString(),
            meter_photo_verified: Boolean(entry.reading.photoUrl),
            status: entry.unit.status,
          }

          if (entry.reading.utilityType === 'water') {
            patch.water_meter_previous = entry.reading.previousReading
            patch.water_meter_current = entry.reading.currentReading
          } else {
            patch.electricity_meter_previous = entry.reading.previousReading
            patch.electricity_meter_current = entry.reading.currentReading
          }

          patches.set(entry.unit.id, patch)
        }

        if (patches.size > 0) {
          const previousWorkspaces = workspaces

          setWorkspaces((current) => {
            let next = current

            for (const [unitId, patch] of patches) {
              next = updateUnit(next, unitId, (unit) => ({
                ...unit,
                waterMeterPrevious:
                  typeof patch.water_meter_previous === 'number'
                    ? patch.water_meter_previous
                    : unit.waterMeterPrevious,
                waterMeterCurrent:
                  typeof patch.water_meter_current === 'number'
                    ? patch.water_meter_current
                    : unit.waterMeterCurrent,
                electricityMeterPrevious:
                  typeof patch.electricity_meter_previous === 'number'
                    ? patch.electricity_meter_previous
                    : unit.electricityMeterPrevious,
                electricityMeterCurrent:
                  typeof patch.electricity_meter_current === 'number'
                    ? patch.electricity_meter_current
                    : unit.electricityMeterCurrent,
                meterPhotoVerified: Boolean(patch.meter_photo_verified),
                meterReadingAt:
                  typeof patch.meter_reading_at === 'string'
                    ? patch.meter_reading_at
                    : unit.meterReadingAt,
              }))
            }

            return next
          })

          if (supabase && user) {
            for (const [unitId, patch] of patches) {
              const { error } = await supabase
                .from('units')
                .update(patch)
                .eq('id', unitId)
                .eq('user_id', user.id)

              if (error) {
                setWorkspaces(previousWorkspaces)
                setSyncError(`Unit bill could not be updated: ${error.message}`)
              } else {
                syncedUnitIds.push(unitId)
              }
            }
          } else {
            syncedUnitIds.push(...patches.keys())
          }
        }
      }

      if (failed.length > 0) {
        setSyncError(
          `${failed.length} meter ${
            failed.length === 1 ? 'reading' : 'readings'
          } could not be saved. Unsaved entries stay in the sheet.`,
        )
      }

      return { saved, failed, syncedUnitIds }
    },
    [unitMeterReadings, user, workspaces],
  )

  const deleteUnitMeterReading = useCallback(
    async (readingId: string): Promise<void> => {
      const previous = unitMeterReadings

      setUnitMeterReadings((current) =>
        current.filter((reading) => reading.id !== readingId),
      )

      if (!supabase || !user) {
        return
      }

      const { error } = await supabase
        .from('unit_meter_readings')
        .delete()
        .eq('id', readingId)
        .eq('user_id', user.id)

      if (error) {
        setUnitMeterReadings(previous)
        setSyncError(`Meter reading could not be deleted: ${error.message}`)
        throw new Error(`Meter reading could not be deleted: ${error.message}`)
      }
    },
    [unitMeterReadings, user],
  )

  const addExpense = useCallback(
    (input: AddExpenseInput): Expense => {
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        throw new Error('Expense amount must be greater than zero.')
      }

      const description = sanitizeText(input.description, 200)

      if (!description) {
        throw new Error('Expense description is required.')
      }

      let property: Property | undefined
      let unit: Unit | undefined

      for (const workspace of workspaces) {
        const candidateProperty = workspace.properties.find(
          (currentProperty) => currentProperty.id === input.propertyId,
        )

        if (candidateProperty) {
          property = candidateProperty
          break
        }
      }

      if (!property) {
        throw new Error('Property not found.')
      }

      if (input.unitId) {
        unit = property.units.find((candidate) => candidate.id === input.unitId)

        if (!unit) {
          throw new Error('Unit does not belong to this property.')
        }
      }

      const expense: Expense = {
        id: createId('exp'),
        propertyId: property.id,
        unitId: unit?.id ?? null,
        unitNumber: unit?.unitNumber ?? null,
        category: input.category,
        description,
        amount: Math.round(input.amount * 100) / 100,
        date: input.date ?? new Date().toISOString(),
        vendor: input.vendor?.trim() || null,
        receiptAttached: input.receiptAttached ?? false,
      }
      const previousExpenses = expenses

      setExpenses((current) => [...current, expense])

      if (supabase && user) {
        const client = supabase
        const userId = user.id

        void (async () => {
          const { error } = await client.from('expenses').insert({
            id: expense.id,
            user_id: userId,
            property_id: expense.propertyId,
            unit_id: expense.unitId,
            unit_number: expense.unitNumber,
            category: expense.category,
            description: expense.description,
            amount: expense.amount,
            spent_at: expense.date,
            vendor: expense.vendor,
            receipt_attached: expense.receiptAttached,
          })

          if (error) {
            setExpenses(previousExpenses)
            setSyncError(`Expense could not be saved: ${error.message}`)
          }
        })()
      }

      return expense
    },
    [expenses, user, workspaces],
  )

  const deleteExpense = useCallback(
    (expenseId: string) => {
      const previousExpenses = expenses

      setExpenses((current) => current.filter((expense) => expense.id !== expenseId))

      if (supabase && user) {
        const client = supabase

        void (async () => {
          const { error } = await client.from('expenses').delete().eq('id', expenseId)

          if (error) {
            setExpenses(previousExpenses)
            setSyncError(`Expense could not be deleted: ${error.message}`)
          }
        })()
      }
    },
    [expenses, user],
  )

  const savePropertyExpense = useCallback(
    async (input: SavePropertyExpenseInput): Promise<PropertyExpense> => {
      const description = sanitizeText(input.description, 500)

      if (!description) {
        throw new Error('Expense description is required.')
      }

      const amount = Math.round(input.amount * 100) / 100

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('Expense amount must be greater than zero.')
      }

      const expenseDate = input.expenseDate || new Date().toISOString().slice(0, 10)
      const billingPeriod = isValidBillingPeriod(input.billingPeriod)
        ? input.billingPeriod
        : periodOfDate(expenseDate)

      if (!isValidBillingPeriod(billingPeriod)) {
        throw new Error('Choose a valid billing period (YYYY-MM).')
      }

      const propertyId = input.propertyId?.trim() || null
      let property: Property | undefined

      if (propertyId) {
        for (const workspace of workspaces) {
          property = workspace.properties.find(
            (candidate) => candidate.id === propertyId,
          )

          if (property) {
            break
          }
        }

        if (!property) {
          throw new Error('Property not found.')
        }
      }

      const unitId = input.unitId?.trim() || null

      if (unitId && !property?.units.some((unit) => unit.id === unitId)) {
        throw new Error('Unit does not belong to this property.')
      }

      const existing = input.id
        ? propertyExpenses.find((expense) => expense.id === input.id)
        : undefined
      const now = new Date().toISOString()
      const next: PropertyExpense = {
        id: existing?.id ?? createUuid(),
        userId: user?.id ?? existing?.userId ?? null,
        propertyId,
        unitId,
        billingPeriod,
        expenseDate,
        category: normalizePropertyExpenseCategory(input.category),
        vendorName: sanitizeText(input.vendorName ?? '', 120),
        description,
        amount,
        paymentMethod: normalizePropertyExpensePaymentMethod(input.paymentMethod),
        referenceCode: sanitizeText(input.referenceCode ?? '', 80),
        notes: sanitizeText(input.notes ?? '', 1000),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
      const previousExpenses = propertyExpenses

      setPropertyExpenses((current) => [
        ...current.filter((expense) => expense.id !== next.id),
        next,
      ])

      if (supabase && user) {
        const { data, error } = await supabase
          .from('property_expenses')
          .upsert(
            {
              id: next.id,
              user_id: user.id,
              property_id: next.propertyId,
              unit_id: next.unitId,
              billing_period: next.billingPeriod,
              expense_date: next.expenseDate,
              category: next.category,
              vendor_name: next.vendorName,
              description: next.description,
              amount: next.amount,
              payment_method: next.paymentMethod,
              reference_code: next.referenceCode,
              notes: next.notes,
              updated_at: next.updatedAt,
            },
            { onConflict: 'id' },
          )
          .select('*')
          .maybeSingle()

        if (error) {
          setPropertyExpenses(previousExpenses)
          throw new Error(`Expense could not be saved: ${error.message}`)
        }

        if (data) {
          const saved = propertyExpenseFromRow(data as PropertyExpenseRow)
          setPropertyExpenses((current) => [
            ...current.filter((expense) => expense.id !== saved.id),
            saved,
          ])
          return saved
        }
      }

      return next
    },
    [propertyExpenses, user, workspaces],
  )

  const deletePropertyExpense = useCallback(
    async (expenseId: string): Promise<void> => {
      const previousExpenses = propertyExpenses

      setPropertyExpenses((current) =>
        current.filter((expense) => expense.id !== expenseId),
      )

      if (!supabase || !user) {
        return
      }

      const { error } = await supabase
        .from('property_expenses')
        .delete()
        .eq('id', expenseId)
        .eq('user_id', user.id)

      if (error) {
        setPropertyExpenses(previousExpenses)
        setSyncError(`Expense could not be deleted: ${error.message}`)
        throw new Error(`Expense could not be deleted: ${error.message}`)
      }
    },
    [propertyExpenses, user],
  )

  const submitMaintenanceTicket = useCallback(
    (input: SubmitMaintenanceTicketInput): MaintenanceTicket => {
      const description = sanitizeText(input.description, 1000)

      if (!description) {
        throw new Error('Describe the issue before submitting.')
      }

      const ticket: MaintenanceTicket = {
        id: createUuid(),
        buildingId: input.buildingId,
        unitId: input.unitId,
        unitCode: sanitizeText(input.unitCode, 20),
        tenantName: sanitizeText(input.tenantName, 80) || 'Tenant',
        category: input.category,
        description,
        photoUrl: input.photoUrl,
        status: 'open',
        createdAt: new Date().toISOString(),
      }

      setMaintenanceTickets((current) => [ticket, ...current])

      if (supabase) {
        const client = supabase
        const userId = user?.id ?? null

        void (async () => {
          const { error } = await client.from('maintenance_tickets').insert({
            id: ticket.id,
            user_id: userId,
            property_id: ticket.buildingId,
            unit_id: ticket.unitId,
            unit_code: ticket.unitCode,
            tenant_name: ticket.tenantName,
            category: ticket.category,
            description: ticket.description,
            photo_url: ticket.photoUrl ?? null,
            status: ticket.status,
            repair_cost: null,
            created_at: ticket.createdAt,
          })

          if (error) {
            setSyncError(
              `Maintenance request could not be saved to the cloud: ${error.message}`,
            )
          }
        })()
      }

      return ticket
    },
    [user],
  )

  const updateMaintenanceTicket = useCallback(
    (ticketId: string, input: UpdateMaintenanceTicketInput) => {
      const existing = maintenanceTickets.find((ticket) => ticket.id === ticketId)

      if (!existing) {
        throw new Error('Maintenance ticket not found.')
      }

      const repairCost =
        input.repairCost !== undefined && Number.isFinite(input.repairCost)
          ? Math.max(0, roundMoney(input.repairCost))
          : existing.repairCost
      const resolvedAt =
        input.status === 'resolved'
          ? (existing.resolvedAt ?? new Date().toISOString())
          : input.status === 'open'
            ? undefined
            : existing.resolvedAt
      const staffNote =
        input.staffNote !== undefined
          ? sanitizeText(input.staffNote, 500) || undefined
          : existing.staffNote
      const acknowledging = input.status === 'in_progress'
      const actorName =
        caretakerSession?.fullName ?? (caretakerLocked ? 'Caretaker' : 'Landlord')
      const acknowledgedBy = acknowledging ? actorName : existing.acknowledgedBy
      const acknowledgedAt = acknowledging
        ? new Date().toISOString()
        : existing.acknowledgedAt
      const needsFreshId = !isUuid(existing.id)
      const nextId = needsFreshId ? createUuid() : existing.id
      const patched: MaintenanceTicket = {
        ...existing,
        id: nextId,
        status: input.status,
        repairCost,
        resolvedAt,
        staffNote,
        acknowledgedBy,
        acknowledgedAt,
      }

      setMaintenanceTickets((current) =>
        current.map((ticket) => (ticket.id === ticketId ? patched : ticket)),
      )

      if (supabase) {
        const client = supabase
        const userId = user?.id ?? null
        const baseFields = {
          status: patched.status,
          repair_cost: patched.repairCost ?? null,
          resolved_at: patched.resolvedAt ?? null,
        }
        const ackFields = {
          acknowledged_by: patched.acknowledgedBy ?? null,
          acknowledged_at: patched.acknowledgedAt ?? null,
          staff_note: patched.staffNote ?? null,
        }

        function upsertTicket(extra: Record<string, string | number | null>) {
          return client.from('maintenance_tickets').upsert({
            id: nextId,
            user_id: userId,
            property_id: patched.buildingId,
            unit_id: patched.unitId || null,
            unit_code: patched.unitCode,
            tenant_name: patched.tenantName,
            category: patched.category,
            description: patched.description,
            photo_url: patched.photoUrl ?? null,
            created_at: patched.createdAt,
            ...baseFields,
            ...extra,
          })
        }

        function writeTicket(includeAck: boolean) {
          const extra = includeAck ? ackFields : {}

          if (needsFreshId) {
            return upsertTicket(extra)
          }

          return client
            .from('maintenance_tickets')
            .update({ ...baseFields, ...extra })
            .eq('id', ticketId)
            .select('id')
        }

        void (async () => {
          let result = await writeTicket(true)

          if (result.error && isMissingAckColumnError(result.error.message)) {
            result = await writeTicket(false)
          }

          // The row may not exist in the cloud yet (submitted offline or from a
          // tenant-account session), so upsert instead of losing the update.
          const updatedRows = (result.data ?? []) as { id: string }[]

          if (!result.error && !needsFreshId && updatedRows.length === 0) {
            result = await upsertTicket(ackFields)
          }

          if (result.error && !isMissingTableError(result.error.message)) {
            setSyncError(
              `Repair ticket could not be updated in the cloud: ${result.error.message}`,
            )
          }
        })()
      }

      logAudit({
        buildingId: patched.buildingId,
        unitId: patched.unitId || undefined,
        unitCode: patched.unitCode,
        actionType: 'repair',
        summary: `Repair ticket for Unit ${patched.unitCode} set to ${patched.status}${
          acknowledging && patched.acknowledgedBy
            ? ` · acknowledged by ${patched.acknowledgedBy}`
            : ''
        }${patched.repairCost ? ` · cost ${formatKes(patched.repairCost)}` : ''}${
          patched.staffNote ? ` · note: "${patched.staffNote}"` : ''
        }.`,
      })
    },
    [caretakerLocked, caretakerSession, logAudit, maintenanceTickets, user],
  )

  const updateUnitStatus = useCallback(
    (unitId: string, status: UnitStatus) => {
      const target = findUnit(workspaces, unitId)

      setWorkspaces((current) =>
        updateUnit(current, unitId, (unit) => ({
          ...unit,
          status,
          tenantName: status === 'occupied' ? unit.tenantName : null,
          tenantPhone: status === 'occupied' ? unit.tenantPhone : null,
          moveInDate: status === 'occupied' ? unit.moveInDate : null,
        })),
      )

      if (target && target.status !== status) {
        logAudit({
          buildingId: findPropertyId(workspaces, unitId) ?? activeProperty.id,
          unitId,
          unitCode: target.unitNumber,
          actionType: 'unit_update',
          summary: `Unit ${target.unitNumber} occupancy set to ${status}.`,
        })
      }
    },
    [activeProperty.id, logAudit, workspaces],
  )

  const createWorkspace = useCallback(
    (
      ownerName: string,
      portfolioName: string,
      propertyName: string,
      location: string,
    ): Workspace => {
      const workspace = buildStarterWorkspace({
        ownerName,
        name: portfolioName,
        propertyName,
        location,
      })
      const previousWorkspaces = workspaces
      const previousWorkspaceId = activeWorkspaceId
      const previousPropertyId = activePropertyId

      setWorkspaces((current) => [...current, workspace])
      setActiveWorkspaceId(workspace.id)
      setActivePropertyId(workspace.properties[0].id)

      if (supabase && user) {
        const client = supabase
        const userId = user.id
        const property = workspace.properties[0]

        void (async () => {
          const rollback = (message: string) => {
            setWorkspaces(previousWorkspaces)
            setActiveWorkspaceId(previousWorkspaceId)
            setActivePropertyId(previousPropertyId)
            setSyncError(message)
          }

          const { error: accountError } = await client.from('owner_accounts').insert({
            id: workspace.id,
            user_id: userId,
            name: workspace.name,
            portfolio_name: workspace.portfolioName,
            owner_name: workspace.ownerName,
            owner_email: workspace.ownerEmail,
            phone: workspace.phone,
            location: workspace.location,
            plan: workspace.plan,
          })

          if (accountError) {
            rollback(`Owner portfolio could not be saved: ${accountError.message}`)
            return
          }

          const { error: propertyError } = await client.from('properties').insert({
            id: property.id,
            user_id: userId,
            owner_id: userId,
            owner_name: ownerDisplayName,
            owner_account_id: workspace.id,
            name: property.name,
            location: property.location,
            address: property.address,
            water_rate_per_cubic_meter: property.waterRatePerCubicMeter,
            electricity_billing_mode: property.electricityBillingMode,
            electricity_rate_per_kwh: property.electricityRatePerKwh,
            fixed_electricity_fee: property.fixedElectricityFee,
            garbage_fee_monthly: property.garbageFeeMonthly,
            monthly_trends: property.monthlyTrends,
            billing_cycle_started_at: property.billingCycleStartedAt,
            plot_or_building_no: property.plotOrBuildingNo,
            street_or_road: property.streetOrRoad,
            area_or_estate: property.areaOrEstate,
            town_and_county: property.townAndCounty,
            contact_phone: property.contactPhone,
            custom_recurring_charges: property.customRecurringCharges,
            settlement_type: property.settlementType,
            paying_bank: property.payingBank,
            account_or_shortcode: property.accountOrShortcode,
            late_penalty_percent: property.latePenaltyPercent,
            current_billing_period: property.currentBillingPeriod,
          })

          if (propertyError) {
            rollback(`Building could not be saved: ${propertyError.message}`)
            return
          }

          const { error: unitsError } = await client.from('units').insert(
            property.units.map((unit) => ({
              id: unit.id,
              user_id: userId,
              property_id: property.id,
              unit_number: unit.unitNumber,
              type: unit.type,
              rent_amount: unit.rentAmount,
              status: unit.status,
              tenant_name: unit.tenantName,
              tenant_phone: unit.tenantPhone,
              move_in_date: unit.moveInDate,
              deposit_amount: unit.depositAmount,
              water_meter_previous: unit.waterMeterPrevious,
              water_meter_current: unit.waterMeterCurrent,
              electricity_meter_previous: unit.electricityMeterPrevious,
              electricity_meter_current: unit.electricityMeterCurrent,
              meter_photo_verified: unit.meterPhotoVerified,
              meter_reading_at: unit.meterReadingAt,
              amount_paid: 0,
              arrears: unit.arrears,
              security_deposit_held: unit.securityDepositHeld,
              national_id: unit.nationalId,
              kra_pin: unit.kraPin,
              tenant_doc_url: unit.tenantDocUrl,
              secondary_phones: unit.secondaryPhones,
              bank_payer_name: unit.bankPayerName,
              opening_balance: unit.openingBalance,
            })),
          )

          if (unitsError) {
            rollback(`Units could not be saved: ${unitsError.message}`)
          }
        })()
      }

      return workspace
    },
    [activePropertyId, activeWorkspaceId, ownerDisplayName, user, workspaces],
  )

  const addProperty = useCallback(
    (input: AddPropertyInput, initialUnits: AddUnitInput[] = []): Property => {
      const name = input.name.trim()

      if (!name) {
        throw new Error('Building name is required.')
      }

      const preparedUnits = initialUnits.map(buildUnitFromInput)
      const seenUnitNumbers = new Set<string>()

      for (const unit of preparedUnits) {
        const key = unit.unitNumber.toUpperCase()

        if (seenUnitNumbers.has(key)) {
          throw new Error(`Unit ${unit.unitNumber} appears more than once.`)
        }

        seenUnitNumbers.add(key)
      }

      const location = input.location?.trim() || activeWorkspace.location || ''
      const property: Property = {
        id: createId('prop'),
        name,
        location,
        address: location,
        waterRatePerCubicMeter: Number.isFinite(input.waterRatePerCubicMeter)
          ? input.waterRatePerCubicMeter
          : 150,
        electricityBillingMode: input.electricityBillingMode ?? 'metered',
        electricityRatePerKwh:
          input.electricityRatePerKwh === null ||
          !Number.isFinite(input.electricityRatePerKwh)
            ? null
            : input.electricityRatePerKwh,
        fixedElectricityFee:
          input.fixedElectricityFee === undefined || input.fixedElectricityFee === null
            ? null
            : input.fixedElectricityFee,
        garbageFeeMonthly: Number.isFinite(input.garbageFeeMonthly)
          ? input.garbageFeeMonthly
          : 0,
        monthlyTrends: [],
        billingCycleStartedAt: null,
        plotOrBuildingNo: input.plotOrBuildingNo?.trim() ?? '',
        streetOrRoad: input.streetOrRoad?.trim() ?? '',
        areaOrEstate: input.areaOrEstate?.trim() ?? '',
        townAndCounty: input.townAndCounty?.trim() ?? '',
        contactPhone: input.contactPhone?.trim() ?? '',
        customRecurringCharges: normalizeCustomCharges(input.customRecurringCharges),
        settlementType: input.settlementType ?? 'paybill',
        payingBank: input.payingBank?.trim() ?? '',
        accountOrShortcode: input.accountOrShortcode?.trim() ?? '',
        latePenaltyPercent: Number.isFinite(input.latePenaltyPercent)
          ? Math.max(0, input.latePenaltyPercent as number)
          : 0,
        currentBillingPeriod: currentBillingPeriod(),
        units: preparedUnits,
      }
      const hasWorkspace = Boolean(activeWorkspace.id)
      const workspaceId = hasWorkspace ? activeWorkspace.id : createId('org')
      const previousWorkspaces = workspaces
      const previousWorkspaceId = activeWorkspaceId
      const previousPropertyId = activePropertyId
      const newWorkspace: Workspace | null = hasWorkspace
        ? null
        : {
            id: workspaceId,
            name: 'My Portfolio',
            portfolioName: 'My Portfolio',
            ownerName: ownerDisplayName,
            ownerEmail: user?.email ?? '',
            phone: '',
            location,
            plan: 'starter',
            createdAt: new Date().toISOString(),
            properties: [property],
          }

      setWorkspaces((current) =>
        newWorkspace
          ? [newWorkspace]
          : current.map((workspace) =>
              workspace.id === workspaceId
                ? { ...workspace, properties: [...workspace.properties, property] }
                : workspace,
            ),
      )
      setActiveWorkspaceId(workspaceId)
      setActivePropertyId(property.id)

      if (supabase && user) {
        const client = supabase
        const userId = user.id

        void (async () => {
          const rollback = (message: string) => {
            setWorkspaces(previousWorkspaces)
            setActiveWorkspaceId(previousWorkspaceId)
            setActivePropertyId(previousPropertyId)
            setSyncError(message)
          }

          if (newWorkspace) {
            const { error: accountError } = await client.from('owner_accounts').insert({
              id: newWorkspace.id,
              user_id: userId,
              name: newWorkspace.name,
              portfolio_name: newWorkspace.portfolioName,
              owner_name: newWorkspace.ownerName,
              owner_email: newWorkspace.ownerEmail,
              phone: newWorkspace.phone,
              location: newWorkspace.location,
              plan: newWorkspace.plan,
            })

            if (accountError) {
              rollback(`Owner portfolio could not be saved: ${accountError.message}`)
              return
            }
          }

          const { error: propertyError } = await client.from('properties').insert({
            id: property.id,
            user_id: userId,
            owner_id: userId,
            owner_name: ownerDisplayName,
            owner_account_id: workspaceId,
            name: property.name,
            location: property.location,
            address: property.address,
            water_rate_per_cubic_meter: property.waterRatePerCubicMeter,
            electricity_billing_mode: property.electricityBillingMode,
            electricity_rate_per_kwh: property.electricityRatePerKwh,
            fixed_electricity_fee: property.fixedElectricityFee,
            garbage_fee_monthly: property.garbageFeeMonthly,
            monthly_trends: property.monthlyTrends,
            billing_cycle_started_at: property.billingCycleStartedAt,
            plot_or_building_no: property.plotOrBuildingNo,
            street_or_road: property.streetOrRoad,
            area_or_estate: property.areaOrEstate,
            town_and_county: property.townAndCounty,
            contact_phone: property.contactPhone,
            custom_recurring_charges: property.customRecurringCharges,
            settlement_type: property.settlementType,
            paying_bank: property.payingBank,
            account_or_shortcode: property.accountOrShortcode,
            late_penalty_percent: property.latePenaltyPercent,
            current_billing_period: property.currentBillingPeriod,
          })

          if (propertyError) {
            rollback(`Building could not be saved: ${propertyError.message}`)
            return
          }

          if (property.units.length > 0) {
            const { error: unitsError } = await client.from('units').insert(
              property.units.map((unit) => ({
                id: unit.id,
                user_id: userId,
                property_id: property.id,
                unit_number: unit.unitNumber,
                floor: unit.floor,
                type: unit.type,
                rent_amount: unit.rentAmount,
                status: unit.status,
                tenant_name: unit.tenantName,
                tenant_phone: unit.tenantPhone,
                move_in_date: unit.moveInDate,
                deposit_amount: unit.depositAmount,
                water_meter_previous: unit.waterMeterPrevious,
                water_meter_current: unit.waterMeterCurrent,
                electricity_meter_previous: unit.electricityMeterPrevious,
                electricity_meter_current: unit.electricityMeterCurrent,
                meter_photo_verified: unit.meterPhotoVerified,
                meter_reading_at: unit.meterReadingAt,
                amount_paid: 0,
                arrears: unit.arrears,
                security_deposit_held: unit.securityDepositHeld,
                national_id: unit.nationalId,
                kra_pin: unit.kraPin,
                tenant_doc_url: unit.tenantDocUrl,
                secondary_phones: unit.secondaryPhones,
                bank_payer_name: unit.bankPayerName,
                opening_balance: unit.openingBalance,
              })),
            )

            if (unitsError) {
              rollback(`Units could not be saved: ${unitsError.message}`)
            }
          }
        })()
      }

      return property
    },
    [activePropertyId, activeWorkspace, activeWorkspaceId, ownerDisplayName, user, workspaces],
  )

  const updatePropertySettings = useCallback(
    (input: UpdatePropertyInput) => {
      const property = workspaces
        .flatMap((workspace) => workspace.properties)
        .find((candidate) => candidate.id === input.id)

      if (!property) {
        throw new Error('Building not found.')
      }

      const nextOwnerName = input.ownerName?.trim() ?? ''
      const targetWorkspace = workspaces.find((workspace) =>
        workspace.properties.some((candidate) => candidate.id === input.id),
      )
      const nextLocation =
        input.location !== undefined ? input.location.trim() : property.location
      const patched: Property = {
        ...property,
        name: input.name?.trim() || property.name,
        location: nextLocation,
        address: input.location !== undefined ? nextLocation : property.address,
        waterRatePerCubicMeter:
          input.waterRatePerCubicMeter !== undefined &&
          Number.isFinite(input.waterRatePerCubicMeter)
            ? Math.max(0, input.waterRatePerCubicMeter)
            : property.waterRatePerCubicMeter,
        electricityRatePerKwh:
          input.electricityRatePerKwh !== undefined
            ? input.electricityRatePerKwh
            : property.electricityRatePerKwh,
        garbageFeeMonthly:
          input.garbageFeeMonthly !== undefined &&
          Number.isFinite(input.garbageFeeMonthly)
            ? Math.max(0, input.garbageFeeMonthly)
            : property.garbageFeeMonthly,
        plotOrBuildingNo:
          input.plotOrBuildingNo !== undefined
            ? input.plotOrBuildingNo.trim()
            : property.plotOrBuildingNo,
        streetOrRoad:
          input.streetOrRoad !== undefined
            ? input.streetOrRoad.trim()
            : property.streetOrRoad,
        areaOrEstate:
          input.areaOrEstate !== undefined
            ? input.areaOrEstate.trim()
            : property.areaOrEstate,
        townAndCounty:
          input.townAndCounty !== undefined
            ? input.townAndCounty.trim()
            : property.townAndCounty,
        contactPhone:
          input.contactPhone !== undefined
            ? input.contactPhone.trim()
            : property.contactPhone,
        customRecurringCharges:
          input.customRecurringCharges !== undefined
            ? normalizeCustomCharges(input.customRecurringCharges)
            : property.customRecurringCharges,
        settlementType: input.settlementType ?? property.settlementType,
        payingBank:
          input.payingBank !== undefined ? input.payingBank.trim() : property.payingBank,
        accountOrShortcode:
          input.accountOrShortcode !== undefined
            ? input.accountOrShortcode.trim()
            : property.accountOrShortcode,
        latePenaltyPercent:
          input.latePenaltyPercent !== undefined &&
          Number.isFinite(input.latePenaltyPercent)
            ? Math.max(0, input.latePenaltyPercent)
            : property.latePenaltyPercent,
      }
      const previousWorkspaces = workspaces

      setWorkspaces((current) =>
        current.map((workspace) =>
          workspace.properties.some((candidate) => candidate.id === input.id)
            ? {
                ...workspace,
                ownerName: nextOwnerName || workspace.ownerName,
                properties: workspace.properties.map((candidate) =>
                  candidate.id === input.id ? patched : candidate,
                ),
              }
            : workspace,
        ),
      )

      if (supabase && user) {
        const client = supabase
        const targetAccountId = targetWorkspace?.id ?? ''

        void (async () => {
          if (nextOwnerName) {
            const { error: authError } = await client.auth.updateUser({
              data: { owner_name: nextOwnerName },
            })

            if (authError) {
              setWorkspaces(previousWorkspaces)
              setSyncError(`Owner name could not be updated: ${authError.message}`)
              return
            }

            if (targetAccountId) {
              const { error: accountError } = await client
                .from('owner_accounts')
                .update({ owner_name: nextOwnerName })
                .eq('id', targetAccountId)

              if (accountError) {
                setWorkspaces(previousWorkspaces)
                setSyncError(`Owner name could not be updated: ${accountError.message}`)
                return
              }
            }
          }

          const { error } = await client
            .from('properties')
            .update({
              name: patched.name,
              location: patched.location,
              address: patched.address,
              water_rate_per_cubic_meter: patched.waterRatePerCubicMeter,
              electricity_rate_per_kwh: patched.electricityRatePerKwh,
              garbage_fee_monthly: patched.garbageFeeMonthly,
              plot_or_building_no: patched.plotOrBuildingNo,
              street_or_road: patched.streetOrRoad,
              area_or_estate: patched.areaOrEstate,
              town_and_county: patched.townAndCounty,
              contact_phone: patched.contactPhone,
              custom_recurring_charges: patched.customRecurringCharges,
              settlement_type: patched.settlementType,
              paying_bank: patched.payingBank,
              account_or_shortcode: patched.accountOrShortcode,
              late_penalty_percent: patched.latePenaltyPercent,
              ...(nextOwnerName ? { owner_name: nextOwnerName } : {}),
            })
            .eq('id', input.id)

          if (error) {
            setWorkspaces(previousWorkspaces)
            setSyncError(`Building could not be updated: ${error.message}`)
          }
        })()
      }
    },
    [user, workspaces],
  )

  const addUnit = useCallback(
    (input: AddUnitInput): Unit => {
      if (!activeProperty.id) {
        throw new Error('Add a building before adding units.')
      }

      const unit = buildUnitFromInput(input)

      if (
        activeProperty.units.some(
          (candidate) =>
            candidate.unitNumber.toUpperCase() === unit.unitNumber.toUpperCase(),
        )
      ) {
        throw new Error(`Unit ${unit.unitNumber} already exists in ${activeProperty.name}.`)
      }

      const propertyId = activeProperty.id
      const previousWorkspaces = workspaces

      setWorkspaces((current) =>
        updateProperty(current, propertyId, (property) => ({
          ...property,
          units: [...property.units, unit],
        })),
      )

      if (supabase && user) {
        const client = supabase
        const userId = user.id

        void (async () => {
          const { error } = await client.from('units').insert({
            id: unit.id,
            user_id: userId,
            property_id: propertyId,
            unit_number: unit.unitNumber,
            floor: unit.floor,
            type: unit.type,
            rent_amount: unit.rentAmount,
            status: unit.status,
            tenant_name: unit.tenantName,
            tenant_phone: unit.tenantPhone,
            move_in_date: unit.moveInDate,
            deposit_amount: unit.depositAmount,
            water_meter_previous: unit.waterMeterPrevious,
            water_meter_current: unit.waterMeterCurrent,
            electricity_meter_previous: unit.electricityMeterPrevious,
            electricity_meter_current: unit.electricityMeterCurrent,
            meter_photo_verified: unit.meterPhotoVerified,
            meter_reading_at: unit.meterReadingAt,
            amount_paid: 0,
            arrears: unit.arrears,
            security_deposit_held: unit.securityDepositHeld,
            national_id: unit.nationalId,
            kra_pin: unit.kraPin,
            tenant_doc_url: unit.tenantDocUrl,
            secondary_phones: unit.secondaryPhones,
            bank_payer_name: unit.bankPayerName,
            opening_balance: unit.openingBalance,
          })

          if (error) {
            setWorkspaces(previousWorkspaces)
            setSyncError(`Unit could not be saved: ${error.message}`)
          }
        })()
      }

      return unit
    },
    [activeProperty, user, workspaces],
  )

  const bulkAddUnits = useCallback(
    (input: BulkUnitInput): BulkUnitResult => {
      if (!activeProperty.id) {
        throw new Error('Add a building before adding units.')
      }

      const blockPrefixes = [
        ...new Set(
          input.blockPrefix
            .split(',')
            .map((prefix) => prefix.trim().toUpperCase())
            .filter(Boolean),
        ),
      ]

      if (blockPrefixes.length === 0) {
        throw new Error('Block / floor prefix is required.')
      }

      if (
        !Number.isInteger(input.startNumber) ||
        !Number.isInteger(input.endNumber) ||
        input.startNumber < 1 ||
        input.endNumber < input.startNumber
      ) {
        throw new Error('Enter a valid number range (end must be at least the start).')
      }

      if ((input.endNumber - input.startNumber + 1) * blockPrefixes.length > 200) {
        throw new Error('Create at most 200 units at a time.')
      }

      if (!Number.isFinite(input.rentAmount) || input.rentAmount < 0) {
        throw new Error('Monthly base rent must be zero or greater.')
      }

      if (!Number.isFinite(input.garbageFeeMonthly) || input.garbageFeeMonthly < 0) {
        throw new Error('Monthly garbage fee must be zero or greater.')
      }

      const existingNumbers = new Set(
        activeProperty.units.map((unit) => unit.unitNumber.toUpperCase()),
      )
      const pendingNumbers = new Set<string>()
      const created: Unit[] = []
      const skipped: string[] = []

      for (const blockPrefix of blockPrefixes) {
        for (let index = input.startNumber; index <= input.endNumber; index += 1) {
          const unitNumber = `${blockPrefix}${index}`

          if (existingNumbers.has(unitNumber) || pendingNumbers.has(unitNumber)) {
            skipped.push(unitNumber)
            continue
          }

          pendingNumbers.add(unitNumber)
          created.push({
            id: createId('unit'),
            unitNumber,
            floor:
              input.floor !== undefined && Number.isFinite(input.floor)
                ? input.floor
                : deriveFloor(unitNumber),
            type: input.type?.trim() || 'Bedsitter',
            rentAmount: Math.round(input.rentAmount * 100) / 100,
            status: 'vacant',
            tenantName: null,
            tenantPhone: null,
            moveInDate: null,
            depositAmount: 0,
            waterMeterPrevious: 0,
            waterMeterCurrent: 0,
            electricityMeterPrevious: 0,
            electricityMeterCurrent: 0,
            meterPhotoVerified: false,
            meterReadingAt: null,
            arrears: 0,
            ...defaultUnitExtras(),
          })
        }
      }

      if (created.length === 0) {
        return { created, skipped }
      }

      const propertyId = activeProperty.id
      const previousWorkspaces = workspaces

      setWorkspaces((current) =>
        updateProperty(current, propertyId, (property) => ({
          ...property,
          garbageFeeMonthly: input.garbageFeeMonthly,
          electricityBillingMode: input.billingMode === 'flat' ? 'fixed' : 'metered',
          fixedElectricityFee:
            input.billingMode === 'flat'
              ? Math.max(0, input.flatElectricityFee ?? property.fixedElectricityFee ?? 0)
              : null,
          units: [...property.units, ...created],
        })),
      )

      if (supabase && user) {
        const client = supabase
        const userId = user.id

        void (async () => {
          const unitRows = created.map((unit) => ({
            id: unit.id,
            user_id: userId,
            property_id: propertyId,
            unit_number: unit.unitNumber,
            floor: unit.floor,
            type: unit.type,
            rent_amount: unit.rentAmount,
            status: unit.status,
            tenant_name: unit.tenantName,
            tenant_phone: unit.tenantPhone,
            move_in_date: unit.moveInDate,
            deposit_amount: unit.depositAmount,
            water_meter_previous: unit.waterMeterPrevious,
            water_meter_current: unit.waterMeterCurrent,
            electricity_meter_previous: unit.electricityMeterPrevious,
            electricity_meter_current: unit.electricityMeterCurrent,
            meter_photo_verified: unit.meterPhotoVerified,
            meter_reading_at: unit.meterReadingAt,
            amount_paid: 0,
            security_deposit_held: unit.securityDepositHeld,
            national_id: unit.nationalId,
            kra_pin: unit.kraPin,
            tenant_doc_url: unit.tenantDocUrl,
            secondary_phones: unit.secondaryPhones,
            bank_payer_name: unit.bankPayerName,
            opening_balance: unit.openingBalance,
          }))

          // The live policy checks owner_id against the signed-in user, and
          // building_id is the canonical building column. Older deployments
          // only have user_id/property_id, so drop an optional column when
          // Supabase reports it as missing instead of failing the whole save.
          let ownershipColumns: Record<string, string> = {
            owner_id: userId,
            building_id: propertyId,
          }
          let result = await client
            .from('units')
            .insert(unitRows.map((row) => ({ ...row, ...ownershipColumns })))
            .select()

          while (result.error) {
            const message = result.error.message
            const missingColumn = (['building_id', 'owner_id'] as const).find(
              (column) => column in ownershipColumns && isMissingColumnError(message, column),
            )

            if (!missingColumn) {
              break
            }

            const nextColumns = { ...ownershipColumns }
            delete nextColumns[missingColumn]
            ownershipColumns = nextColumns
            result = await client
              .from('units')
              .insert(unitRows.map((row) => ({ ...row, ...ownershipColumns })))
              .select()
          }

          const { data, error } = result

          if (error) {
            setWorkspaces(previousWorkspaces)
            setSyncError(`Bulk units could not be saved: ${error.message}`)
            return
          }

          const savedUnits = new Map<string, Unit>(
            ((data ?? []) as UnitRow[]).map((row): [string, Unit] => [
              row.id,
              rowToUnit(row),
            ]),
          )

          if (savedUnits.size > 0) {
            setWorkspaces((current) =>
              updateProperty(current, propertyId, (property) => ({
                ...property,
                units: property.units.map((unit) => savedUnits.get(unit.id) ?? unit),
              })),
            )
          }
        })()
      }

      return { created, skipped }
    },
    [activeProperty, user, workspaces],
  )

  const updateUnitDetails = useCallback(
    (unitId: string, input: UpdateUnitInput) => {
      const existing = findUnit(workspaces, unitId)

      if (!existing) {
        throw new Error('Unit not found.')
      }

      const nextUnitNumber =
        (input.unitNumber ? sanitizeText(input.unitNumber, 20) : '') || existing.unitNumber
      const propertyWithUnit = workspaces
        .flatMap((workspace) => workspace.properties)
        .find((property) => property.units.some((unit) => unit.id === unitId))

      if (
        propertyWithUnit?.units.some(
          (unit) => unit.id !== unitId && unit.unitNumber === nextUnitNumber,
        )
      ) {
        throw new Error(`Unit ${nextUnitNumber} already exists in this building.`)
      }

      const nextStatus = input.status ?? existing.status
      const isOccupied = nextStatus === 'occupied'
      const nextTenantName =
        input.tenantName !== undefined
          ? sanitizeText(input.tenantName ?? '', 80) || null
          : existing.tenantName
      const nextTenantPhone =
        input.tenantPhone !== undefined
          ? input.tenantPhone?.trim() || null
          : existing.tenantPhone

      if (isOccupied && !nextTenantName) {
        throw new Error('Occupied units need a tenant name.')
      }

      const waterBaseline =
        input.waterMeterBaseline !== undefined && Number.isFinite(input.waterMeterBaseline)
          ? Math.max(0, input.waterMeterBaseline)
          : null
      const electricityBaseline =
        input.electricityMeterBaseline !== undefined &&
        Number.isFinite(input.electricityMeterBaseline)
          ? Math.max(0, input.electricityMeterBaseline)
          : null
      const rentAmount =
        input.rentAmount !== undefined && Number.isFinite(input.rentAmount)
          ? Math.max(0, input.rentAmount)
          : existing.rentAmount
      const patched: Unit = {
        ...existing,
        unitNumber: nextUnitNumber,
        floor: input.floor && input.floor > 0 ? input.floor : existing.floor,
        type: input.type?.trim() || existing.type,
        rentAmount,
        depositAmount:
          input.depositAmount !== undefined && Number.isFinite(input.depositAmount)
            ? Math.max(0, input.depositAmount)
            : existing.depositAmount,
        status: nextStatus,
        tenantName: isOccupied ? nextTenantName : null,
        tenantPhone: isOccupied ? nextTenantPhone : null,
        moveInDate:
          input.moveInDate !== undefined
            ? input.moveInDate
            : isOccupied
              ? existing.moveInDate ?? new Date().toISOString().slice(0, 10)
              : null,
        waterMeterPrevious: waterBaseline ?? existing.waterMeterPrevious,
        waterMeterCurrent:
          waterBaseline !== null
            ? Math.max(waterBaseline, existing.waterMeterCurrent)
            : existing.waterMeterCurrent,
        electricityMeterPrevious: electricityBaseline ?? existing.electricityMeterPrevious,
        electricityMeterCurrent:
          electricityBaseline !== null
            ? Math.max(electricityBaseline, existing.electricityMeterCurrent)
            : existing.electricityMeterCurrent,
        securityDepositHeld:
          input.securityDepositHeld !== undefined &&
          Number.isFinite(input.securityDepositHeld)
            ? Math.max(0, input.securityDepositHeld)
            : existing.securityDepositHeld,
        nationalId:
          input.nationalId !== undefined
            ? input.nationalId.trim()
            : existing.nationalId,
        kraPin: input.kraPin !== undefined ? input.kraPin.trim() : existing.kraPin,
        tenantDocUrl:
          input.tenantDocUrl !== undefined
            ? input.tenantDocUrl.trim()
            : existing.tenantDocUrl,
        secondaryPhones:
          input.secondaryPhones !== undefined
            ? normalizeStringArray(input.secondaryPhones)
            : existing.secondaryPhones,
        bankPayerName:
          input.bankPayerName !== undefined
            ? input.bankPayerName.trim()
            : existing.bankPayerName,
        openingBalance:
          input.openingBalance !== undefined && Number.isFinite(input.openingBalance)
            ? input.openingBalance
            : existing.openingBalance,
      }
      const previousWorkspaces = workspaces

      setWorkspaces((current) => updateUnit(current, unitId, () => patched))

      const changes: string[] = []

      if (existing.unitNumber !== patched.unitNumber) {
        changes.push(`unit code ${existing.unitNumber} → ${patched.unitNumber}`)
      }

      if (existing.status !== patched.status) {
        changes.push(`status ${existing.status} → ${patched.status}`)
      }

      if (existing.tenantName !== patched.tenantName) {
        changes.push(
          `tenant ${existing.tenantName ?? 'none'} → ${patched.tenantName ?? 'none'}`,
        )
      }

      if (existing.rentAmount !== patched.rentAmount) {
        changes.push(
          `rent ${formatKes(existing.rentAmount)} → ${formatKes(patched.rentAmount)}`,
        )
      }

      if (
        existing.waterMeterCurrent !== patched.waterMeterCurrent ||
        existing.electricityMeterCurrent !== patched.electricityMeterCurrent
      ) {
        changes.push('meter baselines updated')
      }

      if (existing.openingBalance !== patched.openingBalance) {
        changes.push('opening balance updated')
      }

      logAudit({
        buildingId: propertyWithUnit?.id ?? activeProperty.id,
        unitId,
        unitCode: patched.unitNumber,
        actionType: 'unit_update',
        summary: `Unit ${patched.unitNumber} updated: ${
          changes.length > 0 ? changes.join('; ') : 'details saved'
        }.`,
      })

      if (supabase && user) {
        const client = supabase

        void (async () => {
          const { error } = await client
            .from('units')
            .update({
              unit_number: patched.unitNumber,
              floor: patched.floor,
              type: patched.type,
              rent_amount: patched.rentAmount,
              deposit_amount: patched.depositAmount,
              status: patched.status,
              tenant_name: patched.tenantName,
              tenant_phone: patched.tenantPhone,
              move_in_date: patched.moveInDate,
              water_meter_previous: patched.waterMeterPrevious,
              water_meter_current: patched.waterMeterCurrent,
              electricity_meter_previous: patched.electricityMeterPrevious,
              electricity_meter_current: patched.electricityMeterCurrent,
              security_deposit_held: patched.securityDepositHeld,
              national_id: patched.nationalId,
              kra_pin: patched.kraPin,
              tenant_doc_url: patched.tenantDocUrl,
              secondary_phones: patched.secondaryPhones,
              bank_payer_name: patched.bankPayerName,
              opening_balance: patched.openingBalance,
            })
            .eq('id', unitId)

          if (error) {
            setWorkspaces(previousWorkspaces)
            setSyncError(`Unit could not be updated: ${error.message}`)
          }
        })()
      }
    },
    [activeProperty.id, logAudit, user, workspaces],
  )

  const vacateUnit = useCallback(
    (unitId: string, settlement: VacateSettlementInput): VacateSettlementResult => {
      const existing = findUnit(workspaces, unitId)

      if (!existing) {
        throw new Error('Unit not found.')
      }

      const finiteOrZero = (value: number): number =>
        Number.isFinite(value) ? Math.max(0, roundMoney(value)) : 0
      const finalWaterReading = Number.isFinite(settlement.finalWaterReading)
        ? settlement.finalWaterReading
        : existing.waterMeterCurrent
      const finalElectricityReading = Number.isFinite(settlement.finalElectricityReading)
        ? settlement.finalElectricityReading
        : existing.electricityMeterCurrent

      if (finalWaterReading < existing.waterMeterPrevious) {
        throw new Error(
          `Final water reading (${finalWaterReading}) cannot be below the previous baseline (${existing.waterMeterPrevious}).`,
        )
      }

      if (finalElectricityReading < existing.electricityMeterPrevious) {
        throw new Error(
          `Final KPLC reading (${finalElectricityReading}) cannot be below the previous baseline (${existing.electricityMeterPrevious}).`,
        )
      }

      const waterCharge = finiteOrZero(settlement.waterCharge)
      const electricityCharge = finiteOrZero(settlement.electricityCharge)
      const outstandingRent = roundMoney(settlement.outstandingRent)
      const deductions = finiteOrZero(settlement.deductions)
      const depositHeld = finiteOrZero(settlement.securityDepositHeld)
      const totalCharges = roundMoney(
        waterCharge + electricityCharge + outstandingRent + deductions,
      )
      const netSettlement = roundMoney(depositHeld - totalCharges)
      const settledAt = new Date().toISOString()
      const clearanceReference = `CLR-${existing.unitNumber}-${Date.now()
        .toString(36)
        .slice(-6)
        .toUpperCase()}`
      const tenantName = existing.tenantName ?? 'Tenant'
      const tenantPhone = existing.tenantPhone ?? ''
      const result: VacateSettlementResult = {
        unitId,
        unitNumber: existing.unitNumber,
        tenantName,
        tenantPhone,
        moveOutDate: settlement.moveOutDate,
        settledAt,
        clearanceReference,
        waterReadingPrevious: existing.waterMeterPrevious,
        waterReadingFinal: finalWaterReading,
        electricityReadingPrevious: existing.electricityMeterPrevious,
        electricityReadingFinal: finalElectricityReading,
        waterCharge,
        electricityCharge,
        outstandingRent,
        deductions,
        deductionNotes: settlement.deductionNotes.trim(),
        totalCharges,
        depositHeld,
        netSettlement,
      }
      const previousWorkspaces = workspaces
      const previousArrears = openingArrears
      const previousPayments = payments
      const vacated: Unit = {
        ...existing,
        status: 'vacant',
        tenantName: null,
        tenantPhone: null,
        moveInDate: null,
        waterMeterPrevious: finalWaterReading,
        waterMeterCurrent: finalWaterReading,
        electricityMeterPrevious: finalElectricityReading,
        electricityMeterCurrent: finalElectricityReading,
        meterPhotoVerified: false,
        meterReadingAt: null,
        arrears: 0,
        securityDepositHeld: 0,
        nationalId: '',
        kraPin: '',
        tenantDocUrl: '',
        secondaryPhones: [],
        bankPayerName: '',
        openingBalance: 0,
      }
      const ledgerPayment: Payment = {
        id: createUuid(),
        unitId,
        amount: netSettlement < 0 ? roundMoney(-netSettlement) : 0,
        reference: clearanceReference,
        method: 'Cash',
        date: settledAt,
        recordedBy: activeWorkspace.ownerName,
      }

      setWorkspaces((current) => updateUnit(current, unitId, () => vacated))
      setPayments((current) => [...current, ledgerPayment])

      if (openingArrears[unitId]) {
        setOpeningArrears((current) => {
          const next = { ...current }
          delete next[unitId]
          return next
        })
      }

      if (supabase && user) {
        const client = supabase
        const userId = user.id
        const propertyId = findPropertyId(workspaces, unitId)

        void (async () => {
          const { error } = await client
            .from('units')
            .update({
              status: 'vacant',
              tenant_name: null,
              tenant_phone: null,
              move_in_date: null,
              water_meter_previous: vacated.waterMeterPrevious,
              water_meter_current: vacated.waterMeterCurrent,
              electricity_meter_previous: vacated.electricityMeterPrevious,
              electricity_meter_current: vacated.electricityMeterCurrent,
              meter_photo_verified: false,
              meter_reading_at: null,
              amount_paid: 0,
              arrears: 0,
              security_deposit_held: 0,
              national_id: '',
              kra_pin: '',
              tenant_doc_url: '',
              secondary_phones: [],
              bank_payer_name: '',
              opening_balance: 0,
            })
            .eq('id', unitId)

          if (error) {
            setWorkspaces(previousWorkspaces)
            setOpeningArrears(previousArrears)
            setPayments(previousPayments)
            setSyncError(`Unit could not be marked vacant: ${error.message}`)
            return
          }

          const { error: ledgerError } = await client.from('payments').insert({
            id: ledgerPayment.id,
            user_id: userId,
            unit_id: unitId,
            property_id: propertyId,
            amount: ledgerPayment.amount,
            reference: ledgerPayment.reference,
            method: ledgerPayment.method,
            paid_at: ledgerPayment.date,
            recorded_by: ledgerPayment.recordedBy,
          })

          if (ledgerError) {
            setPayments(previousPayments)
            setSyncError(
              `Unit was vacated but the clearance statement could not be saved: ${ledgerError.message}`,
            )
          }
        })()
      }

      logAudit({
        buildingId: findPropertyId(workspaces, unitId) ?? activeProperty.id,
        unitId,
        unitCode: existing.unitNumber,
        actionType: 'move_out',
        summary: `Unit ${existing.unitNumber} vacated (${tenantName}) · clearance ${clearanceReference} · net settlement ${formatKes(
          Math.abs(netSettlement),
        )} ${netSettlement >= 0 ? 'refunded' : 'due'}.`,
      })

      return result
    },
    [
      activeProperty.id,
      activeWorkspace.ownerName,
      logAudit,
      openingArrears,
      payments,
      user,
      workspaces,
    ],
  )

  const deleteUnitById = useCallback(
    (unitId: string) => {
      if (!findUnit(workspaces, unitId)) {
        throw new Error('Unit not found.')
      }

      const previousWorkspaces = workspaces
      const previousPayments = payments
      const previousArrears = openingArrears

      setWorkspaces((current) => removeUnit(current, unitId))
      setPayments((current) => current.filter((payment) => payment.unitId !== unitId))

      if (openingArrears[unitId]) {
        setOpeningArrears((current) => {
          const next = { ...current }
          delete next[unitId]
          return next
        })
      }

      if (inspectUnitId === unitId) {
        setInspectUnitId(null)
      }

      if (supabase && user) {
        const client = supabase

        void (async () => {
          const { error } = await client.from('units').delete().eq('id', unitId)

          if (error) {
            setWorkspaces(previousWorkspaces)
            setPayments(previousPayments)
            setOpeningArrears(previousArrears)
            setSyncError(`Unit could not be deleted: ${error.message}`)
          }
        })()
      }
    },
    [inspectUnitId, openingArrears, payments, user, workspaces],
  )

  const previewBillingCycle = useCallback((): BillingCycleSummary => {
    const units = activeUnitBillings
      .filter((billing) => billing.unit.status === 'occupied')
      .map((billing) => ({
        unitId: billing.unit.id,
        unitNumber: billing.unit.unitNumber,
        tenantName: billing.unit.tenantName,
        totalBilled: billing.totalBilled,
        totalPaid: billing.totalPaid,
        arrearsRollingForward:
          Math.round(Math.max(0, billing.totalBilled - billing.totalPaid) * 100) / 100,
      }))

    return {
      propertyId: activeProperty.id,
      propertyName: activeProperty.name,
      occupiedUnits: units.length,
      totalArrearsRollingForward:
        Math.round(units.reduce((sum, unit) => sum + unit.arrearsRollingForward, 0) * 100) /
        100,
      units,
    }
  }, [activeProperty.id, activeProperty.name, activeUnitBillings])

  const startNewBillingCycle = useCallback(
    async (requestedPeriod?: string): Promise<BillingCycleSummary> => {
    const property = activeProperty
    const targetPeriod = requestedPeriod?.trim() || currentBillingPeriod()

    if (!/^\d{4}-\d{2}$/.test(targetPeriod)) {
      throw new Error('Choose a valid billing period (YYYY-MM).')
    }

    if (!property.id) {
      throw new Error('Add a building before closing the month.')
    }

    if (property.currentBillingPeriod && property.currentBillingPeriod >= targetPeriod) {
      throw new Error(
        `${property.name} is already in the ${targetPeriod} billing period. Nothing was rolled.`,
      )
    }

    if (billingRollovers.some((rollover) => rollover.billingPeriod === targetPeriod)) {
      throw new Error(
        `The ${targetPeriod} billing rollover has already run. Nothing was rolled.`,
      )
    }

    const summary = previewBillingCycle()

    if (summary.occupiedUnits === 0) {
      throw new Error('This building has no occupied units to roll over.')
    }

    const startedAt = new Date().toISOString()
    const rolledByUnit = new Map(
      summary.units.map((unit) => [unit.unitId, unit.arrearsRollingForward]),
    )
    const previousWorkspaces = workspaces
    const previousArrears = openingArrears

    setWorkspaces((current) =>
      updateProperty(current, property.id, (currentProperty) => ({
        ...currentProperty,
        billingCycleStartedAt: startedAt,
        currentBillingPeriod: targetPeriod,
        units: currentProperty.units.map((unit) => {
          if (unit.status !== 'occupied') {
            return unit
          }

          return {
            ...unit,
            arrears: rolledByUnit.get(unit.id) ?? 0,
            waterMeterPrevious: unit.waterMeterCurrent,
            electricityMeterPrevious: unit.electricityMeterCurrent,
          }
        }),
      })),
    )
    setOpeningArrears((current) => {
      const next = { ...current }

      for (const unitId of rolledByUnit.keys()) {
        delete next[unitId]
      }

      return next
    })

    if (!supabase || !user) {
      return summary
    }

    const client = supabase
    const unitsById = new Map(property.units.map((unit) => [unit.id, unit]))
    const previousAmountPaid = (unitId: string): number =>
      payments
        .filter(
          (payment) =>
            payment.unitId === unitId && isPaymentInCycle(property, payment),
        )
        .reduce((sum, payment) => sum + payment.amount, 0)

    const { error: propertyError } = await client
      .from('properties')
      .update({
        billing_cycle_started_at: startedAt,
        current_billing_period: targetPeriod,
      })
      .eq('id', property.id)

    if (propertyError) {
      setWorkspaces(previousWorkspaces)
      setOpeningArrears(previousArrears)
      setSyncError(`Billing cycle could not be saved: ${propertyError.message}`)
      throw new Error(propertyError.message)
    }

    const rolledUnitIds: string[] = []

    for (const [unitId, arrears] of rolledByUnit) {
      const unit = unitsById.get(unitId)

      if (!unit) {
        continue
      }

      const { error: unitError } = await client
        .from('units')
        .update({
          arrears,
          water_meter_previous: unit.waterMeterCurrent,
          electricity_meter_previous: unit.electricityMeterCurrent,
          amount_paid: 0,
        })
        .eq('id', unitId)

      if (unitError) {
        for (const rolledId of rolledUnitIds) {
          const rolledUnit = unitsById.get(rolledId)

          if (!rolledUnit) {
            continue
          }

          await client
            .from('units')
            .update({
              arrears: rolledUnit.arrears,
              water_meter_previous: rolledUnit.waterMeterPrevious,
              electricity_meter_previous: rolledUnit.electricityMeterPrevious,
              amount_paid: previousAmountPaid(rolledId),
            })
            .eq('id', rolledId)
        }

        await client
          .from('properties')
          .update({
            billing_cycle_started_at: property.billingCycleStartedAt,
            current_billing_period: property.currentBillingPeriod,
          })
          .eq('id', property.id)
        setWorkspaces(previousWorkspaces)
        setOpeningArrears(previousArrears)
        setSyncError(
          `Billing cycle could not be applied to every unit: ${unitError.message}`,
        )
        throw new Error(unitError.message)
      }

      rolledUnitIds.push(unitId)
    }

    return summary
  }, [
    activeProperty,
    billingRollovers,
    openingArrears,
    payments,
    previewBillingCycle,
    user,
    workspaces,
  ])

  const previewMonthEndRollover = useCallback((): MonthEndRolloverPreview => {
    return buildMonthEndRolloverPreview({
      workspaces,
      payments,
      openingArrears,
      targetPeriod: currentBillingPeriod(),
    })
  }, [openingArrears, payments, workspaces])

  const runMonthEndRollover = useCallback(async (): Promise<MonthEndRolloverResult> => {
    const targetPeriod = currentBillingPeriod()
    const existing = billingRollovers.find(
      (rollover) => rollover.billingPeriod === targetPeriod,
    )
    const preview = buildMonthEndRolloverPreview({
      workspaces,
      payments,
      openingArrears,
      targetPeriod,
    })
    const rolledAt = new Date().toISOString()

    if (existing) {
      return {
        alreadyRan: true,
        period: targetPeriod,
        unitsRolled: existing.unitsRolled,
        totalArrearsCarried: existing.totalArrearsCarried,
        ranAt: existing.ranAt,
      }
    }

    if (preview.buildingsToRoll === 0) {
      return {
        alreadyRan: true,
        period: targetPeriod,
        unitsRolled: 0,
        totalArrearsCarried: 0,
        ranAt: rolledAt,
      }
    }

    let result: MonthEndRolloverResult

    if (supabase && user) {
      const { data, error } = await supabase.rpc('run_monthly_billing_rollover', {
        p_target_period: targetPeriod,
      })

      if (error) {
        throw new Error(error.message)
      }

      const record = (data ?? {}) as {
        already_ran?: boolean
        billing_period?: string
        units_rolled?: number
        total_arrears_carried?: number
        ran_at?: string
      }

      result = {
        alreadyRan: record.already_ran === true,
        period: record.billing_period ?? targetPeriod,
        unitsRolled: Number(record.units_rolled ?? 0),
        totalArrearsCarried: Number(record.total_arrears_carried ?? 0),
        ranAt: typeof record.ran_at === 'string' ? record.ran_at : rolledAt,
      }
    } else {
      // Demo Mode: the rollover stays in local state, never Supabase.
      result = {
        alreadyRan: false,
        period: targetPeriod,
        unitsRolled: preview.occupiedUnits,
        totalArrearsCarried: preview.totalArrearsCarryingForward,
        ranAt: rolledAt,
      }
    }

    setBillingRollovers((current) => [
      ...current.filter((rollover) => rollover.billingPeriod !== targetPeriod),
      {
        id: createUuid(),
        userId: user?.id ?? null,
        billingPeriod: targetPeriod,
        unitsRolled: result.unitsRolled,
        totalArrearsCarried: result.totalArrearsCarried,
        ranAt: result.ranAt,
      },
    ])

    if (!result.alreadyRan) {
      const rolled = rolloverWorkspacesForPeriod(
        workspaces,
        payments,
        openingArrears,
        targetPeriod,
        rolledAt,
      )

      setWorkspaces(rolled.workspaces)

      if (rolled.rolledUnitIds.length > 0) {
        setOpeningArrears((current) => {
          const next = { ...current }
          let changed = false

          for (const unitId of rolled.rolledUnitIds) {
            if (unitId in next) {
              delete next[unitId]
              changed = true
            }
          }

          return changed ? next : current
        })
      }

      logAudit({
        buildingId: activeProperty.id,
        actionType: 'unit_update',
        summary: `Month-end rollover for ${targetPeriod}: ${result.unitsRolled} units rolled, ${formatKes(result.totalArrearsCarried)} carried forward.`,
      })
    }

    return result
  }, [
    activeProperty.id,
    billingRollovers,
    logAudit,
    openingArrears,
    payments,
    user,
    workspaces,
  ])

  const clearSamplePortfolio = useCallback(async () => {
    const previousWorkspaces = workspaces
    const previousPayments = payments
    const previousExpenses = expenses
    const previousPropertyExpenses = propertyExpenses
    const previousUnitMeterReadings = unitMeterReadings
    const previousMaintenance = maintenanceTickets
    const previousArrears = openingArrears
    const previousWorkspaceId = activeWorkspaceId
    const previousPropertyId = activePropertyId

    clearedPortfolioRef.current = true
    clearedUserIdRef.current = user?.id ?? null
    setWorkspaces([])
    setPayments([])
    setExpenses([])
    setMaintenanceTickets([])
    setTenancyAgreements([])
    setMoveOutSettlements([])
    setMasterUtilityBills([])
    setPropertyExpenses([])
    setUnitMeterReadings([])
    setUnitPhotos([])
    setRentalApplications([])
    setBillingRollovers([])
    setOpeningArrears({})
    setActiveWorkspaceId('')
    setActivePropertyId('')
    setInspectUnitId(null)
    setSyncError(null)

    if (!supabase || !user) {
      return
    }

    const client = supabase
    const userId = user.id
    const { error: accountError } = await client
      .from('owner_accounts')
      .delete()
      .eq('user_id', userId)
    const { error: propertyExpenseError } = await client
      .from('property_expenses')
      .delete()
      .eq('user_id', userId)
    const { error: meterReadingError } = await client
      .from('unit_meter_readings')
      .delete()
      .eq('user_id', userId)
    const error =
      accountError ??
      (propertyExpenseError && !isMissingTableError(propertyExpenseError.message)
        ? propertyExpenseError
        : null) ??
      (meterReadingError && !isMissingTableError(meterReadingError.message)
        ? meterReadingError
        : null)

    if (error) {
      clearedPortfolioRef.current = false
      clearedUserIdRef.current = null
      setWorkspaces(previousWorkspaces)
      setPayments(previousPayments)
      setExpenses(previousExpenses)
      setPropertyExpenses(previousPropertyExpenses)
      setUnitMeterReadings(previousUnitMeterReadings)
      setMaintenanceTickets(previousMaintenance)
      setOpeningArrears(previousArrears)
      setActiveWorkspaceId(previousWorkspaceId)
      setActivePropertyId(previousPropertyId)
      setSyncError(`Sample portfolio could not be cleared: ${error.message}`)
    }
  }, [
    activePropertyId,
    activeWorkspaceId,
    expenses,
    maintenanceTickets,
    openingArrears,
    payments,
    propertyExpenses,
    unitMeterReadings,
    user,
    workspaces,
  ])

  const resetWorkspaceData = useCallback(async () => {
    if (!supabase || !user) {
      clearedPortfolioRef.current = true
      clearedUserIdRef.current = null
      setWorkspaces([])
      setPayments([])
      setExpenses([])
      setMaintenanceTickets([])
      setTenancyAgreements([])
      setMoveOutSettlements([])
      setMasterUtilityBills([])
      setPropertyExpenses([])
      setUnitMeterReadings([])
      setUnitPhotos([])
      setRentalApplications([])
      setBillingRollovers([])
      setCaretakerStaff([])
      setAuditLog([])
      setCaretakerSessionState(null)
      setOpeningArrears({})
      setActiveWorkspaceId('')
      setActivePropertyId('')
      setInspectUnitId(null)
      setSyncError(null)
      return
    }

    const client = supabase
    const userId = user.id
    const { data: propertyData, error: propertyFetchError } = await client
      .from('properties')
      .select('id')
      .eq('user_id', userId)

    if (propertyFetchError) {
      setSyncError(`Workspace could not be reset: ${propertyFetchError.message}`)
      throw new Error(propertyFetchError.message)
    }

    const propertyIds = ((propertyData ?? []) as { id: string }[]).map((row) => row.id)

    if (propertyIds.length > 0) {
      const [
        unitsResult,
        paymentsResult,
        expensesResult,
        maintenanceResult,
        auditResult,
        settlementResult,
        masterBillResult,
        propertyExpenseResult,
        meterReadingResult,
        applicationResult,
        rolloverResult,
        unitPhotoResult,
      ] = await Promise.all([
        client.from('units').delete().in('property_id', propertyIds),
        client.from('payments').delete().in('property_id', propertyIds),
        client.from('expenses').delete().in('property_id', propertyIds),
        client.from('maintenance_tickets').delete().in('property_id', propertyIds),
        client.from('activity_audit_logs').delete().in('property_id', propertyIds),
        client.from('move_out_settlements').delete().eq('user_id', userId),
        client.from('master_utility_bills').delete().eq('user_id', userId),
        client.from('property_expenses').delete().eq('user_id', userId),
        client.from('unit_meter_readings').delete().eq('user_id', userId),
        client.from('rental_applications').delete().eq('user_id', userId),
        client.from('billing_rollovers').delete().eq('user_id', userId),
        client.from('unit_photos').delete().eq('user_id', userId),
      ])
      const caretakerResult = await deleteCaretakerStaffForBuildings(
        client,
        propertyIds,
      )
      const missingTableError = (error: { message: string } | null) =>
        error && !isMissingTableError(error.message) ? error : null
      const cleanupError =
        unitsResult.error ??
        paymentsResult.error ??
        expensesResult.error ??
        missingTableError(maintenanceResult.error) ??
        missingTableError(caretakerResult.error) ??
        missingTableError(settlementResult.error) ??
        missingTableError(masterBillResult.error) ??
        missingTableError(propertyExpenseResult.error) ??
        missingTableError(meterReadingResult.error) ??
        missingTableError(applicationResult.error) ??
        missingTableError(rolloverResult.error) ??
        missingTableError(unitPhotoResult.error) ??
        missingTableError(auditResult.error)

      if (cleanupError) {
        setSyncError(`Workspace could not be reset: ${cleanupError.message}`)
        throw new Error(cleanupError.message)
      }
    }

    const { error: propertyDeleteError } = await client
      .from('properties')
      .delete()
      .eq('user_id', userId)

    if (propertyDeleteError) {
      setSyncError(`Workspace could not be reset: ${propertyDeleteError.message}`)
      throw new Error(propertyDeleteError.message)
    }

    const { error: accountDeleteError } = await client
      .from('owner_accounts')
      .delete()
      .eq('user_id', userId)

    if (accountDeleteError) {
      setSyncError(`Workspace could not be reset: ${accountDeleteError.message}`)
      throw new Error(accountDeleteError.message)
    }

    clearedPortfolioRef.current = true
    clearedUserIdRef.current = userId
    setWorkspaces([])
    setPayments([])
    setExpenses([])
    setMaintenanceTickets([])
    setTenancyAgreements([])
    setMoveOutSettlements([])
    setMasterUtilityBills([])
    setPropertyExpenses([])
    setUnitMeterReadings([])
    setUnitPhotos([])
    setRentalApplications([])
    setBillingRollovers([])
    setCaretakerStaff([])
    setAuditLog([])
    setCaretakerSessionState(null)
    setOpeningArrears({})
    setActiveWorkspaceId('')
    setActivePropertyId('')
    setInspectUnitId(null)
    setSyncError(null)
  }, [user])

  const value: KodiContextValue = {
    activePage,
    setActivePage,
    activeRole,
    setActiveRole,
    authResolved,
    demoMode,
    enterDemoMode,
    caretakerLocked,
    lockToCaretakerMode,
    unlockLandlordAccess,
    caretakerPin,
    updateCaretakerPin,
    caretakerStaff,
    addCaretakerStaff,
    setCaretakerStaffActive,
    resetCaretakerPin,
    caretakerSession,
    startCaretakerSession,
    endCaretakerSession,
    auditLog,
    logAudit,
    activeBuildingId: activeProperty.id,
    dashboardSection,
    setDashboardSection,
    dashboardUnitsFocus,
    dashboardUnitsFocusToken,
    focusDashboardUnits,
    workspaces,
    activeWorkspace,
    ownerDisplayName,
    activeProperty,
    activeWorkspaceBillings,
    activePropertyBilling,
    activeUnitBillings,
    activePropertyMetrics,
    payments,
    expenses,
    propertyExpenses,
    savePropertyExpense,
    deletePropertyExpense,
    maintenanceTickets,
    syncMaintenanceTickets,
    syncUnitPayments,
    tenancyAgreements,
    getTenancyAgreement,
    loadTenancyAgreement,
    saveTenancyAgreement,
    moveOutSettlements,
    getMoveOutSettlement,
    saveMoveOutSettlement,
    finalizeMoveOutSettlement,
    loadMoveOutSettlement,
    acknowledgeMoveOutSettlement,
    completeMoveOutSettlement,
    masterUtilityBills,
    getMasterUtilityBill,
    saveMasterUtilityBill,
    rentalApplications,
    submitRentalApplication,
    updateRentalApplicationStatus,
    unitPhotos,
    getUnitPhotos,
    addUnitPhoto,
    updateUnitPhoto,
    deleteUnitPhoto,
    submitMaintenanceTicket,
    updateMaintenanceTicket,
    tenantPortal,
    openTenantPortal,
    closeTenantPortal,
    publicListing,
    openPublicListing,
    closePublicListing,
    verifiedTenantPhone,
    loadVerifiedTenantPortal,
    clearVerifiedTenantPortal,
    receiptPaymentId,
    openReceipt,
    closeReceipt,
    inspectUnitId,
    inspectUnit,
    clearInspectUnit,
    selectWorkspace,
    selectProperty,
    getUnitBilling,
    getUnitBillingFor,
    createWorkspace,
    recordPayment,
    deletePayment,
    resetTenantAccount,
    previewBillingCycle,
    startNewBillingCycle,
    billingRollovers,
    previewMonthEndRollover,
    runMonthEndRollover,
    submitMeterReading,
    saveRapidMeterReadings,
    meterPhotos,
    getMeterPhoto,
    saveMeterPhoto,
    removeMeterPhoto,
    unitMeterReadings,
    saveUnitMeterReadings,
    deleteUnitMeterReading,
    addExpense,
    deleteExpense,
    updateUnitStatus,
    addProperty,
    updateProperty: updatePropertySettings,
    addUnit,
    bulkAddUnits,
    updateUnit: updateUnitDetails,
    vacateUnit,
    deleteUnit: deleteUnitById,
    clearSamplePortfolio,
    resetWorkspaceData,
    session,
    user,
    accountStatus,
    isAuthModalOpen,
    authMode,
    isSyncing,
    syncError,
    openAuthModal,
    closeAuthModal,
    setAuthMode,
    signIn,
    signUp,
    signOut,
  }

  return <KodiContext.Provider value={value}>{children}</KodiContext.Provider>
}

export function useKodi(): KodiContextValue {
  const context = useContext(KodiContext)

  if (!context) {
    throw new Error('useKodi must be used inside KodiProvider.')
  }

  return context
}

