import { Suspense, lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import Nav from './components/Nav'
import HomePage from './pages/HomePage'

const ReportPage = lazy(() => import('./pages/ReportPage'))

export default function App() {
  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-6xl px-4 py-8">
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
      <footer className="mx-auto max-w-6xl px-4 py-10 text-center text-sm text-slate-500">
        ResumeIQ · Increase your interview chances.
      </footer>
    </div>
  )
}
