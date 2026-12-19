import { Clock, Phone } from 'lucide-react'
import { WhatsAppIcon } from './WhatsAppIcon'
import { useKodi } from '../context/KodiContext'
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_HREF,
  SUPPORT_PROVIDER,
  SUPPORT_WHATSAPP_URL,
} from '../lib/support'

/**
 * Calm cream-white notice for a suspended landlord account. It only informs:
 * nothing is deleted, hidden or wiped locally or in Supabase.
 */
export function AccountStatusBanner() {
  const { accountStatus, user } = useKodi()

  if (!user || accountStatus?.status !== 'suspended') {
    return null
  }

  return (
    <div role="status" className="border-b border-border bg-surface">
      <div className="mx-auto flex w-full max-w-page flex-col gap-sm px-md py-sm text-caption sm:flex-row sm:items-center sm:justify-between lg:px-lg">
        <p className="flex min-w-0 items-start gap-xs text-text">
          <Clock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span className="min-w-0">
            This landlord account is paused. Your data is safe and has not been deleted.
            Contact {SUPPORT_PROVIDER} to reactivate it.
          </span>
        </p>
        <span className="flex shrink-0 flex-wrap items-center gap-sm">
          <a
            href={SUPPORT_PHONE_HREF}
            className="focus-ring inline-flex items-center gap-xs whitespace-nowrap rounded-full border border-border bg-background px-sm py-xs font-semibold text-text hover:border-royal/50"
          >
            <Phone className="size-3.5 text-royal" aria-hidden="true" />
            {SUPPORT_PHONE_DISPLAY}
          </a>
          <a
            href={SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with Keymoney IT Solutions on WhatsApp"
            className="focus-ring inline-flex items-center gap-xs whitespace-nowrap rounded-full border border-success/30 bg-success-soft px-sm py-xs font-semibold text-success hover:border-success/60"
          >
            <WhatsAppIcon className="size-3.5" />
            WhatsApp
          </a>
        </span>
      </div>
    </div>
  )
}
