import { useMemo, useRef, useState, type ComponentRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Edges, Float, OrbitControls, RoundedBox, useCursor } from '@react-three/drei'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import * as THREE from 'three'
import { useKodi } from '../context/KodiContext'
import { formatKes, formatNumber } from '../lib/format'
import type { Unit } from '../types/kodi'
import { StatusBadge, type BadgeTone } from './StatusBadge'

const MAX_UNITS = 8
const UNITS_PER_FLOOR = 2
const FLOOR_COUNT = 4
const FLOOR_HEIGHT = 1.05
const PLINTH_HEIGHT = 0.35
const BAY_WIDTH = 1.5
const BAY_HEIGHT = 0.72
const BAY_DEPTH = 0.5
const BAY_Z = 1.12
const BAY_OFFSET_X = 1.05
const SLIDE_DISTANCE = 0.08
const BUILDING_Y_OFFSET = -1.85
const AZIMUTH_STEP = Math.PI / 8

interface ArchitecturalPalette {
  primary: string
  primaryContrast: string
  surface: string
  surfaceSubtle: string
  accent: string
  accentSoft: string
  border: string
  background: string
  stone: string
  pavement: string
  foliage: string
  trunk: string
  slab: string
  travertine: string
  charcoal: string
  tank: string
  solar: string
  metal: string
  glow: string
}

function readToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function useArchitecturalPalette(): ArchitecturalPalette {
  return useMemo(
    () => ({
      primary: readToken('--color-primary'),
      primaryContrast: readToken('--color-primary-contrast'),
      surface: readToken('--color-surface'),
      surfaceSubtle: readToken('--color-surface-subtle'),
      accent: readToken('--color-accent'),
      accentSoft: readToken('--color-accent-soft'),
      border: readToken('--color-border'),
      background: readToken('--color-background'),
      stone: readToken('--color-model-stone'),
      pavement: readToken('--color-model-pavement'),
      foliage: readToken('--color-model-foliage'),
      trunk: readToken('--color-model-trunk'),
      slab: readToken('--color-model-slab'),
      travertine: readToken('--color-model-travertine'),
      charcoal: readToken('--color-model-charcoal'),
      tank: readToken('--color-model-tank'),
      solar: readToken('--color-model-solar'),
      metal: readToken('--color-model-metal'),
      glow: readToken('--color-model-glow'),
    }),
    [],
  )
}

interface BaySlot {
  unit: Unit
  floorIndex: number
  position: [number, number, number]
}

function layoutBays(units: Unit[]): BaySlot[] {
  return units.slice(0, MAX_UNITS).map((unit, index) => {
    const floorIndex = Math.floor(index / UNITS_PER_FLOOR)
    const column = index % UNITS_PER_FLOOR

    return {
      unit,
      floorIndex,
      position: [
        column === 0 ? -BAY_OFFSET_X : BAY_OFFSET_X,
        PLINTH_HEIGHT + floorIndex * FLOOR_HEIGHT + 0.12 + BAY_HEIGHT / 2,
        BAY_Z,
      ],
    }
  })
}

