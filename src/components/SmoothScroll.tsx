import { useEffect, type ReactNode } from 'react'
import Lenis from 'lenis'

interface SmoothScrollProps {
  children: ReactNode
}

export function SmoothScroll({ children }: SmoothScrollProps) {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    if (prefersReducedMotion) {
      return
    }

    const lenis = new Lenis({
      autoRaf: false,
      smoothWheel: true,
      // On desktop the landlord workspace locks the document height and the
      // sidebar / main column own their scrolling, so let the browser handle
      // the wheel there. Mobile keeps the document-driven smooth scroll.
      prevent: (node) =>
        window.matchMedia('(min-width: 1024px)').matches &&
        node instanceof HTMLElement &&
        node.hasAttribute('data-workspace-scroll'),
    })

    let frame = 0
    const raf = (time: number) => {
      lenis.raf(time)
      frame = requestAnimationFrame(raf)
    }

    frame = requestAnimationFrame(raf)

    return () => {
      cancelAnimationFrame(frame)
      lenis.destroy()
    }
  }, [])

  return <>{children}</>
}
