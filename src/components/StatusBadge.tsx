import type { ReactNode } from 'react'

export type BadgeTone = 'success' | 'warning' | 'danger' | 'accent' | 'neutral'

const toneClasses: Record<BadgeTone, string> = {
  success: 'border-success/30 bg-success-soft text-success',
  warning: 'border-warning/30 bg-warning-soft text-warning',
  danger: 'border-danger/30 bg-danger-soft text-danger',
  accent: 'border-accent/30 bg-accent-soft text-accent-text',
  neutral: 'border-border bg-surface-subtle text-text-muted',
}

interface StatusBadgeProps {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}

export function StatusBadge({
  tone = 'neutral',
  children,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-xs whitespace-nowrap rounded-full border px-sm py-xs text-caption ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