function Balcony({
  palette,
  position,
  rotationY,
  width = 1.05,
}: {
  palette: ArchitecturalPalette
  position: [number, number, number]
  rotationY: number
  width?: number
}) {
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, 0, 0.2]}>
        <boxGeometry args={[width, 0.06, 0.42]} />
        <meshStandardMaterial color={palette.slab} roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.15, 0.39]}>
        <boxGeometry args={[width - 0.06, 0.24, 0.02]} />
        <meshStandardMaterial
          color={palette.primaryContrast}
          transparent
          opacity={0.35}
          roughness={0.15}
          metalness={0.05}
        />
      </mesh>
      <mesh position={[0, 0.29, 0.39]}>
        <boxGeometry args={[width, 0.03, 0.03]} />
        <meshStandardMaterial color={palette.primary} roughness={0.5} />
      </mesh>
      {[-width / 2 + 0.03, width / 2 - 0.03].map((x) => (
        <mesh key={x} position={[x, 0.15, 0.39]}>
          <boxGeometry args={[0.025, 0.26, 0.025]} />
          <meshStandardMaterial color={palette.primary} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function Tree({
  palette,
  position,
}: {
  palette: ArchitecturalPalette
  position: [number, number, number]
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.035, 0.05, 0.32, 8]} />
        <meshStandardMaterial color={palette.trunk} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <icosahedronGeometry args={[0.24, 0]} />
        <meshStandardMaterial color={palette.foliage} roughness={0.95} flatShading />
      </mesh>
      <mesh position={[0.12, 0.56, 0.05]}>
        <icosahedronGeometry args={[0.15, 0]} />
        <meshStandardMaterial color={palette.foliage} roughness={0.95} flatShading />
      </mesh>
    </group>
  )
}

function Courtyard({ palette }: { palette: ArchitecturalPalette }) {
  const wallY = PLINTH_HEIGHT + 0.08
  const treeSpots: [number, number, number][] = [
    [-2.55, PLINTH_HEIGHT, 1.95],
    [2.55, PLINTH_HEIGHT, 1.95],
    [-2.55, PLINTH_HEIGHT, -1.95],
    [2.55, PLINTH_HEIGHT, -1.95],
  ]

  return (
    <group>
      <RoundedBox
        args={[5.8, PLINTH_HEIGHT, 4.6]}
        radius={0.06}
        smoothness={4}
        position={[0, PLINTH_HEIGHT / 2, 0]}
      >
        <meshStandardMaterial color={palette.stone} roughness={0.85} metalness={0.02} />
      </RoundedBox>

      <mesh position={[-1.9, wallY, 2.24]}>
        <boxGeometry args={[1.8, 0.16, 0.06]} />
        <meshStandardMaterial color={palette.stone} roughness={0.9} />
      </mesh>
      <mesh position={[1.9, wallY, 2.24]}>
        <boxGeometry args={[1.8, 0.16, 0.06]} />
        <meshStandardMaterial color={palette.stone} roughness={0.9} />
      </mesh>
      <mesh position={[0, wallY, -2.24]}>
        <boxGeometry args={[5.6, 0.16, 0.06]} />
        <meshStandardMaterial color={palette.stone} roughness={0.9} />
      </mesh>
      <mesh position={[-2.87, wallY, 0]}>
        <boxGeometry args={[0.06, 0.16, 4.5]} />
        <meshStandardMaterial color={palette.stone} roughness={0.9} />
      </mesh>
      <mesh position={[2.87, wallY, 0]}>
        <boxGeometry args={[0.06, 0.16, 4.5]} />
        <meshStandardMaterial color={palette.stone} roughness={0.9} />
      </mesh>

      <mesh position={[1.45, PLINTH_HEIGHT + 0.011, 1.75]}>
        <boxGeometry args={[1.6, 0.02, 1.0]} />
        <meshStandardMaterial color={palette.pavement} roughness={1} />
      </mesh>

      {treeSpots.map((spot) => (
        <Tree key={`${spot[0]}-${spot[2]}`} palette={palette} position={spot} />
      ))}
    </group>
  )
}

function BuildingStructure({ palette }: { palette: ArchitecturalPalette }) {
  const roofY = PLINTH_HEIGHT + FLOOR_COUNT * FLOOR_HEIGHT + 0.09
  const bodyHeight = FLOOR_COUNT * FLOOR_HEIGHT

  return (
    <group>
      {Array.from({ length: FLOOR_COUNT + 1 }, (_, level) => (
        <mesh
          key={`slab-${level}`}
          position={[0, PLINTH_HEIGHT + level * FLOOR_HEIGHT + 0.045, 0]}
        >
          <boxGeometry args={[4.4, 0.09, 3.0]} />
          <meshStandardMaterial color={palette.slab} roughness={0.7} />
        </mesh>
      ))}

      {[-2.08, 0, 2.08].map((x) => (
        <mesh key={`pilaster-front-${x}`} position={[x, PLINTH_HEIGHT + bodyHeight / 2, 1.42]}>
          <boxGeometry args={[0.14, bodyHeight, 0.14]} />
          <meshStandardMaterial color={palette.travertine} roughness={0.8} />
        </mesh>
      ))}
      {[-2.08, 2.08].map((x) => (
        <mesh key={`pilaster-back-${x}`} position={[x, PLINTH_HEIGHT + bodyHeight / 2, -1.42]}>
          <boxGeometry args={[0.14, bodyHeight, 0.14]} />
          <meshStandardMaterial color={palette.travertine} roughness={0.8} />
        </mesh>
      ))}

      <mesh position={[0, PLINTH_HEIGHT + (bodyHeight + 0.6) / 2, -1.02]}>
        <boxGeometry args={[0.9, bodyHeight + 0.6, 0.85]} />
        <meshStandardMaterial color={palette.charcoal} roughness={0.75} />
      </mesh>
      {Array.from({ length: FLOOR_COUNT }, (_, level) => (
        <mesh
          key={`shaft-window-${level}`}
          position={[0, PLINTH_HEIGHT + level * FLOOR_HEIGHT + 0.62, -0.58]}
        >
          <boxGeometry args={[0.52, 0.06, 0.02]} />
          <meshStandardMaterial
            color={palette.accentSoft}
            emissive={palette.accentSoft}
            emissiveIntensity={0.25}
            roughness={0.3}
          />
        </mesh>
      ))}

      <group position={[0, PLINTH_HEIGHT, 1.5]}>
        <mesh position={[0, 0.32, 0.02]}>
          <boxGeometry args={[1.35, 0.64, 0.24]} />
          <meshStandardMaterial color={palette.charcoal} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.5, 0.16]}>
          <boxGeometry args={[0.46, 0.44, 0.03]} />
          <meshStandardMaterial color={palette.primary} roughness={0.5} metalness={0.2} />
        </mesh>
        <mesh position={[0.14, 0.44, 0.18]}>
          <boxGeometry args={[0.02, 0.12, 0.02]} />
          <meshStandardMaterial color={palette.accent} roughness={0.3} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.68, 0.18]}>
          <boxGeometry args={[1.7, 0.05, 0.5]} />
          <meshStandardMaterial color={palette.travertine} roughness={0.7} />
        </mesh>
        {[-0.7, 0.7].map((x) => (
          <mesh key={x} position={[x, 0.34, 0.34]}>
            <boxGeometry args={[0.04, 0.66, 0.04]} />
            <meshStandardMaterial color={palette.primary} roughness={0.4} metalness={0.3} />
          </mesh>
        ))}
      </group>

      {[1, 2, 3].map((floor) =>
        [-BAY_OFFSET_X, BAY_OFFSET_X].map((x) => (
          <Balcony
            key={`balcony-front-${floor}-${x}`}
            palette={palette}
            position={[x, PLINTH_HEIGHT + floor * FLOOR_HEIGHT + 0.1, 1.5]}
            rotationY={0}
          />
        )),
      )}
      {[1, 2, 3].map((floor) => (
        <Balcony
          key={`balcony-left-${floor}`}
          palette={palette}
          position={[-2.18, PLINTH_HEIGHT + floor * FLOOR_HEIGHT + 0.1, 0]}
          rotationY={-Math.PI / 2}
        />
      ))}

      <mesh position={[0, roofY + 0.3, -1.02]}>
        <boxGeometry args={[1.25, 0.55, 1.0]} />
        <meshStandardMaterial color={palette.slab} roughness={0.7} />
      </mesh>
      <mesh position={[0, roofY + 0.2, -0.5]}>
        <boxGeometry args={[0.4, 0.35, 0.03]} />
        <meshStandardMaterial color={palette.charcoal} roughness={0.5} />
      </mesh>

      <mesh position={[1.25, roofY + 0.06, -0.55]}>
        <boxGeometry args={[1.5, 0.1, 0.8]} />
        <meshStandardMaterial color={palette.slab} roughness={0.7} />
      </mesh>
      {[0.85, 1.55].map((x) => (
        <group key={`tank-${x}`} position={[x, roofY + 0.32, -0.55]}>
          <mesh>
            <cylinderGeometry args={[0.2, 0.2, 0.42, 20]} />
            <meshStandardMaterial color={palette.tank} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.23, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 0.05, 12]} />
            <meshStandardMaterial color={palette.metal} metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {[-0.55, 0.15].map((z) => (
        <mesh key={`solar-${z}`} position={[-1.25, roofY + 0.28, z]} rotation={[-0.5, 0, 0]}>
          <boxGeometry args={[1.0, 0.04, 0.55]} />
          <meshStandardMaterial color={palette.solar} roughness={0.35} metalness={0.25} />
          <Edges scale={1.002} threshold={15} color={palette.metal} />
        </mesh>
      ))}
    </group>
  )
}

