import { useEffect, useMemo, useState } from 'react'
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

function App() {
  const {
    activePage,
    activeRole,
    activeWorkspace,
    activeProperty,
    caretakerLocked,
    payments,
    workspaces,
    selectProperty,
  } = useKodi()
  const effectivePage = caretakerLocked ? 'workspace' : activePage
  const effectiveRole = caretakerLocked ? 'caretaker' : activeRole
  const activeViewKey = effectivePage === 'showcase' ? 'showcase' : `workspace-${effectiveRole}`
  const [receiptDismissed, setReceiptDismissed] = useState(false)
  const receiptId = useMemo(
    () => new URLSearchParams(window.location.search).get('receipt'),
    [],
  )
  const receiptPayment =
    receiptId && !receiptDismissed
      ? payments.find((payment) => payment.id === receiptId) ?? null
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
    document.title =
      effectivePage === 'showcase'
        ? 'KodiFlow — Apartment & Hostel Management'
        : `${activeWorkspace.portfolioName} — KodiFlow`
  }, [effectivePage, activeWorkspace.portfolioName])

  if (
    receiptUnitId &&
    receiptTargetPropertyId &&
    activeProperty.id === receiptTargetPropertyId
  ) {
    return (
      <MotionConfig reducedMotion="user">
        <ReceiptPrintModal
          unitId={receiptUnitId}
          onClose={() => setReceiptDismissed(true)}
        />
      </MotionConfig>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <SmoothScroll>
        <div className="flex min-h-screen flex-col bg-background text-text">
          <Navbar />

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

          <Footer />
          <BackToTopButton />
          <CustomCursor />
          <AuthModal />
        </div>
      </SmoothScroll>
    </MotionConfig>
  )
}

export default App
