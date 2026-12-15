import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { X, type LucideIcon } from 'lucide-react'

export interface ModalShellProps {
  titleId: string
  kicker: string
  title: string
  icon: LucideIcon
  onClose: () => void
  children: ReactNode
  maxWidth?: string
}

export function ModalShell({
  titleId,
  kicker,
  title,
  icon: Icon,
  onClose,
  children,
  maxWidth = 'max-w-copy',
}: ModalShellProps) {
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label={`Close ${title.toLowerCase()} dialog`}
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
        aria-labelledby={titleId}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className={`pulse-box relative max-h-screen w-full ${maxWidth} overscroll-contain overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated`}
      >
        <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div className="flex items-center gap-sm">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-caption uppercase tracking-wide text-primary">{kicker}</p>
              <h2 id={titleId} className="mt-xs text-section text-primary">
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title.toLowerCase()} dialog`}
            className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text sm:size-9"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  )
}
