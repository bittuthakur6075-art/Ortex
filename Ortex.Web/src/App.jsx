import { Suspense, useEffect, useRef, useState } from "react"
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom"
import { Toaster } from "sonner"
import { AnimatePresence, MotionConfig, motion } from "framer-motion"
import Navbar from "./components/layout/Navbar"
import Footer from "./components/layout/Footer"
import ScrollToTop from "./components/layout/ScrollToTop"
import IntroLoader from "./components/layout/IntroLoader"
import { trackPageView } from "./lib/tracker"
import { CONSENT_EVENT, CONSENT_GRANTED } from "./lib/consent"
import { flushOutbox } from "./lib/leads"
import useSmoothScroll from "./hooks/useSmoothScroll"
import { lazyWithRetry } from "./lib/lazyWithRetry"
import RouteErrorBoundary from "./components/layout/RouteErrorBoundary"

// Below-the-fold, non-critical UI: defer out of the initial bundle so it does
// not block first paint / Core Web Vitals.
const LiveOrty = lazyWithRetry(() => import("./components/ui/LiveOrty"), { reload: false })
const CookieConsent = lazyWithRetry(() => import("./components/ui/CookieConsent"), { reload: false })

// Lazy load pages to optimize bundle size and core web vitals
const Home = lazyWithRetry(() => import("./pages/Home"))
const About = lazyWithRetry(() => import("./pages/About"))
const Products = lazyWithRetry(() => import("./pages/Products"))
const ProductCategory = lazyWithRetry(() => import("./pages/ProductCategory"))
const ProductDetail = lazyWithRetry(() => import("./pages/ProductDetail"))
const Industries = lazyWithRetry(() => import("./pages/Industries"))
const Work = lazyWithRetry(() => import("./pages/Work"))
const OEM = lazyWithRetry(() => import("./pages/OEM"))
const Contact = lazyWithRetry(() => import("./pages/Contact"))
const Privacy = lazyWithRetry(() => import("./pages/Privacy"))
const Terms = lazyWithRetry(() => import("./pages/Terms"))
const Cookies = lazyWithRetry(() => import("./pages/Cookies"))
const AcceptableUse = lazyWithRetry(() => import("./pages/AcceptableUse"))
const QuoteCalculator = lazyWithRetry(() => import("./pages/QuoteCalculator"))
const FAQ = lazyWithRetry(() => import("./pages/FAQ"))
const NotFound = lazyWithRetry(() => import("./pages/NotFound"))

/**
 * Page-switch loader: a thin brand bar above the header. It starts the moment
 * the address changes, creeps forward while the old page fades out and the next
 * page's code loads, then snaps to full and fades when the new page is on
 * screen. Decorative only (aria-hidden); the page itself announces nothing.
 */
function RouteLoader({ active }) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="route-loader"
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] origin-left bg-primary shadow-[0_0_10px_hsl(var(--primary)/0.6)]"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 0.85, transition: { duration: 1.4, ease: [0.1, 0.7, 0.2, 1] } }}
          exit={{ scaleX: 1, opacity: 0, transition: { scaleX: { duration: 0.25 }, opacity: { duration: 0.3, delay: 0.2 } } }}
        />
      )}
    </AnimatePresence>
  )
}

// Suspense fallback for a page chunk that is still downloading: it keeps the
// loader running until the page really arrives.
function PagePending({ onChange }) {
  useEffect(() => {
    onChange(true)
    return () => onChange(false)
  }, [onChange])
  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
    </div>
  )
}

