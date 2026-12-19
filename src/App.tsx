import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { AuthModal } from './components/AuthModal'
import { AccountStatusBanner } from './components/AccountStatusBanner'
import { AdminConsole } from './components/AdminDashboard'
import { Footer } from './components/Footer'
import { LandingPage } from './components/LandingPage'
import { LegalPage } from './components/LegalPage'
import { BackToTopButton, CustomCursor } from './components/MotionPrimitives'
import { Navbar } from './components/Navbar'
import { ReceiptPrintModal } from './components/ReceiptPrintModal'
import { SmoothScroll } from './components/SmoothScroll'
import { useKodi } from './context/KodiContext'
import { CaretakerView } from './pages/CaretakerView'
import { LandlordDashboard } from './pages/LandlordDashboard'
import { LandingShowcase } from './pages/LandingShowcase'
import { TenantPortal } from './pages/TenantPortal'
import { VacantListingsPage } from './pages/VacantListingsPage'

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function readOAuthError(): string | null {
  if (typeof window === 'undefined') {
    return null
  }

  const params = new URLSearchParams(window.location.search)
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const error = params.get('error') ?? hashParams.get('error')
  const description =
    params.get('error_description') ?? hashParams.get('error_description')

  if (!error && !description) {
    return null
  }

  return (description ?? error ?? '').replace(/\+/g, ' ')
}

// Only the error keys are removed, so ?code= and #access_token= stay available
// for Supabase to parse after mount.
function stripOAuthErrorParams(): void {
  if (typeof window === 'undefined') {
    return
  }

  const url = new URL(window.location.href)
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''))

  for (const key of ['error', 'error_description', 'error_code', 'error_uri']) {
    url.searchParams.delete(key)
    hashParams.delete(key)
  }

  const nextHash = hashParams.toString()
  window.history.replaceState(
    null,
    '',
    `${url.pathname}${url.search}${nextHash ? `#${nextHash}` : ''}`,
  )
}

// Called only after Supabase has produced a user, never before it parses the
// callback, so the session exchange is never interrupted.
function stripOAuthSessionParams(): void {
  if (typeof window === 'undefined') {
    return
  }

  const url = new URL(window.location.href)
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''))
  const sessionKeys = [
    'code',
    'access_token',
    'refresh_token',
    'expires_in',
    'expires_at',
    'token_type',
    'provider_token',
    'state',
  ]
  let changed = false

  for (const key of sessionKeys) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key)
      changed = true
    }

    if (hashParams.has(key)) {
      hashParams.delete(key)
      changed = true
    }
  }

  if (!changed) {
    return
  }

  const nextHash = hashParams.toString()
  window.history.replaceState(
    null,
    '',
    `${url.pathname}${url.search}${nextHash ? `#${nextHash}` : ''}`,
  )
}

function AppLoading() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col items-center justify-center gap-sm bg-background text-text">
        <span className="flex size-12 items-center justify-center rounded-lg bg-royal font-display text-xl font-extrabold text-primary-contrast shadow-card">
          K
        </span>
        <p className="text-label text-text-muted">Opening KodiFlow…</p>
        <Loader2 className="size-4 animate-spin text-royal" aria-hidden="true" />
      </div>
    </MotionConfig>
  )
}

