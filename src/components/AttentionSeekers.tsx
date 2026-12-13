import { motion, type Variants } from 'motion/react'
import type { ReactNode } from 'react'

const pulseTransition = {
  duration: 2.4,
  repeat: Infinity,
  ease: 'easeInOut',
} as const

const bounceTransition = {
  duration: 1.4,
  repeat: Infinity,
  ease: 'easeInOut',
} as const

const swingTransition = {
  duration: 1.1,
  repeat: Infinity,
  repeatDelay: 2.4,
  ease: 'easeInOut',
} as const

const breatheTransition = {
  duration: 3.2,
  repeat: Infinity,
  ease: 'easeInOut',
} as const

export const fading: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: 'easeOut' } },
}

export const fadingStagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
}

interface AttentionProps {
  children: ReactNode
  className?: string
}

export function Pulse({ children, className = '' }: AttentionProps) {
  return (
    <motion.span
      className={`inline-flex ${className}`}
      animate={{ scale: [1, 1.04, 1] }}
      transition={pulseTransition}
    >
      {children}
    </motion.span>
  )
}

export function PulseDot({ className = '' }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex size-2 items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <motion.span
        className="absolute inline-flex size-full rounded-full bg-current"
        animate={{ scale: [1, 2.6], opacity: [0.6, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
      />
      <span className="relative inline-flex size-2 rounded-full bg-current" />
    </span>
  )
}

export function Bounce({
  children,
  className = '',
  axis = 'y',
}: AttentionProps & { axis?: 'x' | 'y' }) {
  const keyframes = axis === 'x' ? { x: [0, 3, 0] } : { y: [0, -4, 0] }

  return (
    <motion.span
      className={`inline-flex ${className}`}
      animate={keyframes}
      transition={bounceTransition}
    >
      {children}
    </motion.span>
  )
}

export function Swing({ children, className = '' }: AttentionProps) {
  return (
    <motion.span
      className={`inline-flex ${className}`}
      style={{ transformOrigin: 'top center' }}
      animate={{ rotate: [0, 14, -12, 8, -5, 0] }}
      transition={swingTransition}
    >
      {children}
    </motion.span>
  )
}

export function SwingHover({ children, className = '' }: AttentionProps) {
  return (
    <motion.span
      className={`inline-flex ${className}`}
      style={{ transformOrigin: 'top center' }}
      whileHover={{ rotate: [0, 14, -12, 8, -5, 0] }}
      transition={{ duration: 0.9, ease: 'easeInOut' }}
    >
      {children}
    </motion.span>
  )
}

export function PopIn({ children, className = '' }: AttentionProps) {
  return (
    <motion.span
      className={`inline-flex ${className}`}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: [0.85, 1.08, 1] }}
      transition={{ duration: 0.42, ease: 'easeOut' }}
    >
      {children}
    </motion.span>
  )
}

export function Breathing({ children, className = '' }: AttentionProps) {
  return (
    <motion.span
      className={`inline-flex ${className}`}
      animate={{ opacity: [0.55, 1, 0.55] }}
      transition={breatheTransition}
    >
      {children}
    </motion.span>
  )
}
