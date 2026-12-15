import { useEffect, useRef, useState } from 'react'
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
} from 'motion/react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  House,
  KeyRound,
  LayoutGrid,
  LogOut,
  PanelsTopLeft,
  ReceiptText,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserRound,
} from 'lucide-react'
import { useKodi } from '../context/KodiContext'
import { getInitials } from '../lib/format'
import { buildingLabel } from '../lib/workspaces'
import type { DashboardSection, NavView, Role, Workspace } from '../types/kodi'
import { Bounce, Pulse } from './AttentionSeekers'
import { Button } from './Button'
import { MagneticButton } from './MotionPrimitives'
import { SegmentedControl, type SegmentedOption } from './SegmentedControl'

const viewOptions: SegmentedOption<NavView>[] = [
  { value: 'showcase', label: 'Product Showcase', icon: LayoutGrid },
  { value: 'workspace', label: 'Live Workspace', icon: PanelsTopLeft, statusDot: true },
]

const roleOptions: SegmentedOption<Role>[] = [
  { value: 'landlord', label: 'Landlord', icon: ShieldCheck },
  { value: 'caretaker', label: 'Caretaker', icon: KeyRound },
]

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function workspaceUnitCount(workspace: Workspace): number {
  return workspace.properties.reduce((sum, property) => sum + property.units.length, 0)
}

