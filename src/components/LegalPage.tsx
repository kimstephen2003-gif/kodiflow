import type { ReactNode } from 'react'
import { ArrowLeft, Building2, Headset, ShieldCheck } from 'lucide-react'
import { WhatsAppIcon } from './WhatsAppIcon'
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_HREF,
  SUPPORT_PROVIDER,
  SUPPORT_WHATSAPP_BASE_URL,
} from '../lib/support'

export type LegalPageKind = 'privacy' | 'terms'

interface LegalPageProps {
  kind: LegalPageKind
}

function LegalSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="border-t border-border pt-md first:border-t-0 first:pt-0">
      <h2 className="text-label text-royal">{title}</h2>
      <div className="mt-xs space-y-xs text-label text-text-muted">{children}</div>
    </section>
  )
}

function SupportLinks() {
  return (
    <div className="flex flex-wrap items-center gap-sm rounded-md border border-border bg-background p-sm text-label">
      <span className="text-text">{SUPPORT_PROVIDER}</span>
      <a
        href={SUPPORT_PHONE_HREF}
        className="focus-ring rounded-sm text-royal hover:underline"
      >
        {SUPPORT_PHONE_DISPLAY}
      </a>
      <a
        href={SUPPORT_WHATSAPP_BASE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="focus-ring inline-flex items-center gap-xs rounded-sm text-success hover:underline"
      >
        <WhatsAppIcon className="size-4" />
        WhatsApp
      </a>
    </div>
  )
}

function PrivacyContent() {
  return (
    <>
      <LegalSection title="Overview">
        <p>
          KodiFlow is a rental and property management workspace for landlords,
          caretakers, tenants, and rental applicants. This policy explains what data
          KodiFlow stores, how it is protected, and how to request deletion or help.
        </p>
      </LegalSection>

      <LegalSection title="Data KodiFlow stores">
        <ul className="list-disc space-y-xs pl-md">
          <li>
            Landlord account information such as owner or company name, email address,
            phone number, and authentication identifiers managed through Supabase Auth.
          </li>
          <li>
            Property and unit records, tenant details entered by landlords, leases,
            billing periods, payments, expenses, utility reconciliation, meter readings,
            move-out settlements, and net profit or KRA reports.
          </li>
          <li>
            Uploaded room photos and meter photos, with their metadata and public URLs.
            Image binaries are held in Supabase Storage, while records and URLs are held
            in the database.
          </li>
          <li>
            Rental applications containing applicant name, phone, email, ID number,
            occupation, preferred move-in date, occupants, notes, and status.
          </li>
          <li>
            Tenant portal account records with a phone number and a one-way hashed PIN
            or password. The plain PIN is never stored.
          </li>
          <li>
            Demo Mode data saved in your browser localStorage on this device until you
            clear it or use the app to replace it.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Google Sign-In and Google user data">
        <p>
          When you click Continue with Google, KodiFlow requests only basic profile
          scopes through Supabase Auth: <span className="font-mono">openid</span>, your
          email address, and your display name and profile photo (
          <span className="font-mono">profile</span>). This information is used strictly
          for authentication and account identification inside KodiFlow.
        </p>
        <p>
          KodiFlow does not access Gmail, Google Drive, Google Contacts, or Google
          Calendar. KodiFlow does not sell Google user data. Our use of information
          received from Google APIs adheres to the Google API Services User Data Policy,
          including the Limited Use requirements.
        </p>
      </LegalSection>

      <LegalSection title="How data is protected">
        <ul className="list-disc space-y-xs pl-md">
          <li>
            Supabase Row-Level Security isolates each landlord&apos;s rows so one owner
            cannot read or change another owner&apos;s data.
          </li>
          <li>
            Public pages such as vacant listings and the tenant portal use scoped RPCs
            that return only the fields needed for that page, not full owner tables.
          </li>
          <li>
            Data travels over HTTPS. Storage buckets use owner-scoped policies, and the
            tenant portal requires a registered phone number plus the tenant&apos;s PIN
            or password.
          </li>
          <li>
            Landlord workspaces, tenant portals, and public listings each have their own
            access rules, and per-owner branding is never replaced by platform support
            details.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Sharing and sale">
        <p>
          KodiFlow does not sell personal data. Data is processed by service providers
          that host, authenticate, or store it, such as Supabase and Vercel, and is
          disclosed only when required by law or to protect the service and its users.
          Payment flows may involve the mobile money provider a tenant chooses.
        </p>
      </LegalSection>

      <LegalSection title="Deletion and support requests">
        <p>
          You can clear Demo Mode data from your browser at any time. To request
          deletion, correction, or an export of your account data, contact{' '}
          {SUPPORT_PROVIDER}. We may ask you to verify ownership of the account or phone
          number before acting.
        </p>
        <SupportLinks />
      </LegalSection>

      <LegalSection title="Changes to this policy">
        <p>
          We may update this policy as KodiFlow changes. The latest version is always
          available at /?privacy=1, and material changes will be reflected by the date
          on this page.
        </p>
      </LegalSection>
    </>
  )
}

function TermsContent() {
  return (
    <>
      <LegalSection title="Acceptance">
        <p>
          By using KodiFlow you agree to these terms. If you do not agree, do not use the
          service or the public tenant and listing links.
        </p>
      </LegalSection>

      <LegalSection title="The service">
        <p>
          KodiFlow provides rental and property management tools for landlords,
          managers, caretakers, tenants, and prospective tenants. Features include unit
          and tenant records, billing, meter readings with photo proof, room photo
          listings, tenant self-service, move-out settlements, expenses, net profit, and
          KRA MRI planning exports. Features may change or be added over time.
        </p>
      </LegalSection>

      <LegalSection title="Accounts and Google sign-in">
        <p>
          You are responsible for the accuracy of your account details and for keeping
          your login credentials and tenant PINs secure. Google sign-in is provided
          through Supabase Auth for authentication only. Activity performed under your
          account is your responsibility.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <ul className="list-disc space-y-xs pl-md">
          <li>Do not use KodiFlow for unlawful, fraudulent, or abusive purposes.</li>
          <li>
            Do not attempt to access another owner&apos;s workspace, scrape the service,
            or bypass its access controls.
          </li>
          <li>
            Do not submit false rental applications or upload content you have no right
            to share.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Landlord responsibilities">
        <p>
          Landlords and managers are responsible for the tenant and applicant data they
          enter, for having a lawful basis to collect it, and for the accuracy of bills,
          balances, and notices they send. KodiFlow is a record-keeping tool, not a
          substitute for your own legal or accounting obligations.
        </p>
      </LegalSection>

      <LegalSection title="Tenant and applicant responsibilities">
        <p>
          Tenants and applicants must provide accurate information, keep their PIN or
          password private, and use the portal only for units they are authorized to
          access.
        </p>
      </LegalSection>

      <LegalSection title="Data and content">
        <p>
          You keep ownership of the records and photos you upload. You grant KodiFlow
          the permission needed to store, process, and display them to operate the
          service. Public listings and tenant links show only the fields needed for
          those pages.
        </p>
      </LegalSection>

      <LegalSection title="No professional advice">
        <p>
          KodiFlow does not provide legal, tax, or accounting advice. KRA MRI figures,
          net profit summaries, and utility reconciliation are planning aids only.
          Confirm rates, filings, and deductions with a qualified professional or KRA
          before acting.
        </p>
      </LegalSection>

      <LegalSection title="Availability and limitation of liability">
        <p>
          The service is provided on an as available basis. To the extent permitted by
          law, KodiFlow and its support provider are not liable for indirect losses,
          lost profits, or decisions made from report figures. Nothing here limits
          rights that cannot be limited under Kenyan law.
        </p>
      </LegalSection>

      <LegalSection title="Termination">
        <p>
          You may stop using the service at any time. We may suspend access for misuse
          or security reasons. Data deletion requests can be made through the support
          contact below.
        </p>
      </LegalSection>

      <LegalSection title="Governing law and contact">
        <p>
          These terms are governed by the laws of Kenya. Questions about the service,
          data, or these terms go to {SUPPORT_PROVIDER}.
        </p>
        <SupportLinks />
      </LegalSection>
    </>
  )
}

export function LegalPage({ kind }: LegalPageProps) {
  const isPrivacy = kind === 'privacy'
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Service'

  return (
    <div className="min-h-screen bg-background text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-sm px-md py-sm lg:px-lg">
          <a href="/" className="focus-ring flex items-center gap-sm rounded-md">
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-md bg-royal font-display text-lg font-extrabold text-primary-contrast shadow-card"
            >
              K
            </span>
            <span className="font-display text-label font-bold">KodiFlow</span>
          </a>
          <nav aria-label="Legal pages" className="flex items-center gap-md text-caption">
            <a
              href="/"
              className="focus-ring inline-flex items-center gap-xs rounded-sm text-text-muted hover:text-royal"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Home
            </a>
            <a
              href="/?privacy=1"
              aria-current={isPrivacy ? 'page' : undefined}
              className={`focus-ring rounded-sm ${
                isPrivacy ? 'text-royal' : 'text-text-muted hover:text-royal'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/?terms=1"
              aria-current={!isPrivacy ? 'page' : undefined}
              className={`focus-ring rounded-sm ${
                !isPrivacy ? 'text-royal' : 'text-text-muted hover:text-royal'
              }`}
            >
              Terms of Service
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-md py-xl lg:px-lg">
        <p className="inline-flex items-center gap-xs text-caption uppercase tracking-wide text-royal">
          <Building2 className="size-3.5" aria-hidden="true" />
          KodiFlow legal
        </p>
        <h1 className="text-title mt-xs text-text">{title}</h1>
        <p className="mt-xs text-caption text-text-muted">Last updated: 18 December 2026</p>

        <div className="mt-lg space-y-lg rounded-lg border border-border bg-surface p-lg shadow-card">
          <div className="flex items-start gap-sm rounded-md border border-border bg-background p-sm text-caption text-text-muted">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-royal" aria-hidden="true" />
            <p>
              KodiFlow is built for Kenyan landlords and property managers. These pages
              are public and do not require an account.
            </p>
          </div>

          {isPrivacy ? <PrivacyContent /> : <TermsContent />}
        </div>

        <div className="mt-lg flex flex-wrap items-center justify-between gap-sm rounded-md border border-border bg-surface p-md text-caption text-text-muted">
          <span className="inline-flex items-center gap-xs">
            <Headset className="size-3.5 text-royal" aria-hidden="true" />
            Support: {SUPPORT_PROVIDER} · {SUPPORT_PHONE_DISPLAY}
          </span>
          <span className="flex items-center gap-sm">
            <a href="/?privacy=1" className="focus-ring rounded-sm hover:text-royal">
              Privacy
            </a>
            <a href="/?terms=1" className="focus-ring rounded-sm hover:text-royal">
              Terms
            </a>
          </span>
        </div>
      </main>
    </div>
  )
}
