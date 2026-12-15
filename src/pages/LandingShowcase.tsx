import { lazy, Suspense, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  ChevronDown,
  Gauge,
  KeyRound,
  LayoutDashboard,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { AnimatedNumber } from '../components/AnimatedNumber'
import {
  Bounce,
  Pulse,
  PulseDot,
  fading,
  fadingStagger,
} from '../components/AttentionSeekers'
import { Button } from '../components/Button'
import { HairlineBuilding } from '../components/HairlineBuilding'
import {
  MagneticButton,
  ScrollReveal,
  TiltSpotlightCard,
} from '../components/MotionPrimitives'
import { useKodi } from '../context/KodiContext'
import { normalizeKenyanPhone, sanitizePhoneInput } from '../lib/validation'

const Building3DViewer = lazy(() =>
  import('../components/Building3DViewer').then((module) => ({
    default: module.Building3DViewer,
  })),
)

type StageMode = 'landlord' | 'caretaker' | 'building'

interface BentoFeature {
  title: string
  description: string
  icon: LucideIcon
  span: string
  visual?: 'meters' | 'audit' | 'whatsapp'
}

interface BandFeature {
  title: string
  description: string
  icon: LucideIcon
}

const bandFeatures: BandFeature[] = [
  {
    title: 'Property Management',
    description: 'Units, rent rolls, and occupancy in one calm ledger.',
    icon: Building2,
  },
  {
    title: 'Multi-Owner Portfolios',
    description: 'Isolated owner accounts with scoped caretaker access.',
    icon: Users,
  },
  {
    title: 'Landlord Command',
    description: 'KPIs, KPLC recovery, and expense control at a glance.',
    icon: LayoutDashboard,
  },
  {
    title: 'Caretaker Field App',
    description: 'Meter readings, photo proof, and on-site expenses.',
    icon: KeyRound,
  },
]

const bentoFeatures: BentoFeature[] = [
  {
    title: 'Multi-Owner Isolated Workspaces',
    description:
      'Separate house owners register independent portfolios while caretakers receive field-only meter access for the buildings they serve.',
    icon: Users,
    span: 'lg:col-span-7',
  },
  {
    title: 'Dual Water (m³) & Electricity (kWh) Metering',
    description:
      'Per-building utility rules support sub-metered kWh, a fixed flat fee, or direct KPLC prepaid tokens.',
    icon: Gauge,
    span: 'lg:col-span-5',
    visual: 'meters',
  },
  {
    title: 'Bulk KPLC vs. Tenant Recovery Audit',
    description:
      'Compare monthly postpaid KPLC expenses against the total electricity billed to tenants to catch unrecovered power losses.',
    icon: Zap,
    span: 'lg:col-span-5',
    visual: 'audit',
  },
  {
    title: 'One-Tap WhatsApp Itemized Receipts',
    description:
      'Send tenants a clean, itemized receipt with the M-Pesa reference, utility lines, and balance due in a single tap.',
    icon: MessageCircle,
    span: 'lg:col-span-7',
    visual: 'whatsapp',
  },
]

const capabilities = [
  'Isolated Owner Accounts',
  'Water (m³) + KPLC (kWh)',
  'WhatsApp Receipts',
]

const KES_FORMAT = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 })

function kes(value: number): string {
  return `KES ${KES_FORMAT.format(value)}`
}

function MetricRow({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value: string
  tone?: 'default' | 'success' | 'warning' | 'accent'
}) {
  const toneClass =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
        ? 'text-warning'
        : tone === 'accent'
          ? 'text-primary'
          : 'text-text'

  return (
    <div className="flex items-center justify-between gap-sm border-b border-border py-sm last:border-b-0">
      <span className="text-label text-text-muted">{label}</span>
      <span className={`text-amount tabular-nums ${toneClass}`}>{value}</span>
    </div>
  )
}

