export type OwnerId = 'kamau' | 'wanjiku'
export type PreviewStatus = 'Paid' | 'Partial' | 'Arrears'

export interface PreviewLedgerRow {
  unit: string
  tenant: string
  amount: string
  status: PreviewStatus
}

export interface OwnerWorkspace {
  id: string
  legacyId: OwnerId | null
  name: string
  initials: string
  buildings: number
  units: number
  location: string
  buildingsList: string[]
  occupancy: number
  collectedRent: string
  previewLedger: PreviewLedgerRow[]
}

export function buildingLabel(count: number): string {
  return `${count} ${count === 1 ? 'building' : 'buildings'}`
}
