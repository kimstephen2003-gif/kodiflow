import { motion, type HTMLMotionProps } from 'motion/react'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent'

const baseClasses =
  'focus-ring inline-flex items-center justify-center gap-sm px-md py-sm text-label disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]'

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'rounded-md bg-primary font-semibold text-primary-contrast shadow-card hover:bg-primary-hover',
  secondary:
    'rounded-md border border-secondary/40 bg-surface text-text shadow-card hover:border-secondary hover:bg-surface-subtle',
  ghost: 'rounded-md text-text-muted hover:bg-surface-subtle hover:text-text',
  accent:
    'rounded-full bg-primary font-semibold text-primary-contrast shadow-card hover:bg-primary-hover',
}

interface ButtonProps extends HTMLMotionProps<'button'> {
  variant?: ButtonVariant
  pressable?: boolean
}

export function Button({
  variant = 'primary',
  pressable = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <motion.button
      type={type}
      whileTap={pressable && !props.disabled ? { scale: 0.985 } : undefined}
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      {...props}
    />
  )
}
