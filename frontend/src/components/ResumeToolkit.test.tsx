import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthStatus } from '../api/client'
import ResumeToolkit from './ResumeToolkit'

const auth = vi.hoisted((): {
  user: { id: string } | null
  status: AuthStatus | null
  loading: boolean
} => ({
  user: null,
  status: null,
  loading: false,
}))
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))

beforeEach(() => {
  auth.user = null
  auth.loading = false
  auth.status = {
    sign_in_available: true,
    enforcement_mode: 'observe',
    resume_editor_available: true,
    cover_letter_available: false,
    resume_template_gallery_available: false,
    resume_style_panel_available: false,
  }
})

describe.each(['grid', 'path'] as const)('Existing tool availability (%s layout)', (layout) => {
  function renderToolkit() {
    return render(<MemoryRouter><ResumeToolkit layout={layout} /></MemoryRouter>)
  }

  it('keeps every baseline feature independently discoverable', () => {
    auth.status = {
      ...auth.status!,
      cover_letter_available: true,
      resume_template_gallery_available: true,
      resume_style_panel_available: true,
    }
    renderToolkit()
    expect(screen.getByRole('region', { name: 'Your resume toolkit' })).toHaveAttribute('id', 'resume-toolkit')
    const actions = [
      ['Job-fit analysis', 'Analyze a resume', '/#analyze'],
      ['Guided resume builder', 'Start building', '/resume-editor/guest'],
      ['Tailor to a job', 'Tailor a resume', '/login?next=%2Fresume-editor'],
      ['Review my resume', 'Review a resume', '/login?next=%2Fresume-editor'],
      ['Cover letter', 'Write a cover letter', '/login?next=%2Fresume-editor'],
      ['Templates & style', 'Browse templates', '/login?next=%2Fresume-editor'],
    ]
    expect(screen.getAllByRole('article')).toHaveLength(actions.length)
    for (const [title, action, href] of actions) {
      const tool = within(screen.getByRole('article', { name: title }))
      expect(tool.getByRole('heading', { name: title })).toBeInTheDocument()
      expect(tool.getByRole('link', { name: action })).toHaveAttribute('href', href)
      if (href.startsWith('/login')) {
        expect(tool.getByText('Sign in')).toBeInTheDocument()
      }
    }
  })

  it.each([
    { gallery: false, style: false, action: null },
    { gallery: true, style: false, action: 'Browse templates' },
    { gallery: false, style: true, action: 'Open style settings' },
    { gallery: true, style: true, action: 'Browse templates' },
  ])('preserves independent template and style access: %o', ({ gallery, style, action }) => {
    auth.status = { ...auth.status!, resume_template_gallery_available: gallery, resume_style_panel_available: style }
    renderToolkit()
    if (action) {
      const design = screen.getByRole('article', { name: 'Templates & style' })
      expect(within(design).getByRole('link', { name: action })).toHaveAttribute('href', '/login?next=%2Fresume-editor')
      expect(within(design).getByText(/Open Design in the resume editor/)).toBeInTheDocument()
      if (!gallery) expect(within(design).queryByText(/Choose a.*layout/)).not.toBeInTheDocument()
    } else {
      expect(screen.queryByRole('article', { name: 'Templates & style' })).not.toBeInTheDocument()
    }
  })

  it('keeps tailoring and general review even when optional features are off', () => {
    renderToolkit()
    expect(screen.getAllByRole('article')).toHaveLength(4)
    expect(screen.getByRole('link', { name: 'Tailor a resume' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review a resume' })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Cover letter' })).not.toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Templates & style' })).not.toBeInTheDocument()
  })

  it('respects the editor prerequisite without removing job-fit analysis', () => {
    auth.status = {
      ...auth.status!,
      resume_editor_available: false,
      cover_letter_available: true,
      resume_template_gallery_available: true,
      resume_style_panel_available: true,
    }
    renderToolkit()
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Analyze a resume' })).toHaveAttribute('href', '/#analyze')
  })

  it('explains sign-in unavailability but keeps guest building and checking usable', () => {
    auth.status = { ...auth.status!, sign_in_available: false, cover_letter_available: true, resume_template_gallery_available: true }
    renderToolkit()
    expect(screen.getAllByRole('article')).toHaveLength(6)
    expect(screen.getAllByRole('link')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Start building' })).toHaveAttribute('href', '/resume-editor/guest')
    for (const name of ['Tailor a resume', 'Review a resume', 'Write a cover letter', 'Browse templates']) {
      const action = screen.getByRole('button', { name })
      expect(action).toBeDisabled()
      expect(action).toHaveAccessibleDescription(/Sign-in is temporarily unavailable/)
    }
  })

  it('does not block an existing signed-in session when new sign-ins are disabled', () => {
    auth.user = { id: 'owner-1' }
    auth.status = { ...auth.status!, sign_in_available: false, cover_letter_available: true, resume_template_gallery_available: true }
    renderToolkit()
    expect(screen.getAllByRole('link')).toHaveLength(6)
    expect(screen.getByRole('link', { name: 'Start building' })).toHaveAttribute('href', '/resume-editor/new')
    for (const name of ['Tailor a resume', 'Review a resume', 'Write a cover letter', 'Browse templates']) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', '/resume-editor')
    }
  })

  it('reports pending capabilities instead of acting on stale feature flags', () => {
    auth.loading = true
    renderToolkit()
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Checking which tools are available')
  })

  it('reports an unavailable capability response without inventing enabled tools', () => {
    auth.status = null
    renderToolkit()
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Could not load available tools')
  })
})