function StageToggle({
  mode,
  onChange,
}: {
  mode: StageMode
  onChange: (mode: StageMode) => void
}) {
  return (
    <div
      role="group"
      aria-label="Product stage view"
      className="grid grid-cols-3 gap-xs rounded-full border border-border bg-background p-xs"
    >
      <button
        type="button"
        aria-pressed={mode === 'landlord'}
        onClick={() => onChange('landlord')}
        className={`focus-ring rounded-full px-xs py-xs text-caption leading-tight sm:px-sm ${
          mode === 'landlord'
            ? 'bg-primary text-primary-contrast shadow-card'
            : 'text-text-muted hover:bg-surface hover:text-text'
        }`}
      >
        Landlord Cashflow View
      </button>
      <button
        type="button"
        aria-pressed={mode === 'caretaker'}
        onClick={() => onChange('caretaker')}
        className={`focus-ring rounded-full px-xs py-xs text-caption leading-tight sm:px-sm ${
          mode === 'caretaker'
            ? 'bg-primary text-primary-contrast shadow-card'
            : 'text-text-muted hover:bg-surface hover:text-text'
        }`}
      >
        Caretaker Meter View
      </button>
      <button
        type="button"
        aria-pressed={mode === 'building'}
        onClick={() => onChange('building')}
        className={`focus-ring rounded-full px-xs py-xs text-caption leading-tight sm:px-sm ${
          mode === 'building'
            ? 'bg-primary text-primary-contrast shadow-card'
            : 'text-text-muted hover:bg-surface hover:text-text'
        }`}
      >
        3D Building View
      </button>
    </div>
  )
}

