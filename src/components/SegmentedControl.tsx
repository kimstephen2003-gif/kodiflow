import type { LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { PulseDot } from './AttentionSeekers'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
  statusDot?: boolean
}

type LabelVisibility = 'always' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'

const labelVisibilityClasses: Record<LabelVisibility, string> = {
  always: '',
  sm: 'hidden sm:inline',
  md: 'hidden md:inline',
  lg: 'hidden lg:inline',
  xl: 'hidden xl:inline',
  '2xl': 'hidden 2xl:inline',
}

const pillTransition = { type: 'spring', stiffness: 420, damping: 34 } as const

interface SegmentedControlProps<T extends string> {
  ariaLabel: string
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  tone?: 'default' | 'header'
  labelVisibility?: LabelVisibility
  disabled?: boolean
  className?: string
  layoutId?: string
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  tone = 'default',
  labelVisibility = 'always',
  disabled = false,
  className = '',
  layoutId,
}: SegmentedControlProps<T>) {
  const activeText = 'text-primary-contrast'
  const activeBackground = 'bg-primary'
  const labelClass = labelVisibilityClasses[labelVisibility]
  const isHeader = tone === 'header'
  const containerTone = isHeader
    ? 'border-primary-contrast/25 bg-primary-contrast/10'
    : 'border-border bg-background'
  const inactiveTone = isHeader
    ? 'text-primary-contrast/80 hover:bg-primary-contrast/10 hover:text-primary-contrast'
    : 'text-text-muted hover:bg-surface hover:text-text'

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-xs rounded-full border p-xs ${containerTone} ${
        disabled ? 'is-disabled' : ''
      } ${className}`}
    >
      {options.map((option) => {
        const Icon = option.icon
        const isActive = option.value === value

        return (
          <button
            key={option.value}
            type="button"
            aria-label={option.label}
            aria-pressed={isActive}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`focus-ring relative inline-flex min-h-11 items-center justify-center gap-xs whitespace-nowrap rounded-full px-sm py-xs text-label sm:min-h-0 ${
              isActive ? activeText : inactiveTone
            } ${disabled ? 'disabled:cursor-not-allowed' : ''}`}
          >
            {isActive ? (
              <motion.span
                layoutId={layoutId}
                transition={pillTransition}
                aria-hidden="true"
                className={`absolute inset-0 rounded-full shadow-card ${activeBackground}`}
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center justify-center gap-xs">
              {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
              {option.statusDot ? <PulseDot /> : null}
              <span className={labelClass}>{option.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
