import { Headset, Phone } from 'lucide-react'
import { WhatsAppIcon } from './WhatsAppIcon'
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_HREF,
  SUPPORT_PROVIDER,
  SUPPORT_WHATSAPP_URL,
} from '../lib/support'

export function PlatformSupportCard() {
  return (
    <section
      aria-label="Platform support"
      className="pulse-box rounded-lg border border-border bg-surface shadow-card"
    >
      <div className="flex flex-col gap-sm border-b border-border p-lg md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-caption uppercase tracking-wide text-royal">Settings</p>
          <h2 className="text-section text-primary">Platform Support</h2>
          <p className="mt-xs text-label text-text-muted">
            KodiFlow platform help from {SUPPORT_PROVIDER}. This support contact never
            replaces your own owner branding on tenant or listing links.
          </p>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-royal/10 text-royal">
          <Headset className="size-5" aria-hidden="true" />
        </span>
      </div>

      <div className="grid gap-sm p-lg sm:grid-cols-2">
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
          Chat on WhatsApp: {SUPPORT_PHONE_DISPLAY}
        </a>
      </div>
    </section>
  )
}
