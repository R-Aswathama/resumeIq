import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import Footer from './Footer'

describe('Footer', () => {
  it('shows public product navigation without exposing the private repository', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Footer />
      </MemoryRouter>,
    )

    expect(screen.getByRole('navigation', { name: 'Footer product links' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Analyze a resume' })).toHaveAttribute('href', '/#analyze')
    expect(screen.getByRole('link', { name: 'Resume builder' })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByText('© 2026 TryResumeIQ')).toBeInTheDocument()
    expect(screen.getByText('Independent project')).toBeInTheDocument()
    expect(screen.queryByText(/Open-source repository/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Privacy and security/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Microsoft/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Email' })).not.toBeInTheDocument()
  })

  it('keeps privacy reachable from compact authenticated-page footers', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Footer compact />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
  })
})