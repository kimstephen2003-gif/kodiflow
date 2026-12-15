import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { MoreHorizontal, type LucideIcon } from 'lucide-react'

interface ActionMenuProps {
  label?: string
  ariaLabel: string
  children: ReactNode
  align?: 'left' | 'right'
  side?: 'bottom' | 'top'
  iconOnly?: boolean
  className?: string
}

export function ActionMenu({
  label = 'Actions',
  ariaLabel,
  children,
  align = 'right',
  side = 'bottom',
  iconOnly = false,
  className = '',
}: ActionMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="focus-ring inline-flex min-h-11 items-center gap-xs rounded-md border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-accent/60 hover:bg-surface-subtle hover:text-text"
      >
        {iconOnly ? (
          <MoreHorizontal className="size-4" aria-hidden="true" />
        ) : (
          <>
            {label}
            <motion.span
              animate={{ rotate: open ? 180 : 0 }}
              transition={{ duration: 0.15 }}
              className="inline-flex"
              aria-hidden="true"
            >
              <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M3 4.5 6 7.5 9 4.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </motion.span>
          </>
        )}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="menu"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className={`absolute z-50 w-60 origin-top overflow-hidden rounded-md border border-border bg-surface p-xs text-text shadow-elevated ${
              side === 'top' ? 'bottom-full mb-xs' : 'top-full mt-xs'
            } ${align === 'right' ? 'right-0' : 'left-0'}`}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest('button')) {
                setOpen(false)
              }
            }}
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

export function ActionMenuItem({
  icon: Icon,
  label,
  hint,
  onSelect,
  tone = 'default',
}: {
  icon?: LucideIcon
  label: string
  hint?: string
  onSelect: () => void
  tone?: 'default' | 'danger'
}) {
  const isDanger = tone === 'danger'

  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={`focus-ring flex w-full items-start gap-sm rounded-sm px-sm py-sm text-left ${
        isDanger ? 'text-danger hover:bg-danger/10' : 'text-text hover:bg-surface-subtle'
      }`}
    >
      {Icon ? (
        <Icon
          className={`mt-xs size-4 shrink-0 ${isDanger ? 'text-danger' : 'text-text-muted'}`}
          aria-hidden="true"
        />
      ) : null}
      <span className="min-w-0">
        <span className="block text-label">{label}</span>
        {hint ? (
          <span className="block text-caption font-normal text-text-muted">{hint}</span>
        ) : null}
      </span>
    </button>
  )
}
