import {
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react'
import { ArrowUp } from 'lucide-react'

const MAGNETIC_MAX = 8
const MAGNETIC_RADIUS = 140
const TILT_MAX = 4
const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [role="button"], [role="tab"], [role="menuitemradio"], [role="switch"]'

function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse)')
    const update = () => setCoarse(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return coarse
}

function usePointerEffectsDisabled(): boolean {
  const reduceMotion = useReducedMotion()
  const coarsePointer = useCoarsePointer()
  return reduceMotion === true || coarsePointer
}

interface MotionPrimitiveProps {
  children: ReactNode
  className?: string
}

function clampMagnetic(value: number): number {
  return Math.max(-MAGNETIC_MAX, Math.min(MAGNETIC_MAX, value))
}

export function MagneticButton({ children, className = '' }: MotionPrimitiveProps) {
  const disabled = usePointerEffectsDisabled()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const springX = useSpring(x, { stiffness: 280, damping: 20 })
  const springY = useSpring(y, { stiffness: 280, damping: 20 })

  function handleMouseMove(event: ReactMouseEvent<HTMLSpanElement>) {
    if (disabled) {
      return
    }

    const rect = event.currentTarget.getBoundingClientRect()
    const offsetX = event.clientX - (rect.left + rect.width / 2)
    const offsetY = event.clientY - (rect.top + rect.height / 2)
    const distance = Math.hypot(offsetX, offsetY)
    const strength = Math.max(0, 1 - distance / MAGNETIC_RADIUS)

    x.set(clampMagnetic(offsetX * strength))
    y.set(clampMagnetic(offsetY * strength))
  }

  function handleMouseLeave() {
    x.set(0)
    y.set(0)
  }

  return (
    <motion.span
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={disabled ? undefined : { x: springX, y: springY }}
      className={`inline-flex ${className}`}
    >
      {children}
    </motion.span>
  )
}

export function TiltSpotlightCard({ children, className = '' }: MotionPrimitiveProps) {
  const reduceMotion = useReducedMotion()
  const coarsePointer = useCoarsePointer()
  const tiltDisabled = reduceMotion === true || coarsePointer
  const rawRotateX = useMotionValue(0)
  const rawRotateY = useMotionValue(0)
  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 22 })
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 22 })

  function handleMouseMove(event: ReactMouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const relativeX = (event.clientX - rect.left) / rect.width - 0.5
    const relativeY = (event.clientY - rect.top) / rect.height - 0.5

    event.currentTarget.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`)
    event.currentTarget.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`)

    if (!tiltDisabled) {
      rawRotateY.set(relativeX * 2 * TILT_MAX)
      rawRotateX.set(-relativeY * 2 * TILT_MAX)
    }
  }

  function handleMouseLeave() {
    rawRotateX.set(0)
    rawRotateY.set(0)
  }

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={tiltDisabled ? undefined : { rotateX, rotateY, transformPerspective: 900 }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

interface ScrollRevealProps extends MotionPrimitiveProps {
  delay?: number
}

export function ScrollReveal({ children, className = '', delay = 0 }: ScrollRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.35, ease: 'easeOut', delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function CustomCursor() {
  const disabled = usePointerEffectsDisabled()
  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const springX = useSpring(x, { stiffness: 420, damping: 34, mass: 0.4 })
  const springY = useSpring(y, { stiffness: 420, damping: 34, mass: 0.4 })
  const [hoveringInteractive, setHoveringInteractive] = useState(false)

  useEffect(() => {
    if (disabled) {
      return
    }

    function handlePointerMove(event: PointerEvent) {
      x.set(event.clientX)
      y.set(event.clientY)

      const target = event.target
      setHoveringInteractive(
        target instanceof Element && Boolean(target.closest(INTERACTIVE_SELECTOR)),
      )
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    return () => window.removeEventListener('pointermove', handlePointerMove)
  }, [disabled, x, y])

  if (disabled) {
    return null
  }

  return (
    <motion.div
      aria-hidden="true"
      className="custom-cursor"
      style={{ x: springX, y: springY }}
      animate={{ scale: hoveringInteractive ? 1.5 : 1 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    />
  )
}

export function BackToTopButton() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    function handleScroll() {
      setVisible(window.scrollY > 320)
    }

    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <AnimatePresence>
      {visible ? (
        <motion.button
          key="back-to-top"
          type="button"
          aria-label="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          initial={{ opacity: 0, scale: 0.9, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 8 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="focus-ring fixed bottom-24 right-4 z-40 inline-flex size-11 items-center justify-center rounded-full border border-primary-contrast/20 bg-primary text-primary-contrast shadow-elevated hover:border-accent lg:bottom-6 lg:right-6"
        >
          <ArrowUp className="size-4" aria-hidden="true" />
        </motion.button>
      ) : null}
    </AnimatePresence>
  )
}