export function AppLayout() {
  const location = useLocation()

  // The floating widgets (Anu, cookie banner) are browser-only: they read
  // sessionStorage, open the mic and time themselves from page load. They mount
  // after hydration so the prerendered HTML and the first client render agree,
  // and a crawler never reads a call panel as page content. They also wait for
  // the page to finish loading and the browser to go idle: Anu's chunk is
  // ~450 KB, and fetching it alongside the page pushed back first paint and
  // interactivity on a phone.
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    let idleId = null
    let timer = null
    const mount = () => setMounted(true)
    const start = () => {
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(mount, { timeout: 2500 })
      else timer = window.setTimeout(mount, 1200)
    }
    if (document.readyState === "complete") start()
    else window.addEventListener("load", start, { once: true })
    return () => {
      window.removeEventListener("load", start)
      if (idleId !== null) window.cancelIdleCallback(idleId)
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [])

  // Lenis momentum scrolling for the whole app.
  useSmoothScroll()

  // Page transition: the old page fades out, then the new one rises in.
  // `shownPath` is the page on screen; it catches up to the URL when the exit
  // finishes, and ScrollToTop resets the scroll only then. The first render
  // (prerendered markup) never animates, so hydration and LCP are unchanged.
  const [shownPath, setShownPath] = useState(location.pathname)
  const [chunkPending, setChunkPending] = useState(false)
  const navigating = location.pathname !== shownPath || chunkPending

  // Deliver any enquiry that couldn't reach the backend when it was submitted.
  useEffect(() => {
    flushOutbox()
    window.addEventListener("online", flushOutbox)
    return () => window.removeEventListener("online", flushOutbox)
  }, [])

  // One row per visit the person actually made: the label, the page name and
  // any search or product in the query string are all derived in tracker.js.
  // Keyed on the pathname: a page rewriting its own query string (Products'
  // search and filters) is the same visit. Nothing is recorded without
  // analytics consent; accepting records the page the visitor is on.
  const { pathname, search } = location
  const searchRef = useRef(search)
  searchRef.current = search
  useEffect(() => {
    trackPageView({ pathname, search: searchRef.current })
  }, [pathname])
  useEffect(() => {
    const onConsent = (e) => {
      if (e.detail === CONSENT_GRANTED) trackPageView({ pathname: window.location.pathname, search: window.location.search, afterConsent: true })
    }
    window.addEventListener(CONSENT_EVENT, onConsent)
    return () => window.removeEventListener(CONSENT_EVENT, onConsent)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <ScrollToTop path={shownPath} />
      <IntroLoader />
      <div className="scroll-progress" aria-hidden="true" />
      <RouteLoader active={navigating} />
      <div className="flex flex-col min-h-screen bg-background text-foreground">

        {/* Skip to content for keyboard users */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:top-3 focus:left-3 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:font-semibold"
        >
          Skip to content
        </a>

        {/* Navigation Bar */}
        <Navbar />

        {/* Page Content */}
        <main id="main" className="flex-grow">
          <AnimatePresence mode="wait" initial={false} onExitComplete={() => setShownPath(window.location.pathname)}>
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ opacity: 0, y: -12, transition: { duration: 0.26, ease: [0.4, 0, 1, 1] } }}
          >
          <RouteErrorBoundary>
            <Suspense fallback={<PagePending onChange={setChunkPending} />}>
              <Routes location={location}>
                <Route path="/" element={<Home />} />
                <Route path="/about" element={<About />} />
                <Route path="/products" element={<Products />} />
                <Route path="/products/:slug" element={<ProductCategory />} />
                <Route path="/products/:slug/:productSlug" element={<ProductDetail />} />
                <Route path="/industries" element={<Industries />} />
                <Route path="/oem" element={<OEM />} />
                <Route path="/work" element={<Work />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/cookies" element={<Cookies />} />
                <Route path="/acceptable-use" element={<AcceptableUse />} />
                <Route path="/quote" element={<QuoteCalculator />} />
                <Route path="/faq" element={<FAQ />} />

                {/* /portfolio, /photos and /gallery all merged into /work. All are
                    indexed, so they redirect rather than 404. Remove once Search
                    Console shows no impressions on the old paths. */}
                <Route path="/portfolio" element={<Navigate to="/work" replace />} />
                <Route path="/photos" element={<Navigate to="/work" replace />} />
                <Route path="/gallery" element={<Navigate to="/work" replace />} />

                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </RouteErrorBoundary>
          </motion.div>
          </AnimatePresence>
        </main>

        {/* Footer */}
        <Footer />

        {/* Deferred, non-critical floating UI */}
        {mounted && (
          <RouteErrorBoundary silent>
            <Suspense fallback={null}>
              {/* Live voice assistant (Gemini Live API) */}
              <LiveOrty />
              {/* Analytics consent banner */}
              <CookieConsent />
            </Suspense>
          </RouteErrorBoundary>
        )}

        {/* Sonner Toaster for Notifications */}
        <Toaster position="top-right" richColors />

      </div>
    </MotionConfig>
  )
}

function App() {
  return (
    <Router>
      <AppLayout />
    </Router>
  )
}

export default App

