import { useEffect, useMemo } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { AuthModal } from './components/AuthModal'
import { Footer } from './components/Footer'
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

function App() {
  const {
    activePage,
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
  } = useKodi()
  const effectivePage = caretakerLocked ? 'workspace' : activePage
  const effectiveRole = caretakerLocked ? 'caretaker' : activeRole
  const activeViewKey = effectivePage === 'showcase' ? 'showcase' : `workspace-${effectiveRole}`
  const mobileNavVisible =
    !caretakerLocked && !(effectivePage === 'workspace' && effectiveRole === 'caretaker')
  // The landlord workspace swaps the top bar for the Indigo Royal sidebar on
  // desktop, so the global chrome steps aside at lg and above only.
  const desktopWorkspaceShell = effectivePage === 'workspace' && effectiveRole === 'landlord'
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
    document.title = tenantPortal
      ? 'Tenant Portal — KodiFlow'
      : effectivePage === 'showcase'
        ? 'KodiFlow — Apartment & Hostel Management'
        : `${ownerDisplayName} — KodiFlow`
  }, [effectivePage, ownerDisplayName, tenantPortal])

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
