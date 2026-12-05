import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useMatch } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/AuthContext'
import { ThemeProvider } from './theme/ThemeContext'
import Nav from './components/Nav'
import Footer from './components/Footer'
import FeedbackWidget from './components/FeedbackWidget'
import PageMetadata from './components/PageMetadata'
import HomePage from './pages/HomePage'
import AnalyzePage from './pages/AnalyzePage'
import ResumeBuilderPage from './pages/ResumeBuilderPage'
import LoginPage from './pages/LoginPage'
import AccountPage from './pages/AccountPage'
import ErrorBoundary from './components/ErrorBoundary'
import NotFoundPage from './pages/NotFoundPage'

const ReportPage = lazy(() => import('./pages/ReportPage'))
const ResumeEditorStartPage = lazy(() => import('./pages/ResumeEditorStartPage'))
const ResumeEditorNewPage = lazy(() => import('./pages/ResumeEditorNewPage'))
const ResumeEditorPage = lazy(() => import('./pages/ResumeEditorPage'))
const SharedReportPage = lazy(() => import('./pages/SharedReportPage'))
const TransientReviewPage = lazy(() => import('./pages/TransientReviewPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const CoverLetterPage = lazy(() => import('./pages/CoverLetterPage'))
const OutreachPage = lazy(() => import('./pages/OutreachPage'))

function AppLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const reportsSearch = new URLSearchParams(location.search)
  reportsSearch.set('view', 'reports')
  const isReportPage = useMatch('/report/:id') !== null
  const shareMatch = useMatch('/share/:token')
  const showcaseMatch = useMatch('/showcase/:token')
  const isSharedReportPage = shareMatch !== null || showcaseMatch !== null
  const isReportResumeEditorPage = useMatch('/report/:id/resume') !== null
  const isStandaloneResumeEditorPage = useMatch('/resume/:id') !== null
  const isGuestResumeEditorPage = useMatch('/resume-editor/guest') !== null
  const isResumeEditorPage = isReportResumeEditorPage || isStandaloneResumeEditorPage || isGuestResumeEditorPage
  const isFocusedUtilityPage = ['/login', '/review', '/reports', '/account'].includes(location.pathname)
    || location.pathname.startsWith('/resume-editor')

  useEffect(() => {
    if (!location.hash) return
    const id = decodeURIComponent(location.hash.slice(1))
    const frame = window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    }))
    return () => window.cancelAnimationFrame(frame)
  }, [location.hash, location.pathname, location.key])

  const isAnalyzePage = location.pathname === '/analyze'
  const isDashboardPage = location.pathname === '/dashboard' || location.pathname === '/resume-editor' || location.pathname === '/reports'
  const isWidePage =
    isDashboardPage ||
    isReportPage ||
    isSharedReportPage ||
    location.pathname === '/review' ||
    location.pathname === '/' ||
    location.pathname === '/outreach' ||
    location.pathname === '/cover-letter'

  return (
    <div className={`flex min-h-[100dvh] ${isResumeEditorPage ? 'h-[100dvh]' : ''} flex-col overflow-hidden`}>
      <PageMetadata />
      <Nav />
      <main className={`mx-auto w-full flex-1 min-h-0 flex flex-col ${isAnalyzePage ? 'px-4 py-0' : isResumeEditorPage ? 'px-4 sm:px-6 lg:px-8 pt-2 sm:pt-2.5 pb-2 sm:pb-3 h-[calc(100dvh-3.75rem)] max-h-[calc(100dvh-3.75rem)] overflow-hidden' : isWidePage ? 'px-4 sm:px-6 lg:px-8 py-5 sm:py-7' : 'px-4 py-8'} ${isResumeEditorPage || isWidePage ? 'max-w-none' : 'max-w-6xl'}`}>
        <ErrorBoundary>
          <Suspense
            fallback={
              <div className="grid place-items-center py-24">
                <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/dashboard" element={<ResumeEditorStartPage />} />
              <Route path="/analyze" element={<AnalyzePage />} />
              <Route path="/resume-builder" element={<ResumeBuilderPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/reports" element={<Navigate to={{ pathname: "/dashboard", search: reportsSearch.toString(), hash: location.hash }} replace />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/settings" element={<AccountPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/review" element={<TransientReviewPage />} />
              <Route path="/report/:id" element={<ReportPage />} />
              <Route path="/resume-editor" element={<ResumeEditorStartPage />} />
              <Route path="/resume-editor/new" element={<ResumeEditorNewPage />} />
              <Route path="/resume-editor/guest" element={<ResumeEditorPage />} />
              <Route path="/report/:id/resume" element={<ResumeEditorPage />} />
              <Route path="/resume/:id" element={<ResumeEditorPage />} />
              <Route path="/cover-letter" element={<CoverLetterPage />} />
              <Route path="/outreach" element={<OutreachPage />} />
              <Route path="/showcase/:token" element={<SharedReportPage />} />
              <Route path="/share/:token" element={<SharedReportPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      {location.pathname !== '/analyze' && !isResumeEditorPage && (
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
