import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import PrivacyPage from './PrivacyPage'

describe('PrivacyPage', () => {
  it('explains current storage, sharing, retention, and deletion behavior', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PrivacyPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Your data, clearly explained.' })).toBeInTheDocument()
    expect(screen.getByText('Last updated August 2, 2026')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Privacy notice sections' })).toBeInTheDocument()
    expect(screen.getByText('Share links expire after 24 hours by default.')).toBeInTheDocument()
    expect(screen.getByText(/Diagnostic records are normally retained for up to 30 days/)).toBeInTheDocument()
    expect(screen.getByText(/May remain for up to 7 days after deletion/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Who processes your data' })).toBeInTheDocument()
    expect(screen.getByText(/Azure OpenAI receives extracted resume and job-description text/)).toBeInTheDocument()
    expect(screen.getByText(/do not use advertising cookies or build advertising profiles/)).toBeInTheDocument()
    expect(screen.queryByText(/one-way digest/)).not.toBeInTheDocument()
    expect(screen.queryByText(/internal user/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Log Analytics/)).not.toBeInTheDocument()
    expect(screen.queryByText(/PostgreSQL/)).not.toBeInTheDocument()
    expect(screen.queryByText(/account identifier/)).not.toBeInTheDocument()
    expect(screen.queryByText(/request status/)).not.toBeInTheDocument()
    expect(screen.queryByText(/response time/)).not.toBeInTheDocument()
    expect(screen.queryByText(/temporary handoffs/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Manage account data/ })).toHaveAttribute('href', '/account')
    expect(document.title).toBe('Privacy — TryResumeIQ')
  })

  it('opens the global feedback contact action', () => {
    const listener = vi.fn()
    window.addEventListener('tryresumeiq:open-feedback', listener)
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PrivacyPage />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: /Ask a privacy question/ }))

    expect(listener).toHaveBeenCalledOnce()
    window.removeEventListener('tryresumeiq:open-feedback', listener)
  })
})