import { useState } from 'react'
import { Check, Copy, ExternalLink, MessageCircle, Share2 } from 'lucide-react'
import { Button } from './Button'
import { ModalShell } from './ModalShell'
import { useKodi } from '../context/KodiContext'
import { formatKes } from '../lib/format'

interface VacantListingShareModalProps {
  onClose: () => void
}

export function VacantListingShareModal({ onClose }: VacantListingShareModalProps) {
  const { activeProperty, activeWorkspace, user } = useKodi()
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  const vacantUnits = activeProperty.units.filter((unit) => unit.status === 'vacant')
  const shareUrl = `${window.location.origin}/?listings=1${user?.id ? `&owner=${user.id}` : ''}`
  const shareMessage = [
    `Hello! ${vacantUnits.length > 0 ? `We have ${vacantUnits.length} vacant ${vacantUnits.length === 1 ? 'unit' : 'units'} at ${activeWorkspace.name || activeProperty.name}.` : `Check our vacant units at ${activeWorkspace.name || activeProperty.name}.`}`,
    'View our available houses, room photos, rent details, and apply online:',
    shareUrl,
  ].join('\n')
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`

  function handleCopy() {
    setCopyError('')

    if (!navigator.clipboard) {
      setCopyError('Clipboard is unavailable in this browser. Select the link and copy it.')
      return
    }

    navigator.clipboard
      .writeText(shareUrl)
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => setCopyError('Could not copy the link. Select it and copy manually.'))
  }

  return (
    <ModalShell
      titleId="vacant-share-title"
      kicker="Vacant listings"
      title="Share vacant units"
      icon={Share2}
      onClose={onClose}
      maxWidth="max-w-[34rem]"
    >
      <div className="mt-md space-y-md">
        <div className="rounded-md border border-border bg-background p-md">
          <p className="text-label text-text">
            {vacantUnits.length > 0
              ? `${vacantUnits.length} vacant ${vacantUnits.length === 1 ? 'unit' : 'units'} at ${activeProperty.name}`
              : `No vacant units at ${activeProperty.name} right now`}
          </p>
          <p className="mt-xs text-caption font-normal text-text-muted">
            The public page lists property, unit, rent, deposit and utility rates only.
            Tenant names, phones and balances are never exposed.
          </p>
          {vacantUnits.length > 0 ? (
            <p className="mt-sm text-caption font-normal text-text-muted">
              {vacantUnits
                .slice(0, 8)
                .map((unit) => `${unit.unitNumber} · ${formatKes(unit.rentAmount)}`)
                .join('  |  ')}
              {vacantUnits.length > 8 ? `  |  +${vacantUnits.length - 8} more` : ''}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="vacant-share-link" className="text-caption text-text-muted">
            Listing link
          </label>
          <div className="mt-xs flex flex-col gap-sm sm:flex-row">
            <input
              id="vacant-share-link"
              readOnly
              value={shareUrl}
              onFocus={(event) => event.target.select()}
              className="w-full rounded-sm border border-border bg-surface px-sm py-sm font-mono text-caption text-text focus-ring hover:border-royal/40"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="focus-ring inline-flex min-h-11 shrink-0 items-center justify-center gap-xs rounded-md border border-royal/40 bg-royal/5 px-sm py-sm text-caption text-royal hover:border-royal hover:bg-royal/10"
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          {copyError ? (
            <p className="mt-xs text-caption text-danger">{copyError}</p>
          ) : null}
        </div>

        <div className="flex flex-col gap-sm sm:flex-row">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring inline-flex min-h-11 flex-1 items-center justify-center gap-sm rounded-md bg-success px-md py-sm text-label font-semibold text-white shadow-card hover:bg-success/90"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Share on WhatsApp
          </a>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring inline-flex min-h-11 flex-1 items-center justify-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-label text-text hover:border-royal/50 hover:bg-surface-subtle"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Preview page
          </a>
        </div>

        <p className="text-caption font-normal text-text-muted">
          Tip: the link works without a sign-in. Applications land in the Applications
          inbox inside your Units view.
        </p>

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </ModalShell>
  )
}
