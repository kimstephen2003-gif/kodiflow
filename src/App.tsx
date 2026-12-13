import { useEffect } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { AuthModal } from './components/AuthModal'
import { Footer } from './components/Footer'
import { BackToTopButton, CustomCursor } from './components/MotionPrimitives'
import { Navbar } from './components/Navbar'
import { SmoothScroll } from './components/SmoothScroll'
import { useKodi } from './context/KodiContext'
import { CaretakerView } from './pages/CaretakerView'
import { LandlordDashboard } from './pages/LandlordDashboard'
import { LandingShowcase } from './pages/LandingShowcase'

function App() {
  const { activePage, activeRole, activeWorkspace, caretakerLocked } = useKodi()
  const effectivePage = caretakerLocked ? 'workspace' : activePage
  const effectiveRole = caretakerLocked ? 'caretaker' : activeRole
  const activeViewKey = effectivePage === 'showcase' ? 'showcase' : `workspace-${effectiveRole}`

  useEffect(() => {
    document.title =
      effectivePage === 'showcase'
        ? 'KodiFlow — Apartment & Hostel Management'
        : `${activeWorkspace.portfolioName} — KodiFlow`
  }, [effectivePage, activeWorkspace.portfolioName])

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