function CashflowStage() {
  const { activePropertyMetrics, setActivePage } = useKodi()

  return (
    <div>
      <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
        <div>
          <p className="text-caption uppercase tracking-wide text-text-muted">Live cashflow</p>
          <p className="mt-xs text-amount text-text">Active portfolio snapshot</p>
        </div>
        <span className="inline-flex items-center gap-xs rounded-full border border-success/25 bg-success/10 px-sm py-xs text-caption text-success">
          <PulseDot />
          Live Workspace
        </span>
      </div>

      <div className="mt-xs">
        <MetricRow
          label="Gross expected"
          value={kes(activePropertyMetrics.grossExpected)}
        />
        <MetricRow
          label="Total collected"
          value={kes(activePropertyMetrics.totalCollected)}
          tone="success"
        />
        <MetricRow
          label="Total expenses"
          value={kes(activePropertyMetrics.totalExpenses)}
          tone="warning"
        />
        <MetricRow
          label="Net operating income"
          value={kes(activePropertyMetrics.netOperatingIncome)}
          tone="accent"
        />
      </div>

      <button
        type="button"
        onClick={() => setActivePage('workspace')}
        className="focus-ring mt-md inline-flex items-center gap-xs rounded-md text-label text-secondary hover:text-primary"
      >
        Inspect Full Ledger <ArrowRight className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

function RangeField({
  id,
  label,
  value,
  min,
  max,
  step,
  hint,
  onChange,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  step: number
  hint: string
  onChange: (value: number) => void
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-sm">
        <label htmlFor={id} className="text-label text-text">
          {label}
        </label>
        <span className="text-amount tabular-nums text-text-muted">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="focus-ring mt-sm w-full accent-accent"
      />
      <p className="mt-xs text-caption text-text-muted">{hint}</p>
    </div>
  )
}

function CaretakerStage() {
  const [water, setWater] = useState(12)
  const [electricity, setElectricity] = useState(84)

  const rent = 14500
  const garbage = 300
  const waterCost = water * 150
  const electricityCost = electricity * 28
  const total = rent + garbage + waterCost + electricityCost

  return (
    <div>
      <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
        <div>
          <p className="text-caption uppercase tracking-wide text-text-muted">
            Live bill simulator
          </p>
          <p className="mt-xs text-amount text-text">B2 · 1 Bedroom</p>
        </div>
        <span className="rounded-full border border-accent/30 bg-accent-soft px-sm py-xs text-caption text-accent-text">
          Field view
        </span>
      </div>

      <div className="mt-md space-y-md">
        <RangeField
          id="showcase-water"
          label="Water consumed"
          value={water}
          min={0}
          max={40}
          step={1}
          hint="0–40 m³ @ KES 150/m³"
          onChange={setWater}
        />
        <RangeField
          id="showcase-electricity"
          label="Electricity consumed"
          value={electricity}
          min={0}
          max={250}
          step={5}
          hint="0–250 kWh @ KES 28/kWh"
          onChange={setElectricity}
        />
      </div>

      <div className="pulse-box mt-md rounded-md border border-border bg-background p-sm">
        <MetricRow label="Rent" value={kes(rent)} />
        <MetricRow label={`Water · ${water} m³`} value={kes(waterCost)} />
        <MetricRow label={`Electricity · ${electricity} kWh`} value={kes(electricityCost)} />
        <MetricRow label="Garbage" value={kes(garbage)} />
        <div className="flex items-center justify-between gap-sm pt-sm">
          <span className="text-label text-text">Grand total</span>
          <AnimatedNumber value={total} prefix="KES " className="text-kpi text-primary" />
        </div>
      </div>
    </div>
  )
}

function ProductStage() {
  const [mode, setMode] = useState<StageMode>('landlord')

  return (
    <div className="pulse-box rounded-lg border border-border bg-surface p-md shadow-elevated">
      <StageToggle mode={mode} onChange={setMode} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="mt-md"
        >
          {mode === 'landlord' ? (
            <CashflowStage />
          ) : mode === 'caretaker' ? (
            <CaretakerStage />
          ) : (
            <Suspense
              fallback={
                <div className="flex h-[340px] items-center justify-center text-caption text-text-muted">
                  Loading 3D Building...
                </div>
              }
            >
              <Building3DViewer />
            </Suspense>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function BentoVisual({ visual }: { visual: BentoFeature['visual'] }) {
  if (visual === 'meters') {
    return (
      <div className="space-y-xs">
        <div className="flex items-center justify-between rounded-sm border border-border bg-background px-sm py-xs">
          <span className="text-caption text-text-muted">Sub-metered kWh</span>
          <span className="text-amount text-text">per unit</span>
        </div>
        <div className="flex items-center justify-between rounded-sm border border-border bg-background px-sm py-xs">
          <span className="text-caption text-text-muted">Fixed flat fee</span>
          <span className="text-amount text-text">monthly</span>
        </div>
        <div className="flex items-center justify-between rounded-sm border border-border bg-background px-sm py-xs">
          <span className="text-caption text-text-muted">Direct KPLC</span>
          <span className="text-amount text-text">prepaid</span>
        </div>
      </div>
    )
  }

  if (visual === 'audit') {
    return (
      <div className="rounded-sm border border-border bg-background p-sm">
        <div className="flex items-center justify-between text-caption">
          <span className="text-text-muted">Bulk KPLC</span>
          <span className="text-amount text-warning">KES 36,400</span>
        </div>
        <div className="mt-xs h-1.5 rounded-full bg-surface">
          <div className="h-full w-full rounded-full bg-warning/70" />
        </div>
        <div className="mt-sm flex items-center justify-between text-caption">
          <span className="text-text-muted">Tenant recovery</span>
          <span className="text-amount text-success">KES 29,120</span>
        </div>
        <div className="mt-xs h-1.5 rounded-full bg-surface">
          <div className="h-full w-4/5 rounded-full bg-success/70" />
        </div>
      </div>
    )
  }

  if (visual === 'whatsapp') {
    return <WhatsAppReceipt />
  }

  return null
}

function WhatsAppReceipt() {
  return (
    <div className="rounded-md border border-border bg-background p-sm">
      <div className="flex items-center gap-xs border-b border-border pb-xs">
        <MessageCircle className="size-4 text-success" aria-hidden="true" />
        <span className="text-caption text-text">WhatsApp receipt · B2</span>
      </div>
      <div className="mt-xs space-y-xs">
        <div className="flex items-center justify-between text-caption">
          <span className="text-text-muted">M-Pesa ref</span>
          <span className="text-amount text-text">QGH5T8B2D</span>
        </div>
        <div className="flex items-center justify-between text-caption">
          <span className="text-text-muted">Rent + utilities</span>
          <span className="text-amount text-text">KES 20,392</span>
        </div>
        <div className="flex items-center justify-between text-caption">
          <span className="text-text-muted">Balance due</span>
          <span className="text-amount text-success">KES 0</span>
        </div>
      </div>
    </div>
  )
}

function TenantLookupCard() {
  const { openTenantPortal } = useKodi()
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = normalizeKenyanPhone(phone)

    if (!normalized) {
      setError('Enter a valid Kenyan M-Pesa number: 07…, 01…, or +254…')
      return
    }

    setError('')
    openTenantPortal({ phone: normalized })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-lg rounded-lg border border-accent/30 bg-surface p-lg shadow-card md:grid-cols-12 md:items-center"
    >
      <div className="md:col-span-6">
        <span className="inline-flex items-center gap-xs rounded-full border border-accent/40 bg-accent-soft px-sm py-xs text-caption uppercase tracking-wide text-accent-text">
          <Smartphone className="size-3.5" aria-hidden="true" />
          Tenant self-service
        </span>
        <h2 className="mt-sm text-title text-primary">Tenant? Sign In to Your Portal</h2>
        <p className="mt-xs max-w-copy text-body text-text-muted">
          Use the phone number on your tenancy plus a 4+ character PIN or password. First time
          here? Create an account in seconds and keep your balance, receipts, and repairs
          private.
        </p>
      </div>

      <div className="md:col-span-6">
        <label htmlFor="homepage-tenant-phone" className="text-caption text-text-muted">
          Phone number on your tenancy
        </label>
        <div className="mt-xs flex flex-col gap-sm sm:flex-row">
          <input
            id="homepage-tenant-phone"
            value={phone}
            onChange={(event) => {
              setPhone(sanitizePhoneInput(event.target.value))
              setError('')
            }}
            placeholder="0712 345 678"
            inputMode="tel"
            autoComplete="tel"
            className={`focus-ring w-full rounded-sm border bg-background px-sm py-sm text-label text-text placeholder:text-text-muted ${
              error ? 'border-danger' : 'border-border hover:border-secondary/40'
            }`}
          />
          <Button type="submit" pressable className="shrink-0">
            <KeyRound className="size-4" aria-hidden="true" />
            Open Tenant Portal
          </Button>
        </div>
        {error ? (
          <p role="alert" className="mt-xs text-caption font-normal text-danger">
            {error}
          </p>
        ) : null}
        <p className="mt-xs flex items-center gap-xs text-caption font-normal text-text-muted">
          <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
          Nothing is shown until you sign in with your PIN.
        </p>
      </div>
    </form>
  )
}

export function LandingShowcase() {
  const { setActivePage } = useKodi()

  return (
    <div>
      <section className="relative overflow-hidden bg-background">
        <div className="mx-auto grid max-w-page items-center gap-xl px-md pb-xl pt-xl lg:grid-cols-12 lg:px-lg lg:pt-2xl">
          <motion.div
            variants={fadingStagger}
            initial="hidden"
            animate="show"
            className="min-w-0 lg:col-span-6"
          >
            <motion.span
              variants={fading}
              className="inline-flex items-center gap-sm rounded-full border border-accent/40 bg-accent-soft px-md py-xs text-accent"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              <span className="text-caption uppercase tracking-wide">
                Multi-owner property & utility OS
              </span>
            </motion.span>

            <motion.h1 variants={fading} className="mt-lg text-hero text-primary">
              Every shilling, meter, and unit in motion.
            </motion.h1>

            <motion.p
              variants={fading}
              className="mt-md max-w-copy text-body text-text-muted"
            >
              KodiFlow gives Kenyan landlords and caretakers one calm ledger for rent,
              sub-metered water and electricity, garbage fees, and building expenses across
              isolated owner accounts.
            </motion.p>

            <motion.div
              variants={fading}
              className="mt-xl flex flex-col gap-sm sm:flex-row sm:items-center"
            >
              <Pulse className="w-full sm:w-auto">
                <MagneticButton className="w-full sm:w-auto">
                  <Button
                    pressable
                    onClick={() => setActivePage('workspace')}
                    className="min-h-11 w-full px-lg py-md sm:w-auto"
                    aria-label="Launch the live KodiFlow workspace"
                  >
                    Launch Live Workspace
                    <Bounce axis="x">
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Bounce>
                  </Button>
                </MagneticButton>
              </Pulse>
              <Button
                pressable
                variant="secondary"
                className="min-h-11 px-lg py-md"
                onClick={() =>
                  document
                    .getElementById('demo')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                Explore Demo
                <ChevronDown className="size-4" aria-hidden="true" />
              </Button>
            </motion.div>

            <motion.div
              variants={fading}
              className="mt-lg flex flex-wrap items-center gap-sm font-mono text-caption tabular-nums text-text-muted"
            >
              {capabilities.map((capability, index) => (
                <span key={capability} className="inline-flex items-center gap-sm">
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-accent">
                      ·
                    </span>
                  ) : null}
                  {capability}
                </span>
              ))}
            </motion.div>
          </motion.div>

          <motion.div
            className="min-w-0 lg:col-span-6"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut', delay: 0.1 }}
          >
            <figure className="relative overflow-hidden rounded-lg border border-border bg-surface p-md shadow-card">
              <figcaption className="flex items-center justify-between gap-sm pb-sm text-caption uppercase tracking-wide text-text-muted">
                <span>Building section · architectural view</span>
                <span className="inline-flex items-center gap-xs normal-case text-accent">
                  <Sparkles className="size-3" aria-hidden="true" />
                  Cursor-reactive blueprint
                </span>
              </figcaption>
              <HairlineBuilding />
            </figure>
          </motion.div>
        </div>

        <div className="flex justify-center pb-md">
          <a
            href="#demo"
            aria-label="Scroll to the interactive product demo"
            className="focus-ring rounded-full p-xs text-primary hover:bg-surface-subtle"
          >
            <Bounce>
              <ChevronDown className="size-5" aria-hidden="true" />
            </Bounce>
          </a>
        </div>
      </section>

      <section
        id="demo"
        aria-label="Interactive product demo"
        className="mx-auto w-full max-w-page scroll-mt-24 px-md pb-xl lg:px-lg"
      >
        <div className="flex flex-col gap-md md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-caption uppercase tracking-wide text-primary">Interactive demo</p>
            <h2 className="mt-xs text-title text-primary">See the ledger before you sign in.</h2>
          </div>
          <p className="max-w-copy text-body text-text-muted">
            Flip between the landlord cashflow view, the caretaker meter simulator, and the 3D
            building model.
          </p>
        </div>
        <ScrollReveal className="mt-lg">
          <ProductStage />
        </ScrollReveal>
      </section>

      <section
        aria-label="Tenant bill lookup"
        className="mx-auto w-full max-w-page px-md pb-xl lg:px-lg"
      >
        <ScrollReveal>
          <TenantLookupCard />
        </ScrollReveal>
      </section>

      <section aria-label="Platform pillars" className="bg-surface-subtle">
        <div className="mx-auto grid max-w-page gap-lg px-md py-xl sm:grid-cols-2 lg:grid-cols-4 lg:px-lg">
          {bandFeatures.map((feature, index) => {
            const Icon = feature.icon
            return (
              <ScrollReveal key={feature.title} delay={index * 0.05}>
                <div className="flex h-full flex-col items-start gap-sm">
                  <span className="flex size-11 items-center justify-center rounded-full border border-primary/15 bg-surface text-primary shadow-card">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-section text-primary">{feature.title}</h2>
                  <p className="text-caption text-text-muted">{feature.description}</p>
                </div>
              </ScrollReveal>
            )
          })}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-page px-md py-2xl lg:px-lg">
        <div className="flex flex-col gap-md md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-caption uppercase tracking-wide text-primary">Product surface</p>
            <h2 className="mt-xs text-title text-primary">Built for the whole rental cycle.</h2>
          </div>
          <p className="max-w-copy text-body text-text-muted">
            One connected operating layer for owners, caretakers, tenants, and the meters between
            them.
          </p>
        </div>

        <div className="mt-lg grid gap-lg lg:grid-cols-12">
          {bentoFeatures.map((feature) => {
            const Icon = feature.icon
            return (
              <ScrollReveal key={feature.title} className={feature.span}>
                <TiltSpotlightCard className="h-full">
                  <article className="spotlight-card pulse-box flex h-full flex-col rounded-md border border-border bg-surface p-lg shadow-card hover:border-accent hover:shadow-elevated">
                    <div className="flex items-start justify-between gap-sm">
                      <span className="flex size-10 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <ArrowUpRight className="size-4 text-text-muted" aria-hidden="true" />
                    </div>
                    <h3 className="mt-md text-section text-primary">{feature.title}</h3>
                    <p className="mt-xs text-body text-text-muted">{feature.description}</p>
                    {feature.visual ? (
                      <div className="mt-md flex-1">
                        <BentoVisual visual={feature.visual} />
                      </div>
                    ) : null}
                  </article>
                </TiltSpotlightCard>
              </ScrollReveal>
            )
          })}
        </div>
      </section>
    </div>
  )
}
