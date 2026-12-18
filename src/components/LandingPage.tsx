import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  Camera,
  CheckCircle2,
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
} from 'lucide-react';
import { Button } from './Button';
import { WhatsAppIcon } from './WhatsAppIcon';
import { useKodi } from '../context/KodiContext';
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_HREF,
  SUPPORT_PROVIDER,
  SUPPORT_WHATSAPP_URL,
} from '../lib/support';

const navigation = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#portals', label: 'Portals' },
  { href: '#support', label: 'Support' },
];

const capabilities = [
  {
    icon: Receipt,
    title: 'Unit Ledger & Month-End Rollover',
    description:
      'Arrears and overpayments carry forward cleanly, balances stay per unit, and receipts export as printable PDFs with WhatsApp sharing.',
  },
  {
    icon: Gauge,
    title: 'Bulk Meter Sheet with Photo Proof',
    description:
      'Enter water and electricity readings in one sheet, catch spikes before saving, and attach zoomable meter photos that tenants can inspect in the portal.',
  },
  {
    icon: Images,
    title: 'Vacant Listings & Room Photo Gallery',
    description:
      'Share a public listings link with inline room photos, thumbnails, and application forms that validate ID numbers as digits only.',
  },
  {
    icon: Smartphone,
    title: 'Tenant Self-Service Portal',
    description:
      'Tenants see bills, receipts, meter proof, repair requests, and move-out settlement acknowledgements from a PIN-protected link.',
  },
  {
    icon: Handshake,
    title: 'Move-Out & Deposit Settlements',
    description:
      'Draft deductions, finalize the statement, and send it to the tenant before vacating, with a clean PDF for both sides.',
  },
  {
    icon: Landmark,
    title: 'Expenses, Net Profit & KRA MRI Pack',
    description:
      'Property expenses stay separate from gross-basis MRI planning, with Excel-ready CSV and printable PDF exports.',
  },
];

const steps = [
  {
    icon: Building2,
    title: 'Set up properties and units',
    description:
      'Add floors, rents, utility rates, and room photos for each building in your workspace.',
  },
  {
    icon: CalendarCheck,
    title: 'Run monthly billing and meter proof',
    description:
      'Enter readings, attach meter photos, send receipts, and close the month with one rollover.',
  },
  {
    icon: Smartphone,
    title: 'Share self-service links',
    description:
      'Give tenants /?tenant=1 and prospective renters /?listings=1. No app install required.',
  },
];

const reliability = [
  {
    icon: ShieldCheck,
    title: 'Row-Level Security (RLS)',
    description: 'Owner-scoped data, with public routes kept behind safe RPCs.',
  },
  {
    icon: BarChart3,
    title: 'One-Click JSON & CSV Backups',
    description: 'Download the full property ledger from Settings whenever you need it.',
  },
  {
    icon: MonitorSmartphone,
    title: 'Desktop & Mobile Ready',
    description:
      'Responsive workspace, installable Android Home Screen experience, zero dark-mode glare.',
  },
];

