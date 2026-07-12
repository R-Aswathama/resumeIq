import { Suspense, lazy } from 'react'
import { Route, Routes, useMatch } from 'react-router-dom'
import Nav from './components/Nav'
import Footer from './components/Footer'
import HomePage from './pages/HomePage'

const ReportPage = lazy(() => import('./pages/ReportPage'))

function AppLayout() {
  const isReportPage = useMatch('/report/:id') !== null

  return (
    <div className="flex min-h-screen flex-col">
      <Nav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Suspense
          fallback={
            <div className="grid place-items-center py-24">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/report/:id" element={<ReportPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Suspense>
      </main>
      <Footer compact={isReportPage} />
    </div>
  )
}

export default function App() {
  return <AppLayout />
}
