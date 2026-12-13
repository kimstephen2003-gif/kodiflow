import { useEffect } from 'react'
import { motion, useSpring, useTransform } from 'motion/react'

const numberFormatter = new Intl.NumberFormat('en-KE', {
  maximumFractionDigits: 0,
})

interface AnimatedNumberProps {
  value: number
  prefix?: string
  className?: string
}

export function AnimatedNumber({
  value,
  prefix = '',
  className = '',
}: AnimatedNumberProps) {
  const spring = useSpring(value, { stiffness: 260, damping: 30 })
  const display = useTransform(
    spring,
    (latest) => `${prefix}${numberFormatter.format(Math.round(latest))}`,
  )

  useEffect(() => {
    spring.set(value)
  }, [spring, value])

  return <motion.span className={`font-mono tabular-nums ${className}`}>{display}</motion.span>
}
