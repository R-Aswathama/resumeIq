import type { ReactNode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import * as api from './api/client'

const auth = vi.hoisted(() => ({
  user: null as { id: string } | null,
  status: { sign_in_available: true, resume_editor_available: true, cover_letter_available: true },
  loading: false,
}))
vi.mock('./auth/AuthContext', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => auth,
}))
vi.mock('./components/FeedbackWidget', () => ({ default: () => null }))

const scrollIntoView = vi.fn()
const previousScroll = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
let reducedMotion = false

beforeEach(() => {
  reducedMotion = false
  auth.user = null
  auth.status.resume_editor_available = true
  scrollIntoView.mockClear()
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 1 })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (previousScroll) Object.defineProperty(Element.prototype, 'scrollIntoView', previousScroll)
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

describe('Public anchor navigation', () => {
  it('skips the header while preserving the current deep link and history entry', async () => {
    const router = createMemoryRouter([{ path: '*', element: <App /> }], {
      initialEntries: ['/resume-builder?source=test#cover-letter'],
    })
    render(<RouterProvider router={router} />)
    await screen.findByRole('link', { name: 'Need a cover letter?' })
    const location = router.state.location
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    expect(screen.getAllByRole('link')[0]).toBe(skip)
    fireEvent.click(skip)
    expect(screen.getByRole('main')).toHaveFocus()
    expect(router.state.location).toEqual(location)
  })

  it('returns to a builder section when the same hash link is chosen again', async () => {
    render(<MemoryRouter initialEntries={['/resume-builder']}><App /></MemoryRouter>)
    await screen.findByRole('link', { name: 'Need a cover letter?' })
    expect(scrollIntoView).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Need a cover letter?' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('link', { name: 'Need a cover letter?' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' })
  })

  it('honors reduced motion when opening a linked section', async () => {
    reducedMotion = true
    render(<MemoryRouter initialEntries={['/resume-builder#cover-letter']}><App /></MemoryRouter>)
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' }))
  })
})

