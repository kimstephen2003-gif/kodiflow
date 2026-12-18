import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  Droplets,
  Gauge,
  Handshake,
  Images,
  Landmark,
  Menu,
  MonitorSmartphone,
  Phone,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { WhatsAppIcon } from './WhatsAppIcon'
import { useKodi } from '../context/KodiContext'
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_HREF,
  SUPPORT_PROVIDER,
  SUPPORT_WHATSAPP_URL,
} from '../lib/support'

const navigation = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#portals', label: 'Portals' },
  { href: '#support', label: 'Support' },
]

const capabilities = [
  {
    icon: Receipt,
    title: 'Unit Ledger & Month-End Rollover',
    description:
      'Arrears and overpayments carry forward per unit, with printable PDF receipts and WhatsApp sharing.',
  },
  {
    icon: Gauge,
    title: 'Bulk Meter Sheet with Photo Proof',
    description:
      'Enter water and electricity readings in one sheet, catch spikes, and attach zoomable meter photos.',
  },
  {
    icon: Images,
    title: 'Vacant Listings & Room Photos',
    description:
      'Share public vacant-unit links with inline room photos, thumbnails, and digits-only ID validation.',
  },
  {
    icon: Smartphone,
    title: 'Tenant Self-Service Portal',
    description:
      'Tenants open bills, receipts, meter proof, repair requests, and move-out acknowledgements with a PIN.',
  },
  {
    icon: Handshake,
    title: 'Move-Out & Deposit Settlements',
    description:
      'Draft deductions, finalize the statement, and send a clean PDF to the tenant before vacating.',
  },
  {
    icon: Landmark,
    title: 'Expenses, Net Profit & KRA MRI Pack',
    description:
      'Log property expenses separately from gross-basis MRI planning, then export CSV or PDF.',
  },
]

const steps = [
  {
    title: 'Set up properties and units',
    description:
      'Add floors, rents, utility rates, tenants, and room photos for each building.',
  },
  {
    title: 'Run monthly billing and meter proof',
    description:
      'Enter readings, attach meter photos, send receipts, and close the month with a rollover.',
  },
  {
    title: 'Share self-service links',
    description:
      'Give tenants /?tenant=1 and prospective renters /?listings=1. No app install required.',
  },
]

const reliability = [
  {
    icon: ShieldCheck,
    title: 'Owner-Isolated RLS Security',
    description: 'Row-Level Security scopes each landlord, with public pages behind safe RPCs.',
  },
  {
    icon: BarChart3,
    title: 'One-Click JSON & CSV Backups',
    description: 'Download the full property ledger from Settings whenever you need it.',
  },
  {
    icon: MonitorSmartphone,
    title: 'Desktop & Android Ready',
    description: 'Responsive workspace plus an installable Home Screen experience.',
  },
]

type PreviewTab = 'billing' | 'meter' | 'photos'

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handleChange = () => setReduced(query.matches)

    query.addEventListener?.('change', handleChange)
    return () => query.removeEventListener?.('change', handleChange)
  }, [])

  return reduced
}

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1E3A8A] font-display text-lg font-extrabold text-[#FCFBF7] shadow-sm"
    >
      K
    </span>
  )
}

