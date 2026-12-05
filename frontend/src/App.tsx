import { Suspense, lazy, useEffect, useMemo, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useMatch } from 'react-router-dom'
import type { GuestEditorSnapshot } from './pages/ResumeEditorPage'
import { ANALYZE_PATH, isFullWorkspaceView, writingTools } from './routes'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/AuthContext'
import { ThemeProvider } from './theme/ThemeContext'
import Nav from './components/Nav'
import Footer from './components/Footer'
import FeedbackWidget from './components/FeedbackWidget'
import PageMetadata from './components/PageMetadata'
import HomePage from './pages/HomePage'
import ErrorBoundary from './components/ErrorBoundary'
import NotFoundPage from './pages/NotFoundPage'

const AnalyzePage = lazy(() => import('./pages/AnalyzePage'))
const ResumeBuilderPage = lazy(() => import('./pages/ResumeBuilderPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const AccountPage = lazy(() => import('./pages/AccountPage'))
const ReportPage = lazy(() => import('./pages/ReportPage'))
const ResumeEditorStartPage = lazy(() => import('./pages/ResumeEditorStartPage'))
const ResumeEditorNewPage = lazy(() => import('./pages/ResumeEditorNewPage'))
const ResumeEditorPage = lazy(() => import('./pages/ResumeEditorPage'))
const SharedReportPage = lazy(() => import('./pages/SharedReportPage'))
const TransientReviewPage = lazy(() => import('./pages/TransientReviewPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const WritingStudioLayout = lazy(() => import('./pages/WritingStudioLayout'))
const CoverLetterPage = lazy(() => import('./pages/CoverLetterPage'))
const OutreachPage = lazy(() => import('./pages/OutreachPage'))
const CareerVaultPage = lazy(() => import('./pages/CareerVaultPage'))

function ScrollToSection() {
  const location = useLocation()
  useEffect(() => {
    if (!location.hash) return
    let id = location.hash.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {
      // A literal percent sign is valid in an element ID.
    }
    const href = window.location.href
    const frame = window.requestAnimationFrame(() => {
      if (window.location.href !== href) return
      document.getElementById(id)?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [location.hash, location.pathname, location.key])
  return null
}

function AppLayout() {
  const { user, status, loading, sessionCheckFailed, refresh } = useAuth()
  // Keep guest work across client-side navigation within this signed-out session.
  const guestSession = useMemo(() => ({ current: null as GuestEditorSnapshot | null }), [user?.id])
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const documentKey = JSON.stringify([user?.id, location.pathname])
  const reportsSearch = new URLSearchParams(location.search)
  reportsSearch.set('view', 'reports')
  const recentOnly = !isFullWorkspaceView(location.search)
  const isReportPage = useMatch('/report/:id') !== null
  const shareMatch = useMatch('/share/:token')
  const showcaseMatch = useMatch('/showcase/:token')
  const isSharedReportPage = shareMatch !== null || showcaseMatch !== null
  const sessionUnknown = sessionCheckFailed && !status
  const publicPage = isSharedReportPage || ['/privacy', '/resume-builder'].includes(location.pathname)
  const isReportResumeEditorPage = useMatch('/report/:id/resume') !== null
  const isStandaloneResumeEditorPage = useMatch('/resume/:id') !== null
  const isGuestResumeEditorPage = useMatch('/resume-editor/guest') !== null
  const isResumeEditorPage = isReportResumeEditorPage || isStandaloneResumeEditorPage || isGuestResumeEditorPage
  const isFocusedUtilityPage = ['/login', '/review', '/reports', '/account'].includes(location.pathname)
    || location.pathname.startsWith('/resume-editor')

  const isDashboardPage = location.pathname === '/dashboard' || location.pathname === '/resume-editor' || location.pathname === '/reports'
  const pageName = isResumeEditorPage ? 'resume editor' : isDashboardPage ? 'workspace' : isSharedReportPage ? 'shared report'
    : isReportPage ? 'report' : location.pathname === ANALYZE_PATH ? 'analyzer' : 'page'
  const isWidePage =
    isDashboardPage ||
    isReportPage ||
    isSharedReportPage ||
    location.pathname === '/vault' ||
    location.pathname === ANALYZE_PATH ||
    location.pathname === '/review' ||
    location.pathname === '/' ||
    location.pathname === '/outreach' ||
    location.pathname === '/cover-letter'

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-clip">
      <PageMetadata />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold focus:text-content-primary focus:outline focus:outline-2 focus:outline-brand-600 dark:focus:outline-brand-300"
        onClick={event => {
          event.preventDefault()
          mainRef.current?.focus()
        }}
      >
        Skip to main content
      </a>
      <Nav />
      <main ref={mainRef} id="main-content" tabIndex={-1} className={`scroll-mt-20 mx-auto w-full flex-1 min-h-0 flex flex-col ${isResumeEditorPage ? 'editor-shell px-4 sm:px-6 lg:px-8 pt-2 sm:pt-2.5' : isWidePage ? 'px-4 sm:px-6 lg:px-8 py-6 sm:py-8' : 'px-4 py-8'} ${isResumeEditorPage || isWidePage ? 'max-w-none' : 'max-w-6xl'}`}>
        {sessionCheckFailed && (
          <div className="mx-auto my-4 w-full max-w-xl rounded-xl border border-amber-300 p-4 text-slate-900 dark:border-amber-800 dark:text-white">
            <p role="alert">We couldn’t check your account. Try again to reconnect.</p>
            <button type="button" className="mt-2 min-h-11 font-semibold underline" disabled={loading} onClick={refresh}>
              {loading ? 'Checking your account…' : 'Retry account check'}
            </button>
          </div>
        )}
        {(!sessionUnknown || publicPage) && <ErrorBoundary resetKey={JSON.stringify([user?.id, location.key])} pageName={pageName}
          guestEditor={isGuestResumeEditorPage} signedIn={Boolean(user)} workspace={isDashboardPage}>
          <Suspense
            fallback={
              <div role="status" aria-label="Loading page" className="grid place-items-center py-24">
                <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
              </div>
            }
          >
            {(!loading || publicPage) && <ScrollToSection />}
            <Routes>
              <Route
                path="/"
                element={location.hash === '#analyze'
                  ? <Navigate replace to={{ pathname: ANALYZE_PATH, search: location.search }} state={location.state} />
                  : loading ? <div role="status" className="py-12 text-center">Checking your account…</div>
                  : user ? <Navigate replace to={{ pathname: '/dashboard', search: location.search }} />
                  : <HomePage />}
              />
              <Route path="/dashboard" element={<ResumeEditorStartPage key={JSON.stringify([user?.id, recentOnly])} recentOnly={recentOnly} />} />
              <Route path="/vault" element={<CareerVaultPage key={user?.id} />} />
              <Route path={ANALYZE_PATH} element={<AnalyzePage key={user?.id} />} />
              <Route path="/resume-builder" element={<ResumeBuilderPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/reports" element={user ? <Navigate to={{ pathname: '/dashboard', search: reportsSearch.toString(), hash: location.hash }} replace /> : <ResumeEditorStartPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/settings" element={<AccountPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/review" element={<TransientReviewPage />} />
              <Route path="/report/:id" element={<ReportPage key={documentKey} />} />
              <Route path="/resume-editor" element={<ResumeEditorStartPage key={user?.id} />} />
              <Route path="/resume-editor/new" element={<ResumeEditorNewPage key={user?.id} />} />
              <Route path="/resume-editor/guest" element={<ResumeEditorPage guestSession={guestSession} />} />
              <Route path="/report/:id/resume" element={<ResumeEditorPage key={documentKey} />} />
              <Route path="/resume/:id" element={<ResumeEditorPage key={documentKey} />} />
              <Route element={<WritingStudioLayout key={user?.id} />}>
                <Route path={writingTools.coverLetter.path} element={<CoverLetterPage />} />
                <Route path={writingTools.outreach.path} element={<OutreachPage />} />
              </Route>
              <Route path="/showcase/:token" element={<SharedReportPage />} />
              <Route path="/share/:token" element={<SharedReportPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>}
      </main>
      {!isResumeEditorPage && (
        <Footer compact={Boolean(user) || isFocusedUtilityPage || isReportPage || isSharedReportPage} />
      )}
      <FeedbackWidget />
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppLayout />
      </AuthProvider>
    </ThemeProvider>
  )
}
