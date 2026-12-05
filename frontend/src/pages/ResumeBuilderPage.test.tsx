import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthStatus } from '../api/client'
import ResumeBuilderPage from './ResumeBuilderPage'

const auth = vi.hoisted((): { user: { id: string } | null; status: AuthStatus; loading: boolean } => ({
  user: null,
  status: { sign_in_available: true, enforcement_mode: 'observe', resume_editor_available: true, resume_template_gallery_available: true },
  loading: false,
}))
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))

function renderPage() {
  return render(<MemoryRouter><ResumeBuilderPage /></MemoryRouter>)
}

beforeEach(() => {
  auth.user = null
  auth.loading = false
  auth.status.resume_editor_available = true
  auth.status.resume_template_gallery_available = true
  auth.status.cover_letter_available = false
})

describe('ResumeBuilderPage', () => {
  it('lets a guest start building directly without a marketing or sign-in loop', () => {
    renderPage()
    const hero = screen.getByRole('region', { name: 'Build your resume, one section at a time.' })
    expect(within(hero).getByRole('link', { name: 'Build my resume' })).toHaveAttribute('href', '/resume-editor/guest?start=scratch')
    expect(screen.getByRole('link', { name: 'Import and edit instead' })).toHaveAttribute('href', '/resume-editor/guest?start=upload')
    expect(screen.getByText(/No resume or job description needed/)).toBeInTheDocument()
    expect(screen.getByText(/Sign in to choose from more layouts/)).toBeInTheDocument()
  })

  it('routes signed-in visitors to owner creation and import', () => {
    auth.user = { id: 'owner-1' }
    renderPage()
    expect(screen.getAllByRole('link', { name: 'Build my resume' }).every((link) => link.getAttribute('href') === '/resume-editor/new?start=scratch')).toBe(true)
    expect(screen.getByRole('link', { name: 'Import and edit instead' })).toHaveAttribute('href', '/resume-editor/new?start=upload')
  })

  it.each([false, true])('keeps every existing tool reachable from the builder landing page (signed in: %s)', (signedIn) => {
    auth.user = signedIn ? { id: 'owner-1' } : null
    auth.status.cover_letter_available = true
    renderPage()
    const checkLinks = screen.getAllByRole('link', { name: 'Check against a job' })
    expect(checkLinks).toHaveLength(2)
    for (const link of checkLinks) expect(link).toHaveAttribute('href', '/analyze')
    const toolkit = screen.getByRole('region', { name: 'Your resume toolkit' })
    expect(toolkit).toHaveAttribute('data-layout', 'grid')
    const accountPath = signedIn ? '/resume-editor' : '/login?next=%2Fresume-editor'
    expect(within(toolkit).getAllByRole('link')).toHaveLength(6)
    expect(within(toolkit).getByRole('link', { name: 'Analyze a resume' })).toHaveAttribute('href', '/analyze')
    for (const name of ['Tailor a resume', 'Review a resume', 'Write a cover letter', 'Browse templates']) {
      expect(within(toolkit).getByRole('link', { name })).toHaveAttribute('href', accountPath)
    }
    expect(within(toolkit).getByRole('link', { name: 'Start building' })).toHaveAttribute(
      'href', signedIn ? '/resume-editor/new' : '/resume-editor/guest',
    )
  })

  it.each([false, true])('keeps cover letters accessible on the landing page (signed in: %s)', (signedIn) => {
    auth.user = signedIn ? { id: 'owner-1' } : null
    auth.status.cover_letter_available = true
    renderPage()
    const hero = screen.getByRole('region', { name: 'Build your resume, one section at a time.' })
    expect(within(hero).getByRole('link', { name: 'Need a cover letter?' })).toHaveAttribute('href', '/resume-builder#cover-letter')
    const feature = screen.getByRole('region', { name: 'Cover letters' })
    expect(within(feature).getByRole('link', { name: 'Write a cover letter' })).toHaveAttribute(
      'href', signedIn ? '/resume-editor' : '/login?next=%2Fresume-editor',
    )
    expect(within(feature).getByText(/then select Cover letter under Resume tools/)).toBeInTheDocument()
  })

  it('does not expose a cover letter CTA while capabilities are still loading', () => {
    auth.status.cover_letter_available = true
    auth.loading = true
    renderPage()
    expect(screen.queryByRole('region', { name: 'Cover letters' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Need a cover letter?' })).not.toBeInTheDocument()
  })

  it('shows disabled capabilities honestly without hiding the public explanation', () => {
    auth.status.resume_editor_available = false
    auth.status.resume_template_gallery_available = false
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Build your resume')
    expect(screen.getAllByRole('button', { name: 'Build my resume' }).every((button) => button.hasAttribute('disabled'))).toBe(true)
    expect(screen.queryByRole('img', { name: 'Open sample resume' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Import and edit instead' })).not.toBeInTheDocument()
  })

  it('explains education and skills through a manual, clearly labeled example', () => {
    renderPage()
    const group = screen.getByRole('group', { name: 'Explore sample resume sections' })
    expect(within(group).getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Campus Planner')).toBeInTheDocument()
    fireEvent.click(within(group).getByRole('button', { name: 'Education' }))
    expect(within(group).getByRole('button', { name: 'Education' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Example University')).toBeInTheDocument()
    fireEvent.click(within(group).getByRole('button', { name: 'Skills' }))
    expect(screen.getByText('Python, TypeScript, SQL')).toBeInTheDocument()
    expect(screen.getByText('Sample content, not your saved resume.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open sample PDF (new tab)' })).toHaveAttribute('target', '_blank')
  })

  it('offers a real PDF fallback if the product screenshot fails', () => {
    renderPage()
    fireEvent.error(screen.getByRole('img', { name: /Example student resume with/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Sample image unavailable')
    expect(screen.getByRole('link', { name: 'Open sample PDF (new tab)' })).toBeInTheDocument()
  })

  it('answers account, experience, and job-description questions without inflated promises', () => {
    renderPage()
    const faq = screen.getByRole('region', { name: 'A few useful answers.' })
    expect(within(faq).getByText('Do I need a job description?')).toBeInTheDocument()
    expect(within(faq).getByText('Can I build a resume without work experience?')).toBeInTheDocument()
    expect(within(faq).getByText('Is my guest draft saved to an account?')).toBeInTheDocument()
    expect(screen.queryByText(/unlimited downloads|guaranteed interview/i)).not.toBeInTheDocument()
  })
})
