import type {
  BillingRollover,
  Expense,
  MaintenanceTicket,
  MasterUtilityBill,
  MoveOutSettlement,
  Payment,
  Property,
  PropertyBilling,
  PropertyExpense,
  RentalApplication,
  TenancyAgreement,
  UnitPhoto,
} from '../types/kodi'

export interface BackupScopeInfo {
  key: 'all' | 'property'
  label: string
  propertyId: string | null
}

export interface PropertyBackupInput {
  workspace: {
    id: string
    name: string
    portfolioName: string
    ownerName: string
    ownerEmail: string
    phone: string
    location: string
    plan: string
    createdAt: string
  }
  scope: BackupScopeInfo
  userId: string | null
  exportedAt: string
  properties: Property[]
  billings: PropertyBilling[]
  payments: Payment[]
  expenses: Expense[]
  propertyExpenses: PropertyExpense[]
  masterUtilityBills: MasterUtilityBill[]
  billingRollovers: BillingRollover[]
  tenancyAgreements: TenancyAgreement[]
  moveOutSettlements: MoveOutSettlement[]
  maintenanceTickets: MaintenanceTicket[]
  rentalApplications: RentalApplication[]
  unitPhotos: UnitPhoto[]
}

function scopedUnitIds(properties: Property[]): Set<string> {
  return new Set(
    properties.flatMap((property) => property.units.map((unit) => unit.id)),
  )
}

function scopedPropertyIds(properties: Property[]): Set<string> {
  return new Set(properties.map((property) => property.id))
}

function scopedPropertyNames(properties: Property[]): Set<string> {
  return new Set(properties.map((property) => property.name))
}

function expenseInScope(
  propertyId: string | null,
  propertyIds: Set<string>,
  scopeKey: BackupScopeInfo['key'],
): boolean {
  return propertyId === null ? scopeKey === 'all' : propertyIds.has(propertyId)
}

export function backupScopeSlug(scope: BackupScopeInfo): string {
  const base = scope.key === 'all' ? 'all-properties' : scope.label
  return (
    base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'workspace'
  )
}

export function buildPropertyBackupJson(
  input: PropertyBackupInput,
): Record<string, unknown> {
  const propertyIds = scopedPropertyIds(input.properties)
  const propertyNames = scopedPropertyNames(input.properties)
  const unitIds = scopedUnitIds(input.properties)
  const units = input.properties.flatMap((property) =>
    property.units.map((unit) => ({ ...unit, property_id: property.id })),
  )

  return {
    schema_version: 1,
    exported_at: input.exportedAt,
    owner_scope: {
      user_id: input.userId,
      demo_mode: input.userId === null,
      scope: input.scope.key,
      scope_label: input.scope.label,
      property_id: input.scope.propertyId,
    },
    workspace: input.workspace,
    note: 'Raw image binaries remain in Supabase Storage (unit-photos). This archive stores unit photo metadata and public URLs only. Session tokens, passwords, API keys and tenant portal PIN hashes are deliberately excluded.',
    properties: input.properties.map(({ units: _units, ...property }) => property),
    units,
    payments: input.payments.filter((payment) => unitIds.has(payment.unitId)),
    expenses: input.expenses.filter((expense) => propertyIds.has(expense.propertyId)),
    property_expenses: input.propertyExpenses.filter((expense) =>
      expenseInScope(expense.propertyId, propertyIds, input.scope.key),
    ),
    master_utility_bills: input.masterUtilityBills.filter((bill) =>
      propertyNames.has(bill.propertyName),
    ),
    billing_rollovers: input.scope.key === 'all' ? input.billingRollovers : [],
    tenancy_agreements: input.tenancyAgreements.filter(
      (agreement) =>
        propertyIds.has(agreement.propertyId) || unitIds.has(agreement.unitId),
    ),
    move_out_settlements: input.moveOutSettlements.filter((settlement) =>
      unitIds.has(settlement.unitId),
    ),
    repair_requests: input.maintenanceTickets.filter((ticket) =>
      propertyIds.has(ticket.buildingId),
    ),
    rental_applications: input.rentalApplications.filter((application) =>
      unitIds.has(application.unitId),
    ),
    unit_photos: input.unitPhotos
      .filter((photo) => unitIds.has(photo.unitId))
      .map((photo) => ({
        id: photo.id,
        unit_id: photo.unitId,
        storage_path: photo.storagePath,
        public_url: photo.publicUrl,
        room_label: photo.roomLabel,
        caption: photo.caption,
        sort_order: photo.sortOrder,
        is_cover: photo.isCover,
        created_at: photo.createdAt,
      })),
  }
}