interface ApartmentBayProps {
  unit: Unit
  position: [number, number, number]
  selected: boolean
  palette: ArchitecturalPalette
  onSelect: (unitId: string) => void
}

function ApartmentBay({ unit, position, selected, palette, onSelect }: ApartmentBayProps) {
  const [hovered, setHovered] = useState(false)
  const groupRef = useRef<THREE.Group>(null)
  const glowMaterialRef = useRef<THREE.MeshBasicMaterial>(null)
  const bodyMaterialRef = useRef<THREE.MeshStandardMaterial>(null)
  const active = selected || hovered

  useCursor(hovered)

  const bodyColor = useMemo(() => new THREE.Color(palette.travertine), [palette.travertine])
  const glowColor = useMemo(() => new THREE.Color(palette.glow), [palette.glow])

  useFrame((_, delta) => {
    const damping = 1 - Math.exp(-delta * 9)
    const group = groupRef.current

    if (group) {
      group.position.z = THREE.MathUtils.lerp(
        group.position.z,
        position[2] + (active ? SLIDE_DISTANCE : 0),
        damping,
      )
    }

    const glowMaterial = glowMaterialRef.current

    if (glowMaterial) {
      glowMaterial.opacity = THREE.MathUtils.lerp(
        glowMaterial.opacity,
        active ? 0.38 : 0,
        damping,
      )
    }

    const bodyMaterial = bodyMaterialRef.current

    if (bodyMaterial) {
      bodyMaterial.emissiveIntensity = THREE.MathUtils.lerp(
        bodyMaterial.emissiveIntensity,
        active ? 0.3 : 0,
        damping,
      )
    }
  })

  return (
    <group
      ref={groupRef}
      position={position}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(unit.id)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        setHovered(true)
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh>
        <boxGeometry args={[BAY_WIDTH, BAY_HEIGHT, BAY_DEPTH]} />
        <meshStandardMaterial
          ref={bodyMaterialRef}
          color={bodyColor}
          emissive={glowColor}
          emissiveIntensity={0}
          roughness={0.62}
          metalness={0.03}
        />
        <Edges scale={1.002} threshold={15} color={palette.charcoal} />
      </mesh>

      <mesh position={[0, 0, 0.01]}>
        <boxGeometry args={[BAY_WIDTH + 0.1, BAY_HEIGHT + 0.1, BAY_DEPTH + 0.1]} />
        <meshBasicMaterial
          ref={glowMaterialRef}
          color={glowColor}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      <mesh position={[0, 0.02, BAY_DEPTH / 2 + 0.02]}>
        <boxGeometry args={[1.05, 0.44, 0.05]} />
        <meshStandardMaterial color={palette.charcoal} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.02, BAY_DEPTH / 2 + 0.05]}>
        <boxGeometry args={[0.85, 0.3, 0.02]} />
        <meshStandardMaterial
          color={palette.accentSoft}
          emissive={palette.accentSoft}
          emissiveIntensity={0.3}
          roughness={0.25}
        />
      </mesh>
    </group>
  )
}