function BrandMark({ size = 'size-9' }: { size?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${size} flex shrink-0 items-center justify-center rounded-md bg-royal font-display text-lg font-extrabold text-primary-contrast shadow-card`}
    >
      K
    </span>
  );
}

function WhatsAppLink({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href={SUPPORT_WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Keymoney IT Solutions on WhatsApp"
      className={`focus-ring inline-flex items-center justify-center gap-xs rounded-full border border-success/30 bg-success-soft text-success hover:border-success/60 hover:bg-success hover:text-white ${
        compact ? 'size-9' : 'px-sm py-xs text-caption'
      }`}
    >
      <WhatsAppIcon className="size-4" />
      {compact ? null : 'WhatsApp'}
    </a>
  );
}

export function LandingPage() {
  const { openAuthModal, enterDemoMode, openTenantPortal, openPublicListing } = useKodi();
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <div className="min-h-screen bg-background text-text">
      <header className="navbar-glass sticky top-0 z-40 border-b border-border">
        <div className="mx-auto flex h-[var(--nav-height)] max-w-page items-center justify-between gap-sm px-md lg:px-lg">
          <a href="/" className="focus-ring flex min-w-0 items-center gap-sm rounded-md">
            <BrandMark />
            <span className="truncate font-display text-lg font-bold tracking-tight">
              Kodi<span className="text-electric">Flow</span>
            </span>
          </a>

          <nav aria-label="Landing sections" className="hidden items-center gap-md lg:flex">
            {navigation.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="focus-ring rounded-sm px-xs py-xs text-label text-text-muted hover:text-royal"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-xs sm:gap-sm">
            <WhatsAppLink compact />
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="focus-ring hidden rounded-md border border-border bg-surface px-sm py-xs text-label text-text hover:border-secondary/50 sm:inline-flex"
            >
              Sign In
            </button>
            <Button className="hidden sm:inline-flex" onClick={enterDemoMode}>
              Try Live Demo
            </Button>
            <button
              type="button"
              onClick={() => setMenuOpen((current) => !current)}
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="focus-ring inline-flex size-9 items-center justify-center rounded-md border border-border bg-surface text-text-muted lg:hidden"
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
            className="border-t border-border bg-surface px-md py-md lg:hidden"
          >
            <nav aria-label="Mobile landing sections" className="flex flex-col gap-xs">
              {navigation.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={closeMenu}
                  className="focus-ring rounded-sm px-sm py-sm text-label text-text hover:bg-background"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-sm flex items-center gap-sm border-t border-border pt-sm">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  closeMenu();
                  openAuthModal('signin');
                }}
              >
                Sign In
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  closeMenu();
                  enterDemoMode();
                }}
              >
                Try Live Demo
              </Button>
            </div>
            <div className="mt-sm flex justify-center">
              <WhatsAppLink />
            </div>
          </div>
        ) : null}
      </header>

      <main>
        <section className="mx-auto grid max-w-page gap-xl px-md py-xl lg:grid-cols-12 lg:items-center lg:px-lg lg:py-2xl">
          <div className="lg:col-span-7">
            <p className="inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-royal">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Built for Kenyan Landlords &amp; Property Managers
            </p>
            <h1 className="text-hero mt-md text-text">
              Manage units, billing, meter proof, and vacant listings in one calm
              workspace.
            </h1>
            <p className="mt-md max-w-2xl text-body text-text-muted">
              Track rent, arrears, water and electricity meter photo proof, room-photo
              listings, move-out settlements, and net profit in one calm place.
            </p>
            <div className="mt-lg flex flex-wrap items-center gap-sm">
              <Button onClick={() => openAuthModal('signin')}>
                Start Free / Sign In
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
              <Button variant="secondary" onClick={enterDemoMode}>
                Try Live Demo
              </Button>
            </div>
            <div className="mt-md flex flex-wrap items-center gap-md text-caption">
              <button
                type="button"
                onClick={() => openTenantPortal()}
                className="focus-ring rounded-sm text-royal hover:text-electric"
              >
                Tenant Portal
              </button>
              <span className="text-border" aria-hidden="true">
                |
              </span>
              <button
                type="button"
                onClick={() => openPublicListing()}
                className="focus-ring rounded-sm text-royal hover:text-electric"
              >
                Browse Vacant Houses
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative mx-auto w-full max-w-md space-y-sm">
              <div
                className="landing-preview-card rounded-lg border border-border bg-surface p-md shadow-card"
                style={{ animationDelay: '0s' }}
              >
                <div className="flex items-center justify-between gap-sm">
                  <p className="text-caption uppercase tracking-wide text-text-muted">
                    Sample preview
                  </p>
                  <span className="rounded-full bg-royal/10 px-sm py-xs text-caption text-royal">
                    Billing
                  </span>
                </div>
                <p className="mt-sm text-label text-text">Acacia Heights · Unit A2</p>
                <div className="mt-sm flex items-end justify-between gap-sm">
                  <div>
                    <p className="text-caption text-text-muted">Balance due</p>
                    <p className="text-kpi text-royal">KES 8,500</p>
                  </div>
                  <span className="inline-flex items-center gap-xs rounded-full border border-success/30 bg-success-soft px-sm py-xs text-caption text-success">
                    <CheckCircle2 className="size-3" aria-hidden="true" />
                    Rent posted
                  </span>
                </div>
              </div>

              <div
                className="landing-preview-card ml-auto w-[92%] rounded-lg border border-border bg-surface p-md shadow-card"
                style={{ animationDelay: '2.5s' }}
              >
                <div className="flex items-center justify-between gap-sm">
                  <p className="text-caption uppercase tracking-wide text-text-muted">
                    Sample preview
                  </p>
                  <span className="rounded-full bg-royal/10 px-sm py-xs text-caption text-royal">
                    Meter Proof
                  </span>
                </div>
                <div className="mt-sm flex items-center gap-sm">
                  <span className="flex size-11 items-center justify-center rounded-md bg-background text-royal">
                    <Camera className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-label text-text">Meter Photo Attached</p>
                    <p className="text-caption font-normal text-text-muted">
                      Water · 18 m³ · zoomable in tenant portal
                    </p>
                  </div>
                </div>
              </div>

              <div
                className="landing-preview-card w-[86%] rounded-lg border border-border bg-surface p-md shadow-card"
                style={{ animationDelay: '5s' }}
              >
                <div className="flex items-center justify-between gap-sm">
                  <p className="text-caption uppercase tracking-wide text-text-muted">
                    Sample preview
                  </p>
                  <span className="rounded-full bg-royal/10 px-sm py-xs text-caption text-royal">
                    Room Photos
                  </span>
                </div>
                <div className="mt-sm grid grid-cols-3 gap-xs">
                  {['Living', 'Bedroom', 'Kitchen'].map((label) => (
                    <div
                      key={label}
                      className="flex aspect-square items-center justify-center rounded-sm border border-border bg-background text-caption text-text-muted"
                    >
                      {label}
                    </div>
                  ))}
                </div>
              </div>

              <div className="landing-status-pill inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted shadow-card">
                <span className="size-2 rounded-full bg-success" aria-hidden="true" />
                Net Profit · live from your ledger
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          className="mx-auto max-w-page scroll-mt-24 px-md py-xl lg:px-lg"
        >
          <div className="max-w-2xl">
            <p className="text-caption uppercase tracking-wide text-royal">Core capabilities</p>
            <h2 className="text-title mt-xs text-text">
              One workspace for the whole rental month.
            </h2>
            <p className="mt-sm text-body text-text-muted">
              Every feature below is already part of KodiFlow. No add-ons, no invented
              extras.
            </p>
          </div>
          <div className="mt-lg grid gap-md md:grid-cols-2 lg:grid-cols-3">
            {capabilities.map((capability) => (
              <article
                key={capability.title}
                className="pulse-box flex h-full flex-col rounded-lg border border-border bg-surface p-lg shadow-card"
              >
                <span className="flex size-10 items-center justify-center rounded-md bg-royal/10 text-royal">
                  <capability.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-sm text-label text-text">{capability.title}</h3>
                <p className="mt-xs text-caption font-normal text-text-muted">
                  {capability.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="how-it-works"
          className="scroll-mt-24 border-y border-border bg-surface"
        >
          <div className="mx-auto max-w-page px-md py-xl lg:px-lg">
            <div className="max-w-2xl">
              <p className="text-caption uppercase tracking-wide text-royal">How it works</p>
              <h2 className="text-title mt-xs text-text">From setup to shared links in three steps.</h2>
            </div>
            <ol className="mt-lg grid gap-md lg:grid-cols-3">
              {steps.map((step, index) => (
                <li
                  key={step.title}
                  className="rounded-lg border border-border bg-background p-lg"
                >
                  <div className="flex items-center gap-sm">
                    <span className="flex size-9 items-center justify-center rounded-full bg-royal font-mono text-label text-royal-contrast">
                      {index + 1}
                    </span>
                    <step.icon className="size-5 text-royal" aria-hidden="true" />
                  </div>
                  <h3 className="mt-sm text-label text-text">{step.title}</h3>
                  <p className="mt-xs text-caption font-normal text-text-muted">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="portals"
          className="mx-auto max-w-page scroll-mt-24 px-md py-xl lg:px-lg"
        >
          <div className="max-w-2xl">
            <p className="text-caption uppercase tracking-wide text-royal">Portals</p>
            <h2 className="text-title mt-xs text-text">Built for every role.</h2>
          </div>
          <div className="mt-lg grid gap-md md:grid-cols-3">
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="focus-ring pulse-box rounded-lg border border-border bg-surface p-lg text-left shadow-card"
            >
              <UserRound className="size-6 text-royal" aria-hidden="true" />
              <h3 className="mt-sm text-label text-text">Landlords &amp; Managers</h3>
              <p className="mt-xs text-caption font-normal text-text-muted">
                Sign in to your owner workspace, or explore the demo portfolio first.
              </p>
              <span className="mt-sm inline-flex items-center gap-xs text-caption text-royal">
                Open sign in
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => openTenantPortal()}
              className="focus-ring pulse-box rounded-lg border border-border bg-surface p-lg text-left shadow-card"
            >
              <Smartphone className="size-6 text-royal" aria-hidden="true" />
              <h3 className="mt-sm text-label text-text">Current Tenants</h3>
              <p className="mt-xs text-caption font-normal text-text-muted">
                Open the tenant portal for bills, receipts, meter proof, and repair
                requests.
              </p>
              <span className="mt-sm inline-flex items-center gap-xs text-caption text-royal">
                Go to /?tenant=1
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => openPublicListing()}
              className="focus-ring pulse-box rounded-lg border border-border bg-surface p-lg text-left shadow-card"
            >
              <HouseIcon />
              <h3 className="mt-sm text-label text-text">Looking for a House?</h3>
              <p className="mt-xs text-caption font-normal text-text-muted">
                Browse vacant units with room photos and apply online in minutes.
              </p>
              <span className="mt-sm inline-flex items-center gap-xs text-caption text-royal">
                Go to /?listings=1
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
            </button>
          </div>
        </section>

        <section className="border-y border-border bg-surface">
          <div className="mx-auto grid max-w-page gap-md px-md py-lg md:grid-cols-3 lg:px-lg">
            {reliability.map((item) => (
              <div key={item.title} className="flex items-start gap-sm">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-royal/10 text-royal">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-label text-text">{item.title}</p>
                  <p className="text-caption font-normal text-text-muted">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          id="support"
          className="mx-auto max-w-page scroll-mt-24 px-md py-xl lg:px-lg"
        >
          <div className="rounded-lg border border-border bg-surface p-lg shadow-card md:p-xl">
            <div className="grid gap-lg md:grid-cols-12 md:items-center">
              <div className="md:col-span-7">
                <p className="text-caption uppercase tracking-wide text-royal">Support</p>
                <h2 className="text-title mt-xs text-text">
                  Need Help or Onboarding Support?
                </h2>
                <p className="mt-sm text-body text-text-muted">
                  Support by {SUPPORT_PROVIDER}. Reach a real person for setup,
                  onboarding, billing questions, or meter sheet help.
                </p>
              </div>
              <div className="flex flex-col gap-sm md:col-span-5">
                <a
                  href={SUPPORT_PHONE_HREF}
                  className="focus-ring inline-flex items-center justify-center gap-sm rounded-md border border-border bg-background px-md py-sm text-label text-text hover:border-royal/50"
                >
                  <Phone className="size-4 text-royal" aria-hidden="true" />
                  {SUPPORT_PHONE_DISPLAY}
                </a>
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring inline-flex items-center justify-center gap-sm rounded-md border border-success/30 bg-success-soft px-md py-sm text-label text-success hover:border-success/60 hover:bg-success hover:text-white"
                >
                  <WhatsAppIcon className="size-4" />
                  WhatsApp Support ({SUPPORT_PHONE_DISPLAY})
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-page px-md pb-xl lg:px-lg">
          <div className="rounded-lg border border-border bg-background p-lg text-center md:p-xl">
            <h2 className="text-title text-text">
              Ready to run a calmer rental month?
            </h2>
            <p className="mx-auto mt-sm max-w-xl text-body text-text-muted">
              Sign in to your workspace or open the demo and click through billing,
              meter proof, listings, and reports.
            </p>
            <div className="mt-md flex flex-wrap justify-center gap-sm">
              <Button onClick={() => openAuthModal('signin')}>Sign In</Button>
              <Button variant="secondary" onClick={enterDemoMode}>
                Try Live Demo
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto grid max-w-page gap-lg px-md py-xl md:grid-cols-3 lg:px-lg">
          <div>
            <div className="flex items-center gap-sm">
              <BrandMark size="size-8" />
              <p className="font-display text-label font-bold">KodiFlow</p>
            </div>
            <p className="mt-sm text-caption font-normal text-text-muted">
              Rental &amp; property management for Kenyan landlords, managers, and
              tenants.
            </p>
          </div>
          <div>
            <p className="text-caption uppercase tracking-wide text-text-muted">Portals</p>
            <div className="mt-sm flex flex-col gap-xs text-label">
              <button
                type="button"
                onClick={() => openTenantPortal()}
                className="focus-ring self-start rounded-sm text-text hover:text-royal"
              >
                Tenant Portal
              </button>
              <button
                type="button"
                onClick={() => openPublicListing()}
                className="focus-ring self-start rounded-sm text-text hover:text-royal"
              >
                Vacant Houses
              </button>
            </div>
          </div>
          <div>
            <p className="text-caption uppercase tracking-wide text-text-muted">Support</p>
            <div className="mt-sm text-label">
              <p className="text-text">{SUPPORT_PROVIDER}</p>
              <a
                href={SUPPORT_PHONE_HREF}
                className="focus-ring mt-xs inline-flex items-center gap-xs rounded-sm text-text hover:text-royal"
              >
                <Phone className="size-3.5" aria-hidden="true" />
                {SUPPORT_PHONE_DISPLAY}
              </a>
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring mt-xs flex items-center gap-xs rounded-sm text-text hover:text-success"
              >
                <WhatsAppIcon className="size-4" />
                WhatsApp Support
              </a>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center justify-between gap-xs border-t border-border px-md py-md text-center text-caption text-text-muted sm:flex-row sm:text-left">
          <p>
            KodiFlow Rental &amp; Property Management | Support &amp; Development:{' '}
            {SUPPORT_PROVIDER}
          </p>
          <div className="flex items-center gap-md">
            <a href="/?privacy=1" className="focus-ring rounded-sm hover:text-royal">
              Privacy Policy
            </a>
            <a href="/?terms=1" className="focus-ring rounded-sm hover:text-royal">
              Terms of Service
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function HouseIcon() {
  return <Building2 className="size-6 text-royal" aria-hidden="true" />;
}
