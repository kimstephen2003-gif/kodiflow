import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'

const ISO = Math.cos(Math.PI / 6)
const WIDTH = 210
const DEPTH = 130
const FLOOR_HEIGHT = 38
const FLOORS = 3

interface Point {
  x: number
  y: number
}

function project(x: number, y: number, z: number): Point {
  return {
    x: (x - y) * ISO,
    y: (x + y) * 0.5 - z,
  }
}

function polyline(points: Point[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ')
}

function quad(a: Point, b: Point, c: Point, d: Point): string {
  return `${polyline([a, b, c, d])} Z`
}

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

interface WindowCell {
  floor: number
  facade: 'front' | 'side'
  path: string
  center: Point
}

function buildGeometry() {
  const floorLines: string[] = []
  const slabs: string[] = []
  const windows: WindowCell[] = []
  const columns: string[] = []

  for (let floor = 0; floor <= FLOORS; floor += 1) {
    const z = floor * FLOOR_HEIGHT
    const a = project(0, 0, z)
    const b = project(WIDTH, 0, z)
    const c = project(WIDTH, DEPTH, z)
    const d = project(0, DEPTH, z)
    floorLines.push(polyline([a, b, c, d, a]))

    if (floor < FLOORS) {
      const top = project(0, 0, z + FLOOR_HEIGHT)
      const topB = project(WIDTH, 0, z + FLOOR_HEIGHT)
      const topC = project(WIDTH, DEPTH, z + FLOOR_HEIGHT)
      const topD = project(0, DEPTH, z + FLOOR_HEIGHT)
      slabs.push(quad(a, b, topB, top), quad(b, c, topC, topB), quad(c, d, topD, topC))
    }
  }

  for (const x of [0, WIDTH / 2, WIDTH]) {
    for (const y of [0, DEPTH]) {
      columns.push(
        polyline([project(x, y, 0), project(x, y, FLOORS * FLOOR_HEIGHT)]),
      )
    }
  }

  for (const y of [0, DEPTH / 2, DEPTH]) {
    for (const x of [0, WIDTH]) {
      columns.push(
        polyline([project(x, y, 0), project(x, y, FLOORS * FLOOR_HEIGHT)]),
      )
    }
  }

  const frontColumns = 6
  const sideColumns = 4
  const margin = 14

  for (let floor = 0; floor < FLOORS; floor += 1) {
    const z0 = floor * FLOOR_HEIGHT + 9
    const z1 = z0 + 18

    for (let index = 0; index < frontColumns; index += 1) {
      const span = (WIDTH - margin * 2) / frontColumns
      const x0 = margin + index * span + 5
      const x1 = x0 + span - 12
      const a = project(x0, DEPTH, z0)
      const b = project(x1, DEPTH, z0)
      const c = project(x1, DEPTH, z1)
      const d = project(x0, DEPTH, z1)
      windows.push({
        floor,
        facade: 'front',
        path: quad(a, b, c, d),
        center: { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 },
      })
    }

    for (let index = 0; index < sideColumns; index += 1) {
      const span = (DEPTH - margin * 2) / sideColumns
      const y0 = margin + index * span + 5
      const y1 = y0 + span - 12
      const a = project(WIDTH, y0, z0)
      const b = project(WIDTH, y1, z0)
      const c = project(WIDTH, y1, z1)
      const d = project(WIDTH, y0, z1)
      windows.push({
        floor,
        facade: 'side',
        path: quad(a, b, c, d),
        center: { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 },
      })
    }
  }

  return { floorLines, slabs, windows, columns }
}

const geometry = buildGeometry()

const tank = (() => {
  const anchor = project(WIDTH * 0.72, DEPTH * 0.34, FLOORS * FLOOR_HEIGHT)
  return { cx: anchor.x, cy: anchor.y }
})()

const solar = (() => {
  const a = project(WIDTH * 0.18, DEPTH * 0.3, FLOORS * FLOOR_HEIGHT + 4)
  const b = project(WIDTH * 0.42, DEPTH * 0.3, FLOORS * FLOOR_HEIGHT + 4)
  const c = project(WIDTH * 0.42, DEPTH * 0.52, FLOORS * FLOOR_HEIGHT + 4)
  const d = project(WIDTH * 0.18, DEPTH * 0.52, FLOORS * FLOOR_HEIGHT + 4)
  return quad(a, b, c, d)
})()

const tree = (() => {
  const base = project(-34, DEPTH + 26, 0)
  return { x: base.x, y: base.y }
})()

const FLOOR_LABELS = ['Ground floor', 'First floor', 'Second floor']

export function HairlineBuilding({ className = '' }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  const coarse = useCoarsePointer()
  const interactive = reduceMotion !== true && !coarse
  const [hoveredFloor, setHoveredFloor] = useState<number | null>(null)

  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const x = useSpring(rawX, { stiffness: 140, damping: 22, mass: 0.6 })
  const y = useSpring(rawY, { stiffness: 140, damping: 22, mass: 0.6 })
  const depthX = useTransform(x, (value) => value * 0.4)
  const depthY = useTransform(y, (value) => value * 0.4)
  const facadeX = useTransform(x, (value) => value * -0.35)
  const facadeY = useTransform(y, (value) => value * -0.35)

  const bounds = useMemo(() => {
    const points = [
      project(0, 0, 0),
      project(WIDTH, 0, 0),
      project(WIDTH, DEPTH, 0),
      project(0, DEPTH, 0),
      project(WIDTH, DEPTH, FLOORS * FLOOR_HEIGHT),
      project(0, 0, FLOORS * FLOOR_HEIGHT),
    ]
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const pad = 70
    return {
      minX: Math.min(...xs) - pad,
      maxX: Math.max(...xs) + pad,
      minY: Math.min(...ys) - pad,
      maxY: Math.max(...ys) + pad,
    }
  }, [])

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!interactive) {
      return
    }

    const rect = event.currentTarget.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5
    rawX.set(nx * 12)
    rawY.set(ny * 12)
    setHoveredFloor(Math.min(FLOORS - 1, Math.max(0, Math.floor((ny + 0.5) * FLOORS))))
  }

  function handlePointerLeave() {
    rawX.set(0)
    rawY.set(0)
    setHoveredFloor(null)
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative ${className}`}
    >
      <svg
        viewBox={`${bounds.minX} ${bounds.minY} ${bounds.maxX - bounds.minX} ${bounds.maxY - bounds.minY}`}
        role="img"
        aria-label="Isometric line drawing of an apartment block with a rooftop water tank and solar panels"
        className="h-auto w-full overflow-visible"
      >
        <g
          fill="none"
          stroke="var(--color-text)"
          strokeWidth={1}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        >
          <motion.g style={{ x: depthX, y: depthY }} opacity={0.32}>
            <ellipse
              cx={project(WIDTH / 2, DEPTH / 2, 0).x}
              cy={project(WIDTH / 2, DEPTH / 2, 0).y + 2}
              rx={150}
              ry={44}
            />
            <ellipse
              cx={project(WIDTH / 2, DEPTH / 2, 0).x}
              cy={project(WIDTH / 2, DEPTH / 2, 0).y + 2}
              rx={112}
              ry={32}
            />
          </motion.g>

          <motion.g style={{ x: depthX, y: depthY }} opacity={0.45}>
            <path d={polyline([{ x: tree.x, y: tree.y }, { x: tree.x, y: tree.y - 26 }])} />
            <path
              d={polyline([
                { x: tree.x, y: tree.y - 26 },
                { x: tree.x - 14, y: tree.y - 38 },
              ])}
            />
            <path
              d={polyline([
                { x: tree.x, y: tree.y - 26 },
                { x: tree.x + 12, y: tree.y - 42 },
              ])}
            />
            <circle cx={tree.x} cy={tree.y - 46} r={15} />
          </motion.g>

          <motion.g style={{ x, y }}>
            <g opacity={0.85}>
              {geometry.floorLines.map((path, index) => (
                <path key={`floor-${index}`} d={path} vectorEffect="non-scaling-stroke" />
              ))}
              {geometry.columns.map((path, index) => (
                <path
                  key={`column-${index}`}
                  d={path}
                  opacity={0.5}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>

            <g stroke="var(--color-accent)" opacity={0.35}>
              {geometry.slabs.map((path, index) => (
                <path key={`slab-${index}`} d={path} vectorEffect="non-scaling-stroke" />
              ))}
            </g>

            {geometry.windows.map((cell, index) => {
              const isHovered = hoveredFloor === cell.floor
              return (
                <path
                  key={`window-${index}`}
                  d={cell.path}
                  fill={isHovered ? 'var(--color-accent)' : 'var(--color-text)'}
                  fillOpacity={isHovered ? 0.55 : 0.08}
                  stroke={isHovered ? 'var(--color-accent)' : 'var(--color-text)'}
                  strokeOpacity={isHovered ? 1 : 0.35}
                  vectorEffect="non-scaling-stroke"
                  style={{ transition: 'fill-opacity 0.2s ease, stroke-opacity 0.2s ease' }}
                />
              )
            })}

            <motion.g style={{ x: facadeX, y: facadeY }}>
              <g stroke="var(--color-accent)" opacity={0.8}>
                <ellipse cx={tank.cx} cy={tank.cy - 26} rx={17} ry={7} />
                <ellipse cx={tank.cx} cy={tank.cy - 8} rx={17} ry={7} />
                <path
                  d={polyline([
                    { x: tank.cx - 17, y: tank.cy - 26 },
                    { x: tank.cx - 17, y: tank.cy - 8 },
                  ])}
                />
                <path
                  d={polyline([
                    { x: tank.cx + 17, y: tank.cy - 26 },
                    { x: tank.cx + 17, y: tank.cy - 8 },
                  ])}
                />
              </g>
              <path
                d={solar}
                stroke="var(--color-accent)"
                opacity={0.7}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={polyline([
                  project(WIDTH * 0.3, DEPTH * 0.3, FLOORS * FLOOR_HEIGHT + 4),
                  project(WIDTH * 0.3, DEPTH * 0.52, FLOORS * FLOOR_HEIGHT + 4),
                ])}
                stroke="var(--color-accent)"
                opacity={0.7}
                vectorEffect="non-scaling-stroke"
              />
            </motion.g>
          </motion.g>
        </g>
      </svg>

      <div className="pointer-events-none absolute inset-x-md bottom-md flex items-end justify-between gap-sm font-mono text-caption tabular-nums text-text-muted">
        <span className="inline-flex items-center gap-xs">
          <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
          Block B · {FLOORS} floors · 12 units
        </span>
        <span className="hidden sm:inline">
          {hoveredFloor !== null ? FLOOR_LABELS[hoveredFloor] : 'Water tank · solar · sub-meters'}
        </span>
      </div>
    </div>
  )
}