export function Building3DViewer() {
  const {
    activeProperty,
    activeUnitBillings,
    setActivePage,
    setActiveRole,
    inspectUnit,
  } = useKodi()
  const palette = useArchitecturalPalette()
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null)

  const units = useMemo(() => activeProperty.units.slice(0, MAX_UNITS), [activeProperty])
  const bays = useMemo(() => layoutBays(activeProperty.units), [activeProperty])
  const prefersReducedMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )

  const selectedIndex = units.findIndex((unit) => unit.id === selectedUnitId)
  const selectedUnit = selectedIndex >= 0 ? units[selectedIndex] : units[0] ?? null
  const resolvedIndex = selectedUnit ? units.findIndex((unit) => unit.id === selectedUnit.id) : -1
  const selectedFloor = resolvedIndex >= 0 ? Math.floor(resolvedIndex / UNITS_PER_FLOOR) + 1 : 1
  const selectedBilling = selectedUnit
    ? activeUnitBillings.find((billing) => billing.unit.id === selectedUnit.id)
    : undefined

  const waterUsage = selectedUnit
    ? Math.max(0, selectedUnit.waterMeterCurrent - selectedUnit.waterMeterPrevious)
    : 0
  const electricityUsage = selectedUnit
    ? Math.max(
        0,
        selectedUnit.electricityMeterCurrent - selectedUnit.electricityMeterPrevious,
      )
    : 0
  const status: 'Paid' | 'Arrears' | 'Vacant' =
    !selectedUnit || selectedUnit.status !== 'occupied'
      ? 'Vacant'
      : selectedBilling && selectedBilling.balanceDue > 0
        ? 'Arrears'
        : 'Paid'
  const statusTone: BadgeTone =
    status === 'Paid' ? 'success' : status === 'Arrears' ? 'danger' : 'neutral'

  function nudgeAzimuth(direction: -1 | 1) {
    const controls = controlsRef.current

    if (!controls) {
      return
    }

    controls.setAzimuthalAngle(
      controls.getAzimuthalAngle() + direction * AZIMUTH_STEP,
    )
  }

  return (
    <div className="relative h-[340px] w-full overflow-hidden rounded-md border border-border bg-surface">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [6.5, 5.2, 6.5], fov: 36 }}
        className="h-full w-full"
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[6, 9, 5]} intensity={1.15} />
        <directionalLight position={[-5, 6, -4]} intensity={0.35} />

        <Float speed={1.4} rotationIntensity={0.08} floatIntensity={0.25}>
          <group position={[0, BUILDING_Y_OFFSET, 0]}>
            <Courtyard palette={palette} />
            <BuildingStructure palette={palette} />
            {bays.map((bay) => (
              <ApartmentBay
                key={bay.unit.id}
                unit={bay.unit}
                position={bay.position}
                selected={bay.unit.id === selectedUnit?.id}
                palette={palette}
                onSelect={setSelectedUnitId}
              />
            ))}
          </group>
        </Float>

        <OrbitControls
          ref={controlsRef}
          enableZoom={false}
          enablePan={false}
          autoRotate={!prefersReducedMotion}
          autoRotateSpeed={0.9}
          minPolarAngle={Math.PI / 4}
          maxPolarAngle={Math.PI / 2.2}
        />
      </Canvas>

      <div className="pulse-box absolute right-sm top-sm z-10 w-60 max-w-[calc(100%-1.5rem)] rounded-md border border-border bg-surface p-sm shadow-elevated">
        <div className="flex items-start justify-between gap-xs">
          <div className="min-w-0">
            <p className="text-caption uppercase tracking-wide text-text-muted">Unit</p>
            <p className="truncate text-label text-primary">
              {selectedUnit
                ? `${selectedUnit.unitNumber} · ${status}`
                : 'No units'}
            </p>
          </div>
          <StatusBadge tone={statusTone}>{status}</StatusBadge>
        </div>

        <div className="mt-xs border-t border-border pt-xs">
          <div className="flex items-center justify-between gap-sm">
            <span className="text-caption text-text-muted">Balance</span>
            <span className="text-amount font-bold text-text">
              {formatKes(selectedBilling?.balanceDue ?? 0)}
            </span>
          </div>
          <p className="mt-xs font-mono text-caption tabular-nums text-text-muted">
            Water: {formatNumber(waterUsage)} m³ · Elec: {formatNumber(electricityUsage)} kWh
          </p>
        </div>

        <button
          type="button"
          disabled={!selectedUnit}
          onClick={() => {
            if (!selectedUnit) {
              return
            }

            setActiveRole('landlord')
            inspectUnit(selectedUnit.id)
            setActivePage('workspace')
          }}
          className="focus-ring mt-sm inline-flex w-full items-center justify-center gap-xs rounded-md bg-primary px-sm py-xs text-label font-semibold text-primary-contrast hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
        >
          Inspect Unit
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="absolute bottom-sm left-sm z-10 flex gap-xs">
        <button
          type="button"
          aria-label="Rotate building left"
          onClick={() => nudgeAzimuth(-1)}
          className="focus-ring inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface text-text shadow-card hover:border-accent sm:size-8"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Rotate building right"
          onClick={() => nudgeAzimuth(1)}
          className="focus-ring inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface text-text shadow-card hover:border-accent sm:size-8"
        >
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <span className="absolute bottom-sm right-sm z-10 rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted shadow-card">
        Floor {selectedFloor} / {FLOOR_COUNT}
      </span>
    </div>
  )
}
