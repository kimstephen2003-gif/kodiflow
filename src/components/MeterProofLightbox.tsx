import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Minus, Plus, X, ZoomIn } from 'lucide-react'

interface MeterProofLightboxProps {
  url: string
  title: string
  subtitle?: string
  onClose: () => void
}

export function MeterProofLightbox({
  url,
  title,
  subtitle,
  onClose,
}: MeterProofLightboxProps) {
  const [zoom, setZoom] = useState(1)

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
        className="absolute inset-0 bg-background/85"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="meter-proof-lightbox-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevated"
      >
        <header className="flex items-start justify-between gap-sm border-b border-border p-md">
          <div className="min-w-0">
            <p className="flex items-center gap-xs text-caption uppercase tracking-wide text-royal">
              <ZoomIn className="size-3" aria-hidden="true" />
              Meter photo proof
            </p>
            <h2 id="meter-proof-lightbox-title" className="mt-xs truncate text-section text-primary">
              {title}
            </h2>
            {subtitle ? (
              <p className="text-caption font-normal text-text-muted">{subtitle}</p>
            ) : null}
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

        <div className="flex items-center justify-between gap-sm border-b border-border bg-background px-md py-xs">
          <span className="text-caption text-text-muted">
            Pinch or scroll to inspect the meter digits.
          </span>
          <div className="flex items-center gap-xs">
            <button
              type="button"
              onClick={() => setZoom((current) => Math.max(1, current - 0.25))}
              aria-label="Zoom out"
              className="focus-ring inline-flex size-9 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:text-text"
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <span className="w-12 text-center text-caption tabular-nums text-text-muted">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((current) => Math.min(3, current + 0.25))}
              aria-label="Zoom in"
              className="focus-ring inline-flex size-9 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:text-text"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-surface p-sm">
          <img
            src={url}
            alt={`Meter reading proof for ${title}`}
            style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
            className="mx-auto h-auto rounded-sm border border-border bg-surface object-contain"
          />
        </div>
      </motion.div>
    </div>
  )
}