function App() {
  const {
    activePage,
    setActivePage,
    activeRole,
    activeProperty,
    ownerDisplayName,
    caretakerLocked,
    payments,
    workspaces,
    selectProperty,
    receiptPaymentId,
    closeReceipt,
    tenantPortal,
    publicListing,
    user,
    demoMode,
    authResolved,
  } = useKodi()
  const [bootRouted, setBootRouted] = useState(false)
  const [oauthError, setOauthError] = useState<string | null>(readOAuthError)
  const standalone = useMemo(() => isStandaloneDisplay(), [])
  const params = new URLSearchParams(window.location.search)
  const legalView: 'privacy' | 'terms' | null =
    params.get('privacy') === '1'
      ? 'privacy'
      : params.get('terms') === '1'
        ? 'terms'
        : null
  const forceHome = params.get('home') === '1' || params.get('welcome') === '1'
  const adminConsole = params.get('admin') === '1'
  const portalRoute = Boolean(tenantPortal || publicListing)
  const authPending =
    !authResolved && !portalRoute && !forceHome && !caretakerLocked && !legalView
  const bootRedirectPending =
    authResolved &&
    !bootRouted &&
    !forceHome &&
    !portalRoute &&
    !legalView &&
    !caretakerLocked &&
    (Boolean(user) || demoMode || standalone) &&
    activePage === 'showcase'
  const showLanding =
    !portalRoute &&
    !legalView &&
    (forceHome ||
      (authResolved &&
        !user &&
        !demoMode &&
        !standalone &&
        !caretakerLocked &&
        activePage === 'showcase'))
  const effectivePage = caretakerLocked ? 'workspace' : activePage
  const effectiveRole = caretakerLocked ? 'caretaker' : activeRole
  const activeViewKey =
    effectivePage === 'showcase' ? 'showcase' : `workspace-${effectiveRole}`
  const mobileNavVisible =
    !caretakerLocked && !(effectivePage === 'workspace' && effectiveRole === 'caretaker')
  // The landlord workspace swaps the top bar for the Indigo Royal sidebar on
  // desktop, so the global chrome steps aside at lg and above only.
  const desktopWorkspaceShell =
    effectivePage === 'workspace' && effectiveRole === 'landlord'
  const receiptPayment = receiptPaymentId
    ? (payments.find((payment) => payment.id === receiptPaymentId) ?? null)
    : null
  const receiptUnitId = receiptPayment?.unitId ?? null
  const receiptTargetPropertyId = useMemo(() => {
    if (!receiptUnitId) {
      return null
    }

    for (const workspace of workspaces) {
      for (const property of workspace.properties) {
        if (property.units.some((unit) => unit.id === receiptUnitId)) {
          return property.id
        }
      }
    }

    return null
  }, [receiptUnitId, workspaces])

  useEffect(() => {
    if (receiptTargetPropertyId && activeProperty.id !== receiptTargetPropertyId) {
      selectProperty(receiptTargetPropertyId)
    }
  }, [activeProperty.id, receiptTargetPropertyId, selectProperty])

  useEffect(() => {
    if (!authResolved || bootRouted) {
      return
    }

    setBootRouted(true)

    if (
      !forceHome &&
      !legalView &&
      !tenantPortal &&
      !publicListing &&
      !caretakerLocked &&
      (user || demoMode || standalone)
    ) {
      setActivePage('workspace')
    }
  }, [
    authResolved,
    bootRouted,
    caretakerLocked,
    demoMode,
    forceHome,
    legalView,
    publicListing,
    setActivePage,
    standalone,
    tenantPortal,
    user,
  ])

  useEffect(() => {
    if (oauthError) {
      stripOAuthErrorParams()
    }
  }, [oauthError])

  useEffect(() => {
    if (user) {
      stripOAuthSessionParams()
    }
  }, [user])

  useEffect(() => {
    document.title =
      legalView === 'privacy'
        ? 'Privacy Policy | KodiFlow'
        : legalView === 'terms'
          ? 'Terms of Service | KodiFlow'
          : tenantPortal
            ? 'Tenant Portal | KodiFlow'
            : adminConsole
              ? 'Platform Admin | KodiFlow'
              : showLanding
                ? 'KodiFlow | Rental & Property Management'
                : effectivePage === 'showcase'
                  ? 'KodiFlow | Apartment & Hostel Management'
                  : `${ownerDisplayName} | KodiFlow`
  }, [adminConsole, effectivePage, legalView, ownerDisplayName, showLanding, tenantPortal])

  const oauthBanner = oauthError ? (
    <div className="mx-auto flex w-full max-w-page items-start justify-between gap-sm px-md pt-md lg:px-lg">
      <p
        role="alert"
        className="flex flex-1 items-start gap-xs rounded-sm border border-danger/30 bg-surface px-sm py-xs text-caption text-danger"
      >
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {oauthError}
      </p>
      <button
        type="button"
        onClick={() => setOauthError(null)}
        aria-label="Dismiss sign-in error"
        className="focus-ring inline-flex size-7 shrink-0 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:text-text"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  ) : null

  if (
    receiptUnitId &&
    receiptTargetPropertyId &&
    activeProperty.id === receiptTargetPropertyId
  ) {
    return (
      <MotionConfig reducedMotion="user">
        <ReceiptPrintModal
          unitId={receiptUnitId}
          paymentId={receiptPaymentId ?? undefined}
          onClose={closeReceipt}
        />
      </MotionConfig>
    )
  }

  if (publicListing) {
    return (
      <MotionConfig reducedMotion="user">
        <SmoothScroll>
          <VacantListingsPage />
        </SmoothScroll>
      </MotionConfig>
    )
  }

  if (tenantPortal) {
    return (
      <MotionConfig reducedMotion="user">
        <SmoothScroll>
          <TenantPortal />
        </SmoothScroll>
      </MotionConfig>
    )
  }

  if (legalView) {
    return (
      <MotionConfig reducedMotion="user">
        <SmoothScroll>
          <LegalPage kind={legalView} />
        </SmoothScroll>
      </MotionConfig>
    )
  }

  // The platform admin console is a standalone route: it bypasses the landing
  // page, Demo Mode, the mobile bottom nav and the landlord workspace shell.
  // Auth and admin access are resolved inside AdminConsole.
  if (adminConsole) {
    return (
      <MotionConfig reducedMotion="user">
        <AdminConsole />
      </MotionConfig>
    )
  }

  if (authPending || bootRedirectPending) {
    return <AppLoading />
  }

  if (showLanding) {
    return (
      <MotionConfig reducedMotion="user">
        <SmoothScroll>
          {oauthBanner}
          <LandingPage />
          <AuthModal />
        </SmoothScroll>
      </MotionConfig>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <SmoothScroll>
        <div
          className={`flex min-h-screen flex-col bg-background text-text ${
            mobileNavVisible
              ? 'pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0'
              : ''
          }`}
        >
          {oauthBanner}
          <AccountStatusBanner />
          <Navbar hideOnDesktop={desktopWorkspaceShell} />

          <main className="flex-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeViewKey}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                {effectivePage === 'showcase' ? (
                  <LandingShowcase />
                ) : effectiveRole === 'landlord' ? (
                  <LandlordDashboard />
                ) : (
                  <CaretakerView />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          <div className={desktopWorkspaceShell ? 'lg:hidden' : undefined}>
            <Footer />
          </div>
          <BackToTopButton />
          <CustomCursor />
          <AuthModal />
        </div>
      </SmoothScroll>
    </MotionConfig>
  )
}

export default App
