import { useEffect, useState } from 'react'
import { Droplets, ImageOff, PlugZap, Receipt, ZoomIn } from 'lucide-react'
import { MeterProofLightbox } from './MeterProofLightbox'
import { formatKes, formatNumber } from '../lib/format'
import { readStoredMeterReadings } from '../lib/meterReadings'
import { supabase } from '../lib/supabase'

interface TenantMeterReading {
  id: string
  billingPeriod: string
  utilityType: 'water' | 'electricity'
  previousReading: number
  currentReading: number
  unitsConsumed: number
  ratePerUnit: number
  totalCharge: number
  readingDate: string
  photoUrl: string
  notes: string
}

interface TenantMeterProofCardProps {
  unitId: string
  tenantPhone: string
  tenantSecret: string
}

function toNumber(value: number | string | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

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

function MeterPhoto({
  url,
  label,
  onOpen,
}: {
  url: string
  label: string
  onOpen: () => void
}) {
  const [failed, setFailed] = useState(false)

  if (!url || failed) {
    return (
      <span className="inline-flex items-center gap-xs rounded-sm bg-background px-sm py-xs text-caption font-normal text-text-muted">
        <ImageOff className="size-3.5" aria-hidden="true" />
        No photo attached
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="focus-ring group relative overflow-hidden rounded-sm border border-border"
      aria-label={`Open meter photo for ${label}`}
    >
      <img
        src={url}
        alt={`Meter photo for ${label}`}
        onError={() => setFailed(true)}
        className="size-14 object-cover"
      />
      <span className="absolute inset-0 flex items-center justify-center bg-royal/0 text-transparent transition group-hover:bg-royal/60 group-hover:text-royal-contrast">
        <ZoomIn className="size-4" aria-hidden="true" />
      </span>
    </button>
  )
}

export function TenantMeterProofCard({
  unitId,
  tenantPhone,
  tenantSecret,
}: TenantMeterProofCardProps) {
  const [readings, setReadings] = useState<TenantMeterReading[]>([])
  const [loading, setLoading] = useState(Boolean(supabase))
  const [error, setError] = useState('')
  const [lightbox, setLightbox] = useState<{
    url: string
    title: string
    subtitle?: string
  } | null>(null)

  useEffect(() => {
    let active = true

    async function load() {
      setError('')

      if (!supabase) {
        const stored = readStoredMeterReadings()
          .filter((reading) => reading.unitId === unitId)
          .sort(
            (a, b) =>
              b.billingPeriod.localeCompare(a.billingPeriod) ||
              a.utilityType.localeCompare(b.utilityType),
          )
          .map((reading) => ({
            id: reading.id,
            billingPeriod: reading.billingPeriod,
            utilityType: reading.utilityType,
            previousReading: reading.previousReading,
            currentReading: reading.currentReading,
            unitsConsumed: reading.unitsConsumed,
            ratePerUnit: reading.ratePerUnit,
            totalCharge: reading.totalCharge,
            readingDate: reading.readingDate,
            photoUrl: reading.photoUrl,
            notes: reading.notes,
          }))

        if (active) {
          setReadings(stored)
          setLoading(false)
        }
        return
      }

      if (!tenantSecret) {
        if (active) {
          setReadings([])
          setLoading(false)
        }
        return
      }

      const { data, error: rpcError } = await supabase.rpc('get_tenant_meter_readings', {
        p_phone: tenantPhone,
        p_secret: tenantSecret,
        p_unit_id: unitId,
      })

      if (!active) {
        return
      }

      if (rpcError) {
        setReadings([])
        setError(rpcError.message)
        setLoading(false)
        return
      }

      const rows = Array.isArray(data) ? data : data ? [data] : []
      setReadings(
        rows.map((row: Record<string, unknown>) => ({
          id: String(row.id ?? ''),
          billingPeriod: String(row.billing_period ?? ''),
          utilityType: row.utility_type === 'electricity' ? 'electricity' : 'water',
          previousReading: toNumber(row.previous_reading as number),
          currentReading: toNumber(row.current_reading as number),
          unitsConsumed: toNumber(row.units_consumed as number),
          ratePerUnit: toNumber(row.rate_per_unit as number),
          totalCharge: toNumber(row.total_charge as number),
          readingDate: String(row.reading_date ?? ''),
          photoUrl: typeof row.photo_url === 'string' ? row.photo_url : '',
          notes: typeof row.notes === 'string' ? row.notes : '',
        })),
      )
      setLoading(false)
    }

    void load()

    return () => {
      active = false
    }
  }, [tenantPhone, tenantSecret, unitId])

  return (
    <article className="pulse-box rounded-lg border border-border bg-surface p-lg shadow-card">
      <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
        <div>
          <p className="flex items-center gap-xs text-caption uppercase tracking-wide text-royal">
            <Receipt className="size-3.5" aria-hidden="true" />
            Billing &amp; utilities
          </p>
          <h2 className="mt-xs text-section text-primary">Meter Readings &amp; Photo Proof</h2>
          <p className="mt-xs text-label text-text-muted">
            Saved readings for your unit, newest month first.
          </p>
        </div>
      </div>

      {loading ? (
        <p className="mt-md text-label text-text-muted">Loading meter readings…</p>
      ) : error ? (
        <p className="mt-md rounded-sm border border-warning/40 bg-warning-soft px-sm py-xs text-caption font-normal text-warning">
          Meter readings could not be loaded right now. {error}
        </p>
      ) : readings.length === 0 ? (
        <p className="mt-md rounded-sm bg-background px-sm py-xs text-caption font-normal text-text-muted">
          No meter readings have been shared yet.
        </p>
      ) : (
        <ul className="mt-md space-y-sm">
          {readings.map((reading) => {
            const isWater = reading.utilityType === 'water'
            const label = `${isWater ? 'Water' : 'Electricity'} · ${periodLabel(
              reading.billingPeriod,
            )}`

            return (
              <li
                key={`${reading.id}-${reading.utilityType}-${reading.billingPeriod}`}
                className="rounded-md border border-border bg-background p-sm"
              >
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-xs text-label text-text">
                      {isWater ? (
                        <Droplets className="size-4 text-royal" aria-hidden="true" />
                      ) : (
                        <PlugZap className="size-4 text-warning" aria-hidden="true" />
                      )}
                      {isWater ? 'Water' : 'Electricity'}
                    </p>
                    <p className="text-caption font-normal text-text-muted">
                      {periodLabel(reading.billingPeriod)} · Reading date{' '}
                      {reading.readingDate || 'not recorded'}
                    </p>
                  </div>
                  <MeterPhoto
                    url={reading.photoUrl}
                    label={label}
                    onOpen={() =>
                      setLightbox({
                        url: reading.photoUrl,
                        title: label,
                        subtitle: `Reading date ${reading.readingDate || 'not recorded'}`,
                      })
                    }
                  />
                </div>

                <dl className="mt-sm grid grid-cols-2 gap-xs text-caption sm:grid-cols-3">
                  <div>
                    <dt className="text-text-muted">Previous</dt>
                    <dd className="text-amount text-text">
                      {formatNumber(reading.previousReading)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">New</dt>
                    <dd className="text-amount text-text">
                      {formatNumber(reading.currentReading)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Units used</dt>
                    <dd className="text-amount text-text">
                      {formatNumber(reading.unitsConsumed)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Rate</dt>
                    <dd className="text-amount text-text">
                      {formatKes(reading.ratePerUnit)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Total charge</dt>
                    <dd className="text-amount text-text">
                      {formatKes(reading.totalCharge)}
                    </dd>
                  </div>
                </dl>

                {reading.notes ? (
                  <p className="mt-sm rounded-sm border border-border bg-surface px-sm py-xs text-caption font-normal text-text-muted">
                    Landlord note: {reading.notes}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {lightbox ? (
        <MeterProofLightbox
          url={lightbox.url}
          title={lightbox.title}
          subtitle={lightbox.subtitle}
          onClose={() => setLightbox(null)}
        />
      ) : null}
    </article>
  )
}