export function Navbar({ hideOnDesktop = false }: { hideOnDesktop?: boolean }) {
  const {
    activePage,
    setActivePage,
    activeRole,
    setActiveRole,
    activeWorkspace,
    ownerDisplayName,
    selectWorkspace,
    workspaces,
    user,
    openAuthModal,
    signOut,
    caretakerLocked,
    dashboardSection,
    setDashboardSection,
    dashboardUnitsFocus,
    focusDashboardUnits,
  } = useKodi()
  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const ownerMenuRef = useRef<HTMLDivElement>(null)
  const roleDisabled = activePage === 'showcase' || caretakerLocked
  const mobileNavVisible =
    !caretakerLocked && !(activePage === 'workspace' && activeRole === 'caretaker')

  function openDashboard(section: DashboardSection = 'overview') {
    setActivePage('workspace')
    setActiveRole('landlord')
    setDashboardSection(section)
  }

  const mobileNavItems = [
    {
      key: 'dashboard',
      label: 'Dashboard',
      icon: LayoutGrid,
      active:
        activePage === 'workspace' &&
        activeRole === 'landlord' &&
        dashboardSection === 'overview' &&
        !dashboardUnitsFocus,
      onSelect: () => openDashboard('overview'),
    },
    {
      key: 'units',
      label: 'Units',
      icon: House,
      active:
        activePage === 'workspace' &&
        activeRole === 'landlord' &&
        dashboardSection === 'overview' &&
        dashboardUnitsFocus,
      onSelect: () => {
        openDashboard('overview')
        focusDashboardUnits()
      },
    },
    {
      key: 'billing',
      label: 'Billing',
      icon: ReceiptText,
      active:
        activePage === 'workspace' &&
        activeRole === 'landlord' &&
        dashboardSection === 'billing',
      onSelect: () => openDashboard('billing'),
    },
    {
      key: 'reports',
      label: 'Reports',
      icon: TrendingUp,
      active:
        activePage === 'workspace' &&
        activeRole === 'landlord' &&
        dashboardSection === 'kra',
      onSelect: () => openDashboard('kra'),
    },
    {
      key: 'settings',
      label: 'Settings',
      icon: Settings,
      active:
        activePage === 'workspace' &&
        activeRole === 'landlord' &&
        dashboardSection === 'settings',
      onSelect: () => openDashboard('settings'),
    },
  ]
  const { scrollY } = useScroll()
  const [condensed, setCondensed] = useState(false)

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setCondensed(latest > 24)
  })

  useEffect(() => {
    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }

    function handleAppInstalled() {
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  async function handleInstallApp() {
    if (!installPrompt) {
      return
    }

    await installPrompt.prompt()
    const choice = await installPrompt.userChoice

    if (choice.outcome === 'accepted') {
      setInstallPrompt(null)
    }
  }

  useEffect(() => {
    if (!ownerMenuOpen) {
      return
    }

    function handlePointerDown(event: PointerEvent) {
      if (ownerMenuRef.current && !ownerMenuRef.current.contains(event.target as Node)) {
        setOwnerMenuOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOwnerMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [ownerMenuOpen])

  return (
    <>
      <motion.header
        initial={false}
      animate={{ height: condensed ? 'var(--nav-height-condensed)' : 'var(--nav-height)' }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className={`navbar-glass sticky top-0 z-40 overflow-visible border-b border-border text-text ${
        hideOnDesktop ? 'lg:hidden' : ''
      }`}
    >
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => setActivePage('showcase')}
            className="focus-ring flex shrink-0 items-center gap-sm whitespace-nowrap rounded-md p-xs text-left text-text hover:bg-surface-subtle"
            aria-label="KodiFlow home"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary font-display text-section font-bold text-primary-contrast shadow-card">
              K
            </span>
            <span className="hidden min-w-0 flex-col sm:flex">
              <span className="text-section">
                Kodi<span className="text-accent">Flow</span>
              </span>
              <span className="text-caption font-normal text-text-muted">
                Property operations
              </span>
            </span>
          </button>
        </div>

        <div className="hidden shrink-0 items-center whitespace-nowrap md:flex">
          {caretakerLocked ? (
            <span className="inline-flex items-center gap-xs rounded-full border border-accent/40 bg-accent-soft px-sm py-xs text-caption text-accent-text">
              <KeyRound className="size-3" aria-hidden="true" />
              Caretaker access
            </span>
          ) : (
            <SegmentedControl<NavView>
              ariaLabel="Workspace view"
              value={activePage}
              options={viewOptions}
              onChange={setActivePage}
              labelVisibility="lg"
              layoutId="navbar-view-pill"
            />
          )}
        </div>

        <div className="flex min-w-0 items-center justify-end gap-2">
          <div ref={ownerMenuRef} className="relative shrink-0">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={ownerMenuOpen}
              aria-label={`Owner workspace: ${ownerDisplayName}, ${buildingLabel(activeWorkspace.properties.length)}`}
              onClick={() => setOwnerMenuOpen((open) => !open)}
              className="focus-ring flex h-11 max-w-[180px] shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-surface px-sm text-left text-text hover:border-accent/50 hover:bg-surface-subtle sm:h-10"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-primary text-caption text-primary-contrast">
                {getInitials(ownerDisplayName)}
              </span>
              <span className="hidden min-w-0 truncate text-label lg:block">
                {ownerDisplayName}
              </span>
              <ChevronDown className="hidden size-4 shrink-0 text-text-muted md:block" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {ownerMenuOpen ? (
                <motion.div
                  key="owner-menu"
                  role="menu"
                  aria-label="Owner workspaces"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="fixed left-sm right-sm top-[calc(var(--nav-height)+var(--space-sm))] z-50 origin-top-right overflow-hidden rounded-md border border-border bg-surface p-xs text-text shadow-elevated sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-sm sm:w-72"
                >
                <p className="px-sm py-xs text-caption uppercase tracking-wide text-text-muted">
                  Owner workspaces
                </p>
                {workspaces.map((workspace) => {
                  const isActive = workspace.id === activeWorkspace.id
                  const units = workspaceUnitCount(workspace)

                  return (
                    <button
                      key={workspace.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => {
                        selectWorkspace(workspace.id)
                        setOwnerMenuOpen(false)
                      }}
                      className={`focus-ring flex w-full items-start gap-sm rounded-sm px-sm py-sm text-left hover:bg-surface-subtle ${
                        isActive ? 'bg-surface-subtle' : ''
                      }`}
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-primary text-caption text-primary-contrast">
                        {getInitials(workspace.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-label text-text">
                          {workspace.name}
                        </span>
                        <span className="block text-caption font-normal text-text-muted">
                          {buildingLabel(workspace.properties.length)} · {units} units
                        </span>
                      </span>
                      {isActive ? (
                        <Check className="mt-xs size-4 shrink-0 text-accent" aria-hidden="true" />
                      ) : null}
                    </button>
                  )
                })}
                <div className="mt-xs border-t border-border pt-xs md:hidden">
                  <p className="px-sm py-xs text-caption uppercase tracking-wide text-text-muted">
                    Preview role
                  </p>
                  <div className="grid grid-cols-2 gap-xs px-sm pb-xs">
                    {roleOptions.map((option) => {
                      const Icon = option.icon
                      const isActive = activeRole === option.value

                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isActive}
                          disabled={roleDisabled}
                          onClick={() => {
                            setActiveRole(option.value)
                            setOwnerMenuOpen(false)
                          }}
                          className={`focus-ring inline-flex min-h-11 items-center justify-center gap-xs rounded-sm border px-sm py-sm text-label disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)] ${
                            isActive
                              ? 'border-primary bg-primary text-primary-contrast'
                              : 'border-border bg-surface text-text-muted hover:bg-surface-subtle hover:text-text'
                          }`}
                        >
                          {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
                          {option.label}                        </button>
                      )
                    })}
                  </div>
                </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div
            className={`shrink-0 whitespace-nowrap ${caretakerLocked ? 'hidden' : 'hidden md:block'}`}
            title={
              roleDisabled
                ? 'Switch to Live Workspace to preview roles'
                : 'Preview the workspace as a landlord or caretaker'
            }
          >
            <SegmentedControl<Role>
              ariaLabel="Role preview"
              value={activeRole}
              options={roleOptions}
              onChange={setActiveRole}
              labelVisibility="2xl"
              disabled={roleDisabled}
              layoutId="navbar-role-pill"
            />
          </div>

          {activePage === 'showcase' && !caretakerLocked ? (
            <Pulse className="max-md:hidden shrink-0 md:inline-flex">
              <MagneticButton>
                <Button
                  variant="accent"
                  pressable
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => {
                    setActivePage('showcase')
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  Book a Viewing
                  <Bounce axis="x">
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Bounce>
                </Button>
              </MagneticButton>
            </Pulse>
          ) : null}

          {user ? (
            <button
              type="button"
              onClick={() => {
                void signOut()
              }}
              title={user.email ? `Signed in as ${user.email}` : 'Sign out'}
              aria-label="Sign out of owner account"
              className="focus-ring inline-flex h-11 shrink-0 items-center gap-xs rounded-full border border-border bg-surface px-sm text-label text-text hover:border-accent/50 hover:bg-surface-subtle sm:h-10"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden xl:inline">Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              aria-label="Owner sign in"
              className="focus-ring inline-flex h-11 shrink-0 items-center gap-xs rounded-full border border-border bg-surface px-sm text-label text-text hover:border-accent/50 hover:bg-surface-subtle sm:h-10"
            >
              <UserRound className="size-4" aria-hidden="true" />
              <span className="hidden xl:inline">Owner Sign In</span>
            </button>
          )}

          {installPrompt ? (
            <button
              type="button"
              onClick={() => {
                void handleInstallApp()
              }}
              aria-label="Install KodiFlow app"
              title="Install KodiFlow as an app"
              className="focus-ring inline-flex h-11 shrink-0 items-center gap-xs rounded-md border border-accent/50 bg-accent-soft px-sm text-label text-accent-text hover:border-accent hover:bg-accent-soft/70 sm:h-10"
            >
              <Download className="size-4" aria-hidden="true" />
              <span className="hidden xl:inline">Install App</span>
            </button>
          ) : null}
        </div>
      </div>
    </motion.header>
      {mobileNavVisible ? (
        <nav
          aria-label="Primary navigation"
          className="pb-safe fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-surface md:hidden"
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon

            return (
              <button
                key={item.key}
                type="button"
                aria-current={item.active ? 'page' : undefined}
                onClick={item.onSelect}
                className={`focus-ring relative flex min-h-14 flex-col items-center justify-center gap-xs px-xs py-xs text-caption ${
                  item.active
                    ? 'text-primary'
                    : 'text-text-muted hover:bg-surface-subtle hover:text-text'
                }`}
              >
                {item.active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-primary"
                  />
                ) : null}
                <Icon className="size-5" aria-hidden="true" />
                {item.label}
              </button>
            )
          })}
        </nav>
      ) : null}
    </>
  )
}