function WhatsAppHeaderLink() {
  return (
    <a
      href={SUPPORT_WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Keymoney IT Solutions on WhatsApp"
      className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] transition hover:bg-[#DCFCE7]"
    >
      <WhatsAppIcon className="size-4" />
    </a>
  )
}

function WhatsAppTextLink({ className = '' }: { className?: string }) {
  return (
    <a
      href={SUPPORT_WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`focus-ring inline-flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2 text-sm font-semibold text-[#15803D] transition hover:bg-[#DCFCE7] ${className}`}
    >
      <WhatsAppIcon className="size-4" />
      WhatsApp Support
    </a>
  )
}

function PreviewWorkspace() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('billing')
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (reducedMotion) {
      return
    }

    const timer = window.setInterval(() => {
      setActiveTab((current) =>
        current === 'billing' ? 'meter' : current === 'meter' ? 'photos' : 'billing',
      )
    }, 3500)

    return () => window.clearInterval(timer)
  }, [reducedMotion])

  const tabs: { value: PreviewTab; label: string }[] = [
    { value: 'billing', label: 'Billing' },
    { value: 'meter', label: 'Meter Proof' },
    { value: 'photos', label: 'Room Photos' },
  ]

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[#E2DDD2] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-[#E2DDD2] bg-[#F6F3EC] px-4 py-2.5">
        <p className="truncate text-sm font-semibold text-[#0F172A]">Acacia Heights</p>
        <span className="shrink-0 rounded-full border border-[#E2DDD2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569]">
          Sample Preview
        </span>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <div
          className="flex items-center gap-1 rounded-full bg-[#F6F3EC] p-1"
          role="tablist"
          aria-label="Preview panels"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.value

            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.value)}
                className={`flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-white text-[#1E3A8A] shadow-sm'
                    : 'text-[#475569] hover:text-[#1E3A8A]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div key={activeTab} className="landing-panel-fade">
          {activeTab === 'billing' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0 rounded-lg border border-[#E2DDD2] bg-[#FCFBF7] p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
                    Collected
                  </p>
                  <p className="mt-1 whitespace-nowrap font-mono text-sm font-bold text-[#0F172A]">
                    KES 85,000
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-[#E2DDD2] bg-[#FCFBF7] p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
                    Net Profit
                  </p>
                  <p className="mt-1 whitespace-nowrap font-mono text-sm font-bold text-[#1E3A8A]">
                    KES 61,200
                  </p>
                </div>
              </div>

              {[
                { unit: 'Unit A2', status: 'Paid', amount: 'KES 8,500' },
                { unit: 'Unit B1', status: 'Balance', amount: 'KES 3,200' },
              ].map((row) => (
                <div
                  key={row.unit}
                  className="flex items-center justify-between gap-3 rounded-md border border-[#E2DDD2] bg-white px-3 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-xs font-semibold text-[#0F172A]">
                      {row.unit}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        row.status === 'Paid'
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#FFF7ED] text-[#B45309]'
                      }`}
                    >
                      {row.status}
                    </span>
                  </span>
                  <span className="whitespace-nowrap font-mono text-xs font-semibold text-[#0F172A]">
                    {row.amount}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {activeTab === 'meter' ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#E2DDD2] bg-[#FCFBF7] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F172A]">Unit A2</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                    <CheckCircle2 className="size-3" aria-hidden="true" />
                    Photo Attached
                  </span>
                </div>
                <p className="mt-2 whitespace-nowrap font-mono text-xs text-[#475569]">
                  Prev 142 -&gt; New 160 | 18 m3
                </p>
              </div>

              <div className="flex items-center gap-3 rounded-lg border border-[#E2DDD2] bg-white p-3">
                <div className="relative flex size-14 shrink-0 items-center justify-center rounded-full border-4 border-[#E2DDD2] bg-[#F6F3EC]">
                  <Droplets className="size-5 text-[#1E3A8A]" aria-hidden="true" />
                  <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-[#1E3A8A] text-[9px] font-bold text-white">
                    2
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A]">Meter dial preview</p>
                  <p className="text-[11px] text-[#475569]">
                    Digits 01426, reading recorded with a photo.
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#475569]">
                Visible to tenant inside /?tenant=1
              </p>
            </div>
          ) : null}

          {activeTab === 'photos' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Living Room', tone: 'bg-[#EFF6FF]' },
                  { label: 'Kitchen', tone: 'bg-[#F6F3EC]' },
                  { label: 'Bedroom', tone: 'bg-[#EFF6FF]' },
                ].map((room) => (
                  <div
                    key={room.label}
                    className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-[#E2DDD2] ${room.tone} p-2 text-center`}
                  >
                    <Camera className="size-4 text-[#1E3A8A]" aria-hidden="true" />
                    <span className="text-[10px] font-semibold text-[#475569]">
                      {room.label}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2DDD2] bg-[#FCFBF7] px-3 py-2 text-[11px] text-[#475569]">
                <span className="whitespace-nowrap font-semibold text-[#0F172A]">
                  Vacant Unit C4
                </span>
                <span className="whitespace-nowrap">Public link ready</span>
                <span className="whitespace-nowrap text-[#047857]">ID validated</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-[#E2DDD2] bg-[#F6F3EC]/70 px-4 py-2.5 text-xs text-[#475569]">
        <span className="whitespace-nowrap">Mobile &amp; Desktop Ready</span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="size-2 rounded-full bg-[#059669] motion-safe:animate-pulse" />
          Live Sync
        </span>
      </div>
    </div>
  )
}

export function LandingPage() {
  const { openAuthModal, enterDemoMode, openTenantPortal, openPublicListing } = useKodi()
  const [menuOpen, setMenuOpen] = useState(false)

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="w-full min-h-screen overflow-x-hidden bg-[#FCFBF7] text-[#0F172A]">
      <header className="sticky top-0 z-40 h-16 border-b border-[#E2DDD2] bg-[#FCFBF7]/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="/" className="flex shrink-0 items-center gap-2.5">
            <BrandMark />
            <span className="whitespace-nowrap font-display text-lg font-bold tracking-tight">
              Kodi<span className="text-[#2563EB]">Flow</span>
            </span>
          </a>

          <nav aria-label="Landing sections" className="hidden items-center gap-7 lg:flex">
            {navigation.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="focus-ring whitespace-nowrap rounded-sm text-sm font-medium text-[#475569] transition hover:text-[#1E3A8A]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <WhatsAppHeaderLink />
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="focus-ring whitespace-nowrap rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#1E3A8A] transition hover:bg-[#F6F3EC]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={enterDemoMode}
              className="focus-ring whitespace-nowrap rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#172B63]"
            >
              Try Live Demo
            </button>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <WhatsAppHeaderLink />
            <button
              type="button"
              onClick={() => setMenuOpen((current) => !current)}
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="focus-ring inline-flex size-9 items-center justify-center rounded-lg border border-[#E2DDD2] bg-white text-[#1E3A8A]"
            >
              {menuOpen ? (
                <X className="size-4" aria-hidden="true" />
              ) : (
                <Menu className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div
            id="landing-mobile-menu"
            className="border-t border-[#E2DDD2] bg-[#FCFBF7] px-4 py-4 lg:hidden"
          >
            <nav aria-label="Mobile landing sections" className="flex flex-col gap-1">
              {navigation.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={closeMenu}
                  className="focus-ring rounded-md px-3 py-2 text-sm font-medium text-[#475569] hover:bg-[#F6F3EC] hover:text-[#1E3A8A]"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-3 flex flex-col gap-2 border-t border-[#E2DDD2] pt-3">
              <button
                type="button"
                onClick={() => {
                  closeMenu()
                  openAuthModal('signin')
                }}
                className="focus-ring w-full rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#1E3A8A]"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenu()
                  enterDemoMode()
                }}
                className="focus-ring w-full rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white"
              >
                Try Live Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenu()
                  openTenantPortal()
                }}
                className="focus-ring w-full rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
              >
                Tenant Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenu()
                  openPublicListing()
                }}
                className="focus-ring w-full rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
              >
                Vacant Houses
              </button>
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2 text-sm font-semibold text-[#15803D]"
              >
                <WhatsAppIcon className="size-4" />
                WhatsApp Support
              </a>
              <a
                href={SUPPORT_PHONE_HREF}
                className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
              >
                <Phone className="size-4 text-[#1E3A8A]" aria-hidden="true" />
                Call {SUPPORT_PHONE_DISPLAY}
              </a>
            </div>
          </div>
        ) : null}
      </header>

      <main>
        <section className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="w-full min-w-0 lg:col-span-6">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#E2DDD2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E3A8A]">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Built for Kenyan Landlords &amp; Property Managers
              </p>
              <h1 className="mt-4 text-3xl font-bold leading-[1.12] tracking-tight text-[#0F172A] sm:text-4xl lg:text-[46px]">
                Manage units, billing, meter proof, and vacant listings in one calm
                workspace.
              </h1>
              <p className="mt-4 w-full max-w-[540px] text-base leading-relaxed text-[#475569] sm:text-lg">
                Track rent and arrears, attach water and electricity meter photos visible
                to tenants, share vacant house links with room photos, and export net
                profit reports.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#172B63] sm:w-auto"
                >
                  Start Free / Sign In
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E2DDD2] bg-white px-5 py-3 text-sm font-semibold text-[#1E3A8A] transition hover:bg-[#F6F3EC] sm:w-auto"
                >
                  Try Live Demo
                </button>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-[#1E3A8A]">
                <button
                  type="button"
                  onClick={() => openTenantPortal()}
                  className="focus-ring inline-flex items-center gap-1 rounded-sm hover:text-[#2563EB]"
                >
                  Tenant Portal
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => openPublicListing()}
                  className="focus-ring inline-flex items-center gap-1 rounded-sm hover:text-[#2563EB]"
                >
                  Browse Vacant Houses
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="w-full min-w-0 lg:col-span-6">
              <PreviewWorkspace />
            </div>
          </div>
        </section>

        <section
          id="features"
          className="border-t border-[#E2DDD2]/70 py-14 lg:py-20"
        >
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="mb-10 w-full max-w-[680px]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1E3A8A]">
                Core Capabilities
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                One workspace for the whole rental month.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#475569]">
                Everything you need to run residential properties, collect rent,
                document meter readings, and share vacant units.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {capabilities.map((capability) => (
                <article
                  key={capability.title}
                  className="flex h-full flex-col rounded-xl border border-[#E2DDD2] bg-white p-6 shadow-sm"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1E3A8A]">
                    <capability.icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                    {capability.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                    {capability.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="border-t border-[#E2DDD2]/70 bg-[#F6F3EC]/60 py-14 lg:py-20"
        >
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="mb-10 w-full max-w-[640px]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1E3A8A]">
                How It Works
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                From setup to shared links in three steps.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {steps.map((step, index) => (
                <article
                  key={step.title}
                  className="flex h-full flex-col rounded-xl border border-[#E2DDD2] bg-white p-6 shadow-sm"
                >
                  <span className="font-mono text-sm font-bold text-[#1E3A8A]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                    {step.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          id="portals"
          className="border-t border-[#E2DDD2]/70 py-14 lg:py-20"
        >
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="mb-10 w-full max-w-[680px]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1E3A8A]">
                Portals
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Built for every role.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <article className="flex h-full flex-col rounded-xl border border-[#E2DDD2] bg-white p-6 shadow-sm">
                <UserRound className="size-6 text-[#1E3A8A]" aria-hidden="true" />
                <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                  Landlords &amp; Managers
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[#475569]">
                  Sign in to your owner workspace or explore the demo portfolio first.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openAuthModal('signin')}
                    className="focus-ring rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172B63]"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={enterDemoMode}
                    className="focus-ring rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#1E3A8A] hover:bg-[#F6F3EC]"
                  >
                    Try Live Demo
                  </button>
                </div>
              </article>

              <article className="flex h-full flex-col rounded-xl border border-[#E2DDD2] bg-white p-6 shadow-sm">
                <Smartphone className="size-6 text-[#1E3A8A]" aria-hidden="true" />
                <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                  Current Tenants
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[#475569]">
                  Open your bills, receipts, meter proof, repair desk, and move-out
                  statements.
                </p>
                <button
                  type="button"
                  onClick={() => openTenantPortal()}
                  className="focus-ring mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#1E3A8A] hover:bg-[#F6F3EC]"
                >
                  Open Tenant Portal
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </article>

              <article className="flex h-full flex-col rounded-xl border border-[#E2DDD2] bg-white p-6 shadow-sm">
                <Building2 className="size-6 text-[#1E3A8A]" aria-hidden="true" />
                <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                  Looking for a House?
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[#475569]">
                  Browse vacant units with room photos and apply online in minutes.
                </p>
                <button
                  type="button"
                  onClick={() => openPublicListing()}
                  className="focus-ring mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#1E3A8A] hover:bg-[#F6F3EC]"
                >
                  Browse Vacant Houses
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </article>
            </div>
          </div>
        </section>

        <section className="border-t border-[#E2DDD2]/70 py-10">
          <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 gap-5 px-4 sm:px-6 md:grid-cols-3 lg:px-8">
            {reliability.map((item) => (
              <div key={item.title} className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1E3A8A]">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0F172A]">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#475569]">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          id="support"
          className="border-t border-[#E2DDD2]/70 py-12 lg:py-16"
        >
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-6 rounded-2xl border border-[#E2DDD2] bg-white p-6 shadow-sm sm:p-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="w-full max-w-[520px]">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1E3A8A]">
                  Support
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A]">
                  Need Help or Onboarding Support?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  Support by {SUPPORT_PROVIDER}. Call or message us on WhatsApp for
                  setup, billing, or onboarding help.
                </p>
              </div>

              <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
                <a
                  href={SUPPORT_PHONE_HREF}
                  className="focus-ring inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E2DDD2] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E3A8A] hover:bg-[#F6F3EC]"
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {SUPPORT_PHONE_DISPLAY}
                </a>
                <WhatsAppTextLink className="justify-center whitespace-nowrap" />
              </div>
            </div>
          </div>
        </section>

        <section className="py-12 lg:py-16">
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl border border-[#E2DDD2] bg-[#F6F3EC] px-6 py-10 text-center sm:py-12">
              <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Ready to run a calmer rental month?
              </h2>
              <p className="mx-auto mt-3 w-full max-w-[520px] text-base leading-relaxed text-[#475569]">
                Sign in to manage your properties or explore KodiFlow instantly with
                sample data.
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className="focus-ring w-full rounded-lg bg-[#1E3A8A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#172B63] sm:w-auto"
                >
                  Start Free / Sign In
                </button>
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="focus-ring w-full rounded-lg border border-[#E2DDD2] bg-white px-5 py-3 text-sm font-semibold text-[#1E3A8A] hover:bg-[#FCFBF7] sm:w-auto"
                >
                  Try Live Demo
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2DDD2] bg-white">
        <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <div className="flex items-center gap-2.5">
                <BrandMark />
                <p className="font-display text-base font-bold">KodiFlow</p>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                Rental and property management for Kenyan landlords, managers, and
                tenants.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#64748B]">
                Portals
              </p>
              <div className="mt-3 flex flex-col items-start gap-2 text-sm">
                <button
                  type="button"
                  onClick={() => openTenantPortal()}
                  className="focus-ring rounded-sm text-[#0F172A] hover:text-[#1E3A8A]"
                >
                  Tenant Portal
                </button>
                <button
                  type="button"
                  onClick={() => openPublicListing()}
                  className="focus-ring rounded-sm text-[#0F172A] hover:text-[#1E3A8A]"
                >
                  Vacant Houses
                </button>
                <a
                  href="/?privacy=1"
                  className="focus-ring rounded-sm text-[#0F172A] hover:text-[#1E3A8A]"
                >
                  Privacy Policy
                </a>
                <a
                  href="/?terms=1"
                  className="focus-ring rounded-sm text-[#0F172A] hover:text-[#1E3A8A]"
                >
                  Terms of Service
                </a>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#64748B]">
                Support
              </p>
              <div className="mt-3 flex flex-col items-start gap-2 text-sm">
                <p className="font-semibold text-[#0F172A]">{SUPPORT_PROVIDER}</p>
                <a
                  href={SUPPORT_PHONE_HREF}
                  className="focus-ring inline-flex items-center gap-2 rounded-sm text-[#0F172A] hover:text-[#1E3A8A]"
                >
                  <Phone className="size-4 text-[#1E3A8A]" aria-hidden="true" />
                  {SUPPORT_PHONE_DISPLAY}
                </a>
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring inline-flex items-center gap-2 rounded-sm text-[#0F172A] hover:text-[#15803D]"
                >
                  <WhatsAppIcon className="size-4 text-[#15803D]" />
                  WhatsApp Support
                </a>
              </div>
            </div>
          </div>

          <div className="border-t border-[#E2DDD2] py-5 text-center text-xs text-[#64748B]">
            KodiFlow Rental &amp; Property Management | Support &amp; Development:{' '}
            {SUPPORT_PROVIDER}
          </div>
        </div>
      </footer>
    </div>
  )
}
