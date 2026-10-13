import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation, useMatch } from 'react-router-dom'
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
import ReportsPage from './pages/ReportsPage'
import AccountPage from './pages/AccountPage'
import NotFoundPage from './pages/NotFoundPage'

const ReportPage = lazy(() => import('./pages/ReportPage'))
const ResumeEditorStartPage = lazy(() => import('./pages/ResumeEditorStartPage'))
const ResumeEditorNewPage = lazy(() => import('./pages/ResumeEditorNewPage'))
const ResumeEditorPage = lazy(() => import('./pages/ResumeEditorPage'))
const SharedReportPage = lazy(() => import('./pages/SharedReportPage'))
const TransientReviewPage = lazy(() => import('./pages/TransientReviewPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const CoverLetterPage = lazy(() => import('./pages/CoverLetterPage'))
const SystemDesignHubPage = lazy(() => import('./system-design/pages/SystemDesignHubPage'))
const SystemDesignLearnPage = lazy(() => import('./system-design/pages/SystemDesignLearnPage'))
const FailureModeExplorerPage = lazy(() => import('./system-design/pages/FailureModeExplorerPage'))
const PatternLibraryPage = lazy(() => import('./system-design/pages/PatternLibraryPage'))
const CaseStudiesPage = lazy(() => import('./system-design/pages/CaseStudiesPage'))
const CaseStudyDetailPage = lazy(() => import('./system-design/pages/CaseStudyDetailPage'))
const LabsPage = lazy(() => import('./system-design/pages/LabsPage'))
const LessonDetailPage = lazy(() => import('./system-design/pages/LessonDetailPage'))

function AppLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const isReportPage = useMatch('/report/:id') !== null
  const isSharedReportPage = useMatch('/share/:token') !== null
  const isReportResumeEditorPage = useMatch('/report/:id/resume') !== null
  const isStandaloneResumeEditorPage = useMatch('/resume/:id') !== null
  const isGuestResumeEditorPage = useMatch('/resume-editor/guest') !== null
  const isResumeEditorPage = isReportResumeEditorPage || isStandaloneResumeEditorPage || isGuestResumeEditorPage
  const isSystemDesignPage = location.pathname.startsWith('/system-design')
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

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-hidden">
      <PageMetadata />
      <Nav />
      <main className={`mx-auto w-full flex-1 flex flex-col ${isAnalyzePage ? 'px-4 py-0' : isResumeEditorPage ? 'px-4 py-2 sm:py-3 lg:h-[calc(100dvh-3.75rem)] lg:max-h-[calc(100dvh-3.75rem)] lg:overflow-hidden' : isSystemDesignPage ? 'px-2 sm:px-4 py-4 sm:py-6' : 'px-4 py-8'} ${isResumeEditorPage ? 'max-w-[1500px]' : isSystemDesignPage ? 'max-w-7xl' : 'max-w-6xl'}`}>
        <Suspense
          fallback={
            <div className="grid place-items-center py-24">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/analyze" element={<AnalyzePage />} />
            <Route path="/resume-builder" element={<ResumeBuilderPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/review" element={<TransientReviewPage />} />
            <Route path="/report/:id" element={<ReportPage />} />
            <Route path="/resume-editor" element={<ResumeEditorStartPage />} />
            <Route path="/resume-editor/new" element={<ResumeEditorNewPage />} />
            <Route path="/resume-editor/guest" element={<ResumeEditorPage />} />
            <Route path="/report/:id/resume" element={<ResumeEditorPage />} />
            <Route path="/resume/:id" element={<ResumeEditorPage />} />
            <Route path="/cover-letter" element={<CoverLetterPage />} />
            <Route path="/share/:token" element={<SharedReportPage />} />
            <Route path="/system-design" element={<SystemDesignHubPage />} />
            <Route path="/system-design/learn" element={<SystemDesignLearnPage />} />
            <Route path="/system-design/failure-modes" element={<FailureModeExplorerPage />} />
            <Route path="/system-design/patterns" element={<PatternLibraryPage />} />
            <Route path="/system-design/case-studies" element={<CaseStudiesPage />} />
            <Route path="/system-design/case-studies/:studyId" element={<CaseStudyDetailPage />} />
            <Route path="/system-design/labs" element={<LabsPage />} />
            <Route path="/system-design/:moduleSlug/:lessonSlug" element={<LessonDetailPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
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
