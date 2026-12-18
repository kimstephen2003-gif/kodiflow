import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  Droplets,
  Loader2,
  MapPin,
  PlugZap,
  Trash2,
} from 'lucide-react'
import { RentalApplicationModal } from '../components/RentalApplicationModal'
import { UnitPhotoGallery } from '../components/UnitPhotoGallery'
import { useKodi } from '../context/KodiContext'
import { supabase } from '../lib/supabase'
import { formatKes } from '../lib/format'
import {
  buildDemoVacantUnits,
  publicVacantUnitFromRow,
  type PublicVacantUnitRow,
} from '../lib/vacantListings'
import {
  groupUnitPhotos,
  unitPhotoFromRow,
  type UnitPhotoRow,
} from '../lib/unitPhoto'
import type { PublicVacantUnit, UnitPhoto } from '../types/kodi'

function utilityRuleLabel(unit: PublicVacantUnit): string {
  if (unit.electricityBillingMode === 'direct_token') {
    return 'KPLC prepaid tokens'
  }

  if (unit.electricityBillingMode === 'fixed') {
    return `${formatKes(unit.fixedElectricityFee)}/month KPLC`
  }

  return `${formatKes(unit.electricityRate)}/kWh KPLC`
}

export function VacantListingsPage() {
  const {
    publicListing,
    workspaces,
    user,
    activeWorkspace,
    closePublicListing,
    unitPhotos,
  } = useKodi()
  const [listings, setListings] = useState<PublicVacantUnit[]>([])
  const [photosByUnit, setPhotosByUnit] = useState<Record<string, UnitPhoto[]>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedUnit, setSelectedUnit] = useState<PublicVacantUnit | null>(null)
  const ownerId = publicListing?.ownerId ?? null
  const deepLinkedUnitId = publicListing?.unitId ?? null
  const isDemo = !supabase
  const ownerBrand =
    user && ownerId && ownerId === user.id ? activeWorkspace.name : ''
  const propertyNames = [...new Set(listings.map((unit) => unit.propertyName))]
  const brand =
    ownerBrand || (propertyNames.length === 1 ? propertyNames[0] : 'KodiFlow Rentals')

  useEffect(() => {
    let active = true

    function applyListings(rows: PublicVacantUnit[]) {
      setListings(rows)

      if (deepLinkedUnitId) {
        const match = rows.find((unit) => unit.unitId === deepLinkedUnitId)

        if (match) {
          setSelectedUnit(match)
        }
      }
    }

    setLoading(true)
    setLoadError('')

    if (!supabase) {
      applyListings(buildDemoVacantUnits(workspaces))
      setPhotosByUnit(groupUnitPhotos(unitPhotos))
      setLoading(false)
      return () => {
        active = false
      }
    }

    void (async () => {
      const [unitResult, photoResult] = await Promise.all([
        supabase.rpc('get_public_vacant_units', { p_owner_id: ownerId }),
        supabase.rpc('get_public_vacant_unit_photos', { p_owner_id: ownerId }),
      ])

      if (!active) {
        return
      }

      if (unitResult.error) {
        setLoadError(unitResult.error.message)
        setListings([])
      } else {
        applyListings(
          ((unitResult.data ?? []) as PublicVacantUnitRow[]).map(publicVacantUnitFromRow),
        )
      }

      if (!photoResult.error) {
        setPhotosByUnit(
          groupUnitPhotos(
            ((photoResult.data ?? []) as UnitPhotoRow[]).map(unitPhotoFromRow),
          ),
        )
      } else {
        setPhotosByUnit({})
      }

      setLoading(false)
    })()

    return () => {
      active = false
    }
  }, [deepLinkedUnitId, ownerId, unitPhotos, workspaces])

  return (
    <div className="min-h-screen bg-background text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-sm px-md py-md">
          <div className="flex items-center gap-sm">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-royal font-display text-section font-bold text-white">
              K
            </span>
            <div className="min-w-0">
              <p className="font-display text-section font-bold tracking-tight text-primary">
                Kodi<span className="text-accent">Flow</span>
              </p>
              <p className="truncate text-caption font-normal text-text-muted">
                Vacant units · {brand}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePublicListing}
            className="focus-ring inline-flex min-h-11 items-center gap-xs rounded-md border border-border bg-surface px-sm py-xs text-caption text-text hover:border-royal/50 hover:bg-surface-subtle"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to app
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-page px-md py-xl">
        <section aria-labelledby="listings-title">
          <p className="text-caption uppercase tracking-wide text-royal">Now letting</p>
          <h1 id="listings-title" className="mt-xs text-title text-primary">
            Available units
          </h1>
          <p className="mt-xs max-w-copy text-label text-text-muted">
            Browse vacant units, compare rent, deposit and utility rates, then apply
            directly to the landlord. Applications are private: nothing you submit is
            shown publicly.
          </p>
          {!loading && listings.length > 0 ? (
            <p className="mt-sm flex flex-wrap items-center gap-sm text-caption text-text-muted">
              <span className="inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs">
                <Building2 className="size-3.5" aria-hidden="true" />
                {listings.length} vacant {listings.length === 1 ? 'unit' : 'units'}
              </span>
              <span className="inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs">
                <MapPin className="size-3.5" aria-hidden="true" />
                {propertyNames.length}{' '}
                {propertyNames.length === 1 ? 'building' : 'buildings'}
              </span>
              {isDemo ? (
                <span className="inline-flex items-center gap-xs rounded-full border border-dashed border-border bg-surface px-sm py-xs">
                  Demo Mode · sample vacancies
                </span>
              ) : null}
            </p>
          ) : null}
        </section>

        {loading ? (
          <div className="mt-xl flex items-center justify-center gap-sm rounded-lg border border-border bg-surface p-xl text-label text-text-muted">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Loading vacant units…
          </div>
        ) : loadError ? (
          <div className="mt-xl rounded-lg border border-danger/30 bg-danger-soft p-lg">
            <p className="text-label text-danger">Listings could not be loaded.</p>
            <p className="mt-xs text-caption font-normal text-danger">{loadError}</p>
            <p className="mt-sm text-caption font-normal text-text-muted">
              If you are the owner, confirm the latest Supabase migration has been
              applied to your project.
            </p>
          </div>
        ) : listings.length === 0 ? (
          <div className="mt-xl rounded-lg border border-dashed border-border bg-surface p-xl text-center">
            <Building2 className="mx-auto size-8 text-text-muted" aria-hidden="true" />
            <p className="mt-sm text-label text-text">No vacant units are listed yet</p>
            <p className="mt-xs text-caption font-normal text-text-muted">
              Check back soon, or ask the landlord to share their listing link again.
            </p>
          </div>
        ) : (
          <div className="mt-lg grid gap-md sm:grid-cols-2 xl:grid-cols-3">
            {listings.map((unit) => (
              <article
                key={unit.unitId}
                className="pulse-box flex flex-col rounded-lg border border-border bg-surface p-md shadow-card"
              >
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <p className="truncate text-caption uppercase tracking-wide text-royal">
                      {unit.propertyName}
                    </p>
                    <h2 className="mt-xs text-section text-primary">
                      Unit {unit.unitLabel}
                    </h2>
                    <p className="text-caption font-normal text-text-muted">
                      {unit.unitType} · Floor {unit.floor}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-xs">
                    <span className="rounded-full border border-success/30 bg-success-soft px-sm py-xs text-caption text-success">
                      Vacant
                    </span>
                    {(photosByUnit[unit.unitId]?.length ?? 0) > 0 ? (
                      <span className="rounded-full border border-border bg-background px-sm py-xs text-caption text-text-muted">
                        {photosByUnit[unit.unitId].length} photos
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-md">
                  <UnitPhotoGallery
                    photos={photosByUnit[unit.unitId] ?? []}
                    unitLabel={unit.unitLabel}
                    propertyName={unit.propertyName}
                    onApply={() => setSelectedUnit(unit)}
                  />
                </div>

                <div className="mt-md flex items-end justify-between gap-sm">
                  <div>
                    <p className="text-caption font-normal text-text-muted">Monthly rent</p>
                    <p className="font-mono text-kpi text-text">
                      {formatKes(unit.monthlyRent)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-caption font-normal text-text-muted">Deposit</p>
                    <p className="text-amount text-text">{formatKes(unit.deposit)}</p>
                  </div>
                </div>

                <dl className="mt-md grid grid-cols-2 gap-x-sm gap-y-xs border-t border-border pt-sm text-caption">
                  <div className="flex min-w-0 items-center justify-between gap-xs">
                    <dt className="inline-flex items-center gap-xs text-text-muted">
                      <Droplets className="size-3.5 text-accent" aria-hidden="true" />
                      Water
                    </dt>
                    <dd className="truncate text-amount text-text">
                      {formatKes(unit.waterRate)}/m³
                    </dd>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-xs">
                    <dt className="inline-flex items-center gap-xs text-text-muted">
                      <PlugZap className="size-3.5 text-warning" aria-hidden="true" />
                      KPLC
                    </dt>
                    <dd className="truncate text-caption text-text">
                      {unit.electricityBillingMode === 'direct_token'
                        ? 'Prepaid'
                        : unit.electricityBillingMode === 'fixed'
                          ? `${formatKes(unit.fixedElectricityFee)}/mo`
                          : `${formatKes(unit.electricityRate)}/kWh`}
                    </dd>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-xs">
                    <dt className="inline-flex items-center gap-xs text-text-muted">
                      <Trash2 className="size-3.5 text-text-muted" aria-hidden="true" />
                      Garbage
                    </dt>
                    <dd className="truncate text-amount text-text">
                      {formatKes(unit.garbageFee)}/mo
                    </dd>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-xs">
                    <dt className="text-text-muted">Utilities</dt>
                    <dd className="truncate text-caption text-text">
                      {utilityRuleLabel(unit)}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => setSelectedUnit(unit)}
                  className="focus-ring mt-md inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md bg-electric px-md py-sm text-label font-semibold text-white shadow-card hover:bg-electric-deep"
                >
                  Apply for This Unit
                </button>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-surface px-md py-md">
        <p className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-sm text-caption font-normal text-text-muted">
          <span>Powered by KodiFlow · Applications go straight to the landlord.</span>
          <span className="font-mono tabular-nums">{brand}</span>
        </p>
      </footer>

      {selectedUnit ? (
        <RentalApplicationModal
          key={`apply-${selectedUnit.unitId}`}
          unit={selectedUnit}
          onClose={() => setSelectedUnit(null)}
        />
      ) : null}
    </div>
  )
}