function csvText(value: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(neutralized)
    ? `"${neutralized.replace(/"/g, '""')}"`
    : neutralized
}

export function csvCell(value: string | number | null | undefined): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : ''
  }

  return csvText(value ?? '')
}

function csvSection(
  title: string,
  header: string[],
  rows: (string | number | null | undefined)[][],
): string[] {
  return [
    [title].map(csvCell).join(','),
    header.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
    '',
  ]
}

export function buildMasterLedgerCsv(input: PropertyBackupInput): string {
  const propertyIds = scopedPropertyIds(input.properties)
  const unitIds = scopedUnitIds(input.properties)
  const propertyNameById = new Map(
    input.properties.map((property) => [property.id, property.name]),
  )
  const unitById = new Map(
    input.properties.flatMap((property) =>
      property.units.map((unit) => [unit.id, unit] as const),
    ),
  )
  const unitPropertyById = new Map(
    input.properties.flatMap((property) =>
      property.units.map((unit) => [unit.id, property.id] as const),
    ),
  )
  const billingByUnit = new Map(
    input.billings.flatMap((billing) =>
      billing.units.map((unitBilling) => [unitBilling.unit.id, unitBilling] as const),
    ),
  )
  const scopedPayments = input.payments.filter((payment) => unitIds.has(payment.unitId))
  const scopedExpenses = input.expenses.filter((expense) =>
    propertyIds.has(expense.propertyId),
  )
  const scopedPropertyExpenses = input.propertyExpenses.filter((expense) =>
    expenseInScope(expense.propertyId, propertyIds, input.scope.key),
  )
  const propertyNames = scopedPropertyNames(input.properties)
  const scopedUtilityBills = input.masterUtilityBills.filter((bill) =>
    propertyNames.has(bill.propertyName),
  )
  const scopedSettlements = input.moveOutSettlements.filter((settlement) =>
    unitIds.has(settlement.unitId),
  )
  const scopedRepairs = input.maintenanceTickets.filter((ticket) =>
    propertyIds.has(ticket.buildingId),
  )
  const scopedApplications = input.rentalApplications.filter((application) =>
    unitIds.has(application.unitId),
  )

  const lines: string[] = [
    ['KodiFlow Master Ledger Backup'].map(csvCell).join(','),
    ['Owner', input.workspace.ownerName].map(csvCell).join(','),
    ['Scope', input.scope.label].map(csvCell).join(','),
    ['Exported', input.exportedAt].map(csvCell).join(','),
    '',
    ...csvSection(
      'PROPERTIES',
      [
        'Property ID',
        'Name',
        'Location',
        'Address',
        'Contact Phone',
        'Units',
        'Current Billing Period',
        'Water Rate',
        'Electricity Mode',
        'Electricity Rate',
        'Garbage Fee',
      ],
      input.properties.map((property) => [
        property.id,
        property.name,
        property.location,
        property.address,
        property.contactPhone,
        property.units.length,
        property.currentBillingPeriod,
        property.waterRatePerCubicMeter,
        property.electricityBillingMode,
        property.electricityRatePerKwh,
        property.garbageFeeMonthly,
      ]),
    ),
    ...csvSection(
      'UNITS & BALANCES',
      [
        'Property',
        'Unit',
        'Type',
        'Status',
        'Tenant',
        'Tenant Phone',
        'Rent',
        'Arrears',
        'Opening Balance',
        'Total Billed',
        'Total Paid',
        'Balance Due',
        'Billing Status',
      ],
      input.properties.flatMap((property) =>
        property.units.map((unit) => {
          const billing = billingByUnit.get(unit.id)
          return [
            property.name,
            unit.unitNumber,
            unit.type,
            unit.status,
            unit.tenantName,
            unit.tenantPhone,
            unit.rentAmount,
            unit.arrears,
            unit.openingBalance,
            billing?.totalBilled ?? 0,
            billing?.totalPaid ?? 0,
            billing?.balanceDue ?? 0,
            billing?.status ?? '',
          ]
        }),
      ),
    ),
    ...csvSection(
      'PAYMENTS',
      ['Date', 'Property', 'Unit', 'Tenant', 'Amount', 'Method', 'Reference', 'Recorded By'],
      scopedPayments.map((payment) => {
        const unit = unitById.get(payment.unitId)
        return [
          payment.date,
          propertyNameById.get(unitPropertyById.get(payment.unitId) ?? '') ?? '',
          unit?.unitNumber ?? '',
          unit?.tenantName ?? '',
          payment.amount,
          payment.method,
          payment.reference,
          payment.recordedBy,
        ]
      }),
    ),
  ]

  if (scopedExpenses.length > 0 || scopedPropertyExpenses.length > 0) {
    lines.push(
      ...csvSection(
        'EXPENSES',
        ['Date', 'Source', 'Property', 'Unit', 'Category', 'Description', 'Vendor', 'Amount'],
        [
          ...scopedExpenses.map((expense) => [
            expense.date,
            'Ledger',
            propertyNameById.get(expense.propertyId) ?? '',
            expense.unitNumber ?? '',
            expense.category,
            expense.description,
            expense.vendor,
            expense.amount,
          ]),
          ...scopedPropertyExpenses.map((expense) => [
            expense.expenseDate,
            'Property expense',
            expense.propertyId
              ? (propertyNameById.get(expense.propertyId) ?? '')
              : 'Portfolio-wide',
            expense.unitId ? (unitById.get(expense.unitId)?.unitNumber ?? '') : '',
            expense.category,
            expense.description,
            expense.vendorName,
            expense.amount,
          ]),
        ],
      ),
    )
  }

  lines.push(
    ...csvSection(
      'UTILITY BILLS',
      [
        'Property',
        'Period',
        'Water Units',
        'Water Cost',
        'KPLC Units',
        'KPLC Cost',
        'Garbage Cost',
        'Notes',
      ],
      scopedUtilityBills.map((bill) => [
        bill.propertyName,
        bill.billingPeriod,
        bill.masterWaterUnits,
        bill.masterWaterCost,
        bill.masterKplcUnits,
        bill.masterKplcCost,
        bill.masterGarbageCost,
        bill.notes,
      ]),
    ),
    ...csvSection(
      'MOVE-OUT SETTLEMENTS',
      [
        'Unit',
        'Tenant',
        'Move-Out Date',
        'Status',
        'Deposit',
        'Total Deductions',
        'Net Refund',
        'Notes',
      ],
      scopedSettlements.map((settlement) => [
        settlement.unitLabel,
        settlement.tenantName,
        settlement.moveOutDate,
        settlement.status ?? 'draft',
        settlement.securityDeposit,
        settlement.totalDeductions,
        settlement.netRefund,
        settlement.deductionNotes,
      ]),
    ),
    ...csvSection(
      'REPAIR REQUESTS',
      [
        'Created',
        'Property',
        'Unit',
        'Tenant',
        'Category',
        'Status',
        'Description',
        'Repair Cost',
      ],
      scopedRepairs.map((ticket) => [
        ticket.createdAt,
        propertyNameById.get(ticket.buildingId) ?? '',
        ticket.unitCode,
        ticket.tenantName,
        ticket.category,
        ticket.status,
        ticket.description,
        ticket.repairCost,
      ]),
    ),
    ...csvSection(
      'RENTAL APPLICATIONS',
      [
        'Created',
        'Property',
        'Unit',
        'Applicant',
        'Phone',
        'Email',
        'Status',
        'Preferred Move-In',
      ],
      scopedApplications.map((application) => [
        application.createdAt,
        application.propertyName,
        application.unitLabel,
        application.applicantName,
        application.applicantPhone,
        application.applicantEmail,
        application.status,
        application.preferredMoveIn,
      ]),
    ),
  )

  return lines.join('\r\n')
}

export function downloadTextFile(
  content: string,
  fileName: string,
  mimeType: string,
  withBom = false,
): void {
  const blob = new Blob([withBom ? `\uFEFF${content}` : content], {
    type: mimeType,
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

const LAST_BACKUP_STORAGE_PREFIX = 'kodiflow.last-backup.v1'

export function lastBackupStorageKey(scope: string): string {
  return `${LAST_BACKUP_STORAGE_PREFIX}:${scope}`
}

export function readLastBackupAt(scope: string): string | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    return window.localStorage.getItem(lastBackupStorageKey(scope))
  } catch {
    return null
  }
}

export function persistLastBackupAt(scope: string, value: string): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(lastBackupStorageKey(scope), value)
  } catch {
    // The timestamp is informational; the download still works without it.
  }
}
