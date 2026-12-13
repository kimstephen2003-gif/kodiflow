import { useEffect } from 'react'
import { motion } from 'motion/react'
import { X, ZoomIn } from 'lucide-react'
import { formatCaptureTimestamp, photoSourceLabel } from '../lib/meterPhoto'
import type { MeterPhotoProof } from '../types/kodi'

interface MeterPhotoLightboxProps {
  photo: MeterPhotoProof
  title: string
  onClose: () => void
}

export function MeterPhotoLightbox({ photo, title, onClose }: MeterPhotoLightboxProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close meter photo preview"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-background/80"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="meter-photo-lightbox-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative flex max-h-[90vh] w-full max-w-copy flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevated"
      >
        <header className="flex items-start justify-between gap-sm border-b border-border p-md">
          <div className="min-w-0">
            <p className="flex items-center gap-xs text-caption uppercase tracking-wide text-primary">
              <ZoomIn className="size-3" aria-hidden="true" />
              Meter photo proof
            </p>
            <h2
              id="meter-photo-lightbox-title"
              className="mt-xs truncate text-section text-primary"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close meter photo preview"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-auto bg-background p-sm">
          <img
            src={photo.dataUrl}
            alt={`Meter reading proof for ${title}`}
            className="mx-auto max-h-[65vh] w-auto max-w-full rounded-sm border border-border bg-surface object-contain"
          />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-xs border-t border-border bg-surface p-md font-mono text-caption text-text-muted">
          <span>{formatCaptureTimestamp(photo.capturedAt)}</span>
          <span className="rounded-full border border-accent/30 bg-accent-soft px-sm py-xs text-accent-text">
            {photoSourceLabel(photo)}
          </span>
        </footer>
      </motion.div>
    </div>
  )
}