describe('Signed-in workspace', () => {
  it('opens recent work from home and fetches full history only when browsing all', async () => {
    auth.user = { id: 'workspace-owner' }
    const reports = vi.spyOn(api, 'getOwnedReports').mockResolvedValue([{
      id: 'report-1', created_at: '2026-10-01', target_role: 'Engineering role',
    }])
    const drafts = vi.spyOn(api, 'getManualResumes').mockResolvedValue([{
      id: 'draft-1', full_name: 'Candidate', display_name: 'Engineering draft', updated_at: '2026-11-01',
    }])
    const vault = vi.spyOn(api, 'getCareerVault').mockResolvedValue({ raw_content: '', updated_at: null })
    const detail = vi.spyOn(api, 'getManualResume').mockRejectedValue(new Error('Offline'))
    const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('link', { name: /Engineering draft.*Open draft/ })).toHaveAttribute('href', '/resume/draft-1')
    expect(router.state.location.pathname).toBe('/dashboard')
    expect(reports.mock.calls).toEqual([[4, auth.user]])
    expect(drafts.mock.calls).toEqual([[4, auth.user]])
    expect(vault).not.toHaveBeenCalled()
    expect(detail).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Browse all saved work' }))
    await screen.findByRole('textbox', { name: /Search resumes/ })
    expect(reports).toHaveBeenLastCalledWith(undefined, auth.user)
    expect(drafts).toHaveBeenLastCalledWith(undefined, auth.user)
  })

  it('restores workspace filters with browser history and reuses the loaded list', async () => {
    auth.user = { id: 'workspace-owner' }
    const reports = vi.spyOn(api, 'getOwnedReports').mockResolvedValue([{
      id: 'report-1', created_at: '2026-10-01', target_role: 'Engineering role', target_company: 'Example Corp', tags: ['applied'],
    }])
    const drafts = vi.spyOn(api, 'getManualResumes').mockResolvedValue([{
      id: 'draft-1', full_name: 'Candidate', display_name: 'Engineering draft', updated_at: '2026-11-01',
    }])
    vi.spyOn(api, 'getCareerVault').mockResolvedValue({ raw_content: '', updated_at: null })
    const router = createMemoryRouter([{ path: '*', element: <App /> }], {
      initialEntries: ['/dashboard?tag=applied&source=email'],
    })
    render(<RouterProvider router={router} />)

    await screen.findByRole('button', { name: 'Details for Engineering role' })
    expect(screen.queryByRole('button', { name: 'Details for Engineering draft' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Reports' }))
    fireEvent.click(screen.getByRole('button', { name: 'Example Corp' }))
    const filters = () => new URLSearchParams(router.state.location.search)
    expect(Object.fromEntries(filters())).toEqual({ view: 'reports', company: 'Example Corp', source: 'email' })
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(await screen.findByRole('button', { name: 'Details for Engineering draft' })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    expect(screen.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Example Corp' })).toHaveAttribute('aria-pressed', 'true')
    await act(() => router.navigate(-1))
    expect(screen.getByRole('button', { name: '#applied', pressed: true })).toHaveAttribute('aria-pressed', 'true')
    await act(() => router.navigate(1))
    expect(filters().get('company')).toBe('Example Corp')
    expect(reports).toHaveBeenCalledTimes(1)
    expect(drafts).toHaveBeenCalledTimes(1)
  })

  it('keeps owned reports reachable when resume creation is disabled', async () => {
    auth.user = { id: 'workspace-owner' }
    auth.status.resume_editor_available = false
    const drafts = vi.spyOn(api, 'getManualResumes')
    vi.spyOn(api, 'getOwnedReports').mockResolvedValue([{ id: 'report-1', created_at: '2026-10-01', target_role: 'Engineering role' }])
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)
    expect(await screen.findByRole('link', { name: /Engineering role.*Open report/ })).toHaveAttribute('href', '/report/report-1')
    expect(screen.queryByRole('link', { name: 'New resume' })).toBeNull()
    expect(drafts).not.toHaveBeenCalled()
  })
})

describe('Analyzer navigation', () => {
  it.each([false, true])('replaces a bookmarked analyzer fragment and preserves Back and Forward (signed in: %s)', async (signedIn) => {
    if (signedIn) {
      auth.user = { id: 'owner-1' }
      vi.spyOn(api, 'getCareerVault').mockResolvedValue({ raw_content: '', updated_at: null })
    }
    const router = createMemoryRouter([{ path: '*', element: <App /> }], {
      initialEntries: ['/resume-builder', '/?role=backend#analyze'],
    })
    render(<RouterProvider router={router} />)

    const heading = signedIn ? 'Analyze your resume' : 'Sign in to analyze your resume'
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeVisible()
    expect(router.state.location).toMatchObject({ pathname: '/analyze', search: '?role=backend', hash: '' })
    await act(() => router.navigate(-1))
    expect(router.state.location.pathname).toBe('/resume-builder')
    await act(() => router.navigate(1))
    expect(router.state.location).toMatchObject({ pathname: '/analyze', search: '?role=backend', hash: '' })
  })

  it('opens the analyzer sign-in gate directly from 404 recovery', async () => {
    const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/unknown-page'] })
    render(<RouterProvider router={router} />)
    const link = screen.getByRole('link', { name: 'Analyze a resume' })
    expect(link).toHaveAttribute('href', '/analyze')
    fireEvent.click(link)
    expect(await screen.findByRole('heading', { name: 'Sign in to analyze your resume' })).toBeVisible()
    await act(() => router.navigate(-1))
    expect(screen.getByRole('heading', { name: 'This page does not exist' })).toBeVisible()
  })
})

describe('Shared report navigation', () => {
  it.each(['/share', '/showcase'])('leaves %s for home and reopens the report with Back', async (alias) => {
    vi.spyOn(api, 'getSharedReport').mockRejectedValue(new Error('Report expired'))
    const router = createMemoryRouter([{ path: '*', element: <App /> }], {
      initialEntries: [`${alias}/expired-token`],
    })
    render(<RouterProvider router={router} />)

    fireEvent.click(await screen.findByRole('link', { name: 'Explore TryResumeIQ' }))
    expect(await screen.findByRole('heading', { name: 'Build a resume you can tailor to each job.' })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    expect(await screen.findByRole('heading', { name: 'Shared report unavailable' })).toBeInTheDocument()
  })
})