describe('Winding feature path', () => {
  beforeEach(() => {
    auth.status = {
      ...auth.status!,
      cover_letter_available: true,
      resume_template_gallery_available: true,
      resume_style_panel_available: true,
    }
  })

  it('puts building first while keeping all features and their existing destinations', () => {
    const { rerender } = render(<MemoryRouter><ResumeToolkit /></MemoryRouter>)
    const destinations = () => screen.getAllByRole('link')
      .map((link) => `${link.textContent?.trim()}: ${link.getAttribute('href')}`).sort()
    const gridDestinations = destinations()
    expect(screen.queryByText('Start anywhere. Choose the tool you need.')).not.toBeInTheDocument()
    rerender(<MemoryRouter><ResumeToolkit layout="path" /></MemoryRouter>)

    expect(destinations()).toEqual(gridDestinations)
    expect(screen.getAllByRole('article').map((article) => within(article).getByRole('heading', { level: 3 }).textContent)).toEqual([
      'Guided resume builder',
      'Templates & style',
      'Job-fit analysis',
      'Tailor to a job',
      'Review my resume',
      'Cover letter',
    ])
    expect(screen.getByText('Start anywhere. Choose the tool you need.')).toBeInTheDocument()
    expect(screen.getByText(/not a required sequence/)).toBeInTheDocument()
    expect(screen.getByText(/skills and project gaps, concrete bullet rewrites, and interview and referral-readiness guidance/)).toBeInTheDocument()
  })

  it('uses decorative connected segments rather than fake progress or hidden features', () => {
    const { container } = render(<MemoryRouter><ResumeToolkit layout="path" /></MemoryRouter>)
    expect(container.querySelectorAll('.toolkit-path-row')).toHaveLength(6)
    expect(screen.getAllByRole('article')).toHaveLength(6)
    expect(screen.getAllByRole('figure')).toHaveLength(6)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    for (const rail of container.querySelectorAll('.toolkit-path-rail')) {
      expect(rail).toHaveAttribute('aria-hidden', 'true')
      expect(rail.querySelector('svg')).toHaveAttribute('focusable', 'false')
      expect(rail.querySelector('path')).toHaveAttribute('vector-effect', 'non-scaling-stroke')
    }
  })

  it('does not leave missing-feature placeholders in the path', () => {
    auth.status = { ...auth.status!, cover_letter_available: false, resume_template_gallery_available: false, resume_style_panel_available: false }
    const { container } = render(<MemoryRouter><ResumeToolkit layout="path" /></MemoryRouter>)
    expect(container.querySelectorAll('.toolkit-path-row')).toHaveLength(4)
    expect(screen.getAllByRole('article')).toHaveLength(4)
    expect(screen.queryByRole('article', { name: 'Cover letter' })).not.toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Templates & style' })).not.toBeInTheDocument()
  })

  it('keeps the builder action usable if its illustrative image fails', () => {
    render(<MemoryRouter><ResumeToolkit layout="path" /></MemoryRouter>)
    const builder = within(screen.getByRole('article', { name: 'Guided resume builder' }))
    fireEvent.error(builder.getByRole('img', { name: 'Classic layout example' }))
    expect(builder.getByRole('alert')).toHaveTextContent('Classic sample unavailable.')
    expect(builder.getByRole('link', { name: 'Start building' })).toHaveAttribute('href', '/resume-editor/guest')
  })
})
