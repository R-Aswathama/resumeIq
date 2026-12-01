import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import PrivacyPage from './PrivacyPage'

describe('PrivacyPage', () => {
  it('explains current storage, sharing, retention, and deletion behavior', () => {
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Privacy' })).toBeInTheDocument()
    expect(screen.getByText('Last updated November 28, 2026')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Privacy notice sections' })).toBeInTheDocument()
    expect(screen.getByText('Share links expire after 24 hours by default.')).toBeInTheDocument()
    expect(screen.getByText(/Diagnostic records are normally retained for up to 30 days/)).toBeInTheDocument()
    expect(screen.getByText(/May remain for up to 7 days after deletion/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Who processes your data' })).toBeInTheDocument()
    expect(screen.getByText(/When the service uses Microsoft Azure OpenAI/)).toBeInTheDocument()
    expect(screen.getByText(/Job analysis requires sign-in/)).toHaveTextContent('Your account stores the extracted resume text')
    expect(screen.getByText(/recovery copy of unsaved resume content/)).toHaveTextContent('seven days')
    expect(screen.getByText(/Signing out or deleting your account clears these job details/)).toBeInTheDocument()
    expect(screen.getByText(/do not use advertising cookies or build advertising profiles/)).toBeInTheDocument()
    expect(screen.queryByText(/one-way digest/)).not.toBeInTheDocument()
    expect(screen.queryByText(/internal user/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Log Analytics/)).not.toBeInTheDocument()
    expect(screen.queryByText(/PostgreSQL/)).not.toBeInTheDocument()
    expect(screen.queryByText(/account identifier/)).not.toBeInTheDocument()
    expect(screen.queryByText(/request status/)).not.toBeInTheDocument()
    expect(screen.queryByText(/response time/)).not.toBeInTheDocument()
    expect(screen.queryByText(/temporary handoffs/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review account deletion' })).toHaveAttribute('href', '/account#account-deletion')
    expect(screen.getByText('On this page', { selector: 'summary' })).toBeInTheDocument()
  })

  it('takes each common question to its answer and links to the relevant controls', () => {
    render(<MemoryRouter><PrivacyPage /></MemoryRouter>)
    for (const [question, id] of [
      [/Where is my resume saved/, 'guest-reviews'],
      [/Who can see my report/, 'sharing'],
      [/How do I delete my data/, 'choices'],
    ] as const) {
      expect(screen.getByRole('link', { name: question })).toHaveAttribute('href', '#' + id)
      expect(document.getElementById(id)).toHaveAttribute('aria-labelledby', id + '-heading')
    }
    expect(screen.getByRole('link', { name: 'Open saved reports' })).toHaveAttribute('href', '/reports')
    expect(screen.getByRole('link', { name: 'See retention periods' })).toHaveAttribute('href', '#retention')
  })

  it('opens the global feedback contact action', () => {
    const listener = vi.fn()
    window.addEventListener('tryresumeiq:open-feedback', listener)
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: /Ask a privacy question/ }))

    expect(listener).toHaveBeenCalledOnce()
    window.removeEventListener('tryresumeiq:open-feedback', listener)
  })
})