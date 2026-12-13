import { useState } from 'react'
import { Trash2 } from 'lucide-react'

interface ConfirmDeleteButtonProps {
  onConfirm: () => void
  label?: string
  confirmLabel?: string
  ariaLabel?: string
  className?: string
}

export function ConfirmDeleteButton({
  onConfirm,
  label = 'Void',
  confirmLabel = 'Confirm Void?',
  ariaLabel,
  className = '',
}: ConfirmDeleteButtonProps) {
  const [armed, setArmed] = useState(false)

  return (
    <button
      type="button"
      aria-label={ariaLabel ?? label}
      onClick={() => {
        if (!armed) {
          setArmed(true)
          return
        }

        setArmed(false)
        onConfirm()
      }}
      onBlur={() => setArmed(false)}
      className={`focus-ring inline-flex items-center gap-xs rounded-full border px-sm py-xs text-caption ${
        armed
          ? 'border-danger bg-danger/10 text-danger'
          : 'border-border bg-surface text-text-muted hover:border-danger/50 hover:text-danger'
      } ${className}`}
    >
      <Trash2 className="size-3.5" aria-hidden="true" />
      {armed ? confirmLabel : label}
    </button>
  )
}
