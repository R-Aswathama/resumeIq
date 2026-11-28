import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import HomePage from './HomePage'

function renderPage() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
}

describe('HomePage', () => {
  it('shows signed-out visitors the guest resume builder', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Get past the ATS. Land the interview.' })).toBeInTheDocument()
    const buildLink = screen.getByRole('link', { name: /Build a Resume/ })
    const analyzeLink = screen.getByRole('link', { name: /Analyze Resume/ })
    expect(buildLink).toHaveAttribute('href', '/resume-editor/guest')
    expect(buildLink).not.toHaveTextContent('Sign in')
    expect(analyzeLink).toHaveAttribute('href', '/analyze')
    expect(analyzeLink).toHaveTextContent('Sign in')
    expect(screen.getByRole('link', { name: /Write Cover Letter/ })).toHaveAttribute('href', '/cover-letter')
    expect(screen.getByRole('link', { name: /Recruiter Outreach/ })).toHaveAttribute('href', '/outreach')
  })

  it('keeps the signed-out homepage focused on its primary action pillars', () => {
    renderPage()

    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: /Review a resume/ })).not.toBeInTheDocument()
  })

  it('shows liquid shimmer loading state when clicking guest build resume action', () => {
    renderPage()

    const buildLink = screen.getByRole('link', { name: /Build a Resume/ })
    expect(screen.getByText('Start Building')).toBeInTheDocument()

    fireEvent.click(buildLink)

    expect(screen.getByText('Opening Resume Builder...')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(buildLink).toHaveAttribute('aria-busy', 'true')
    expect(buildLink).toHaveClass('pointer-events-none')
  })

})
