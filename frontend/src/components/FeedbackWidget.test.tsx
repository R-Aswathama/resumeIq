import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import FeedbackWidget from './FeedbackWidget'

const mocks = vi.hoisted(() => ({
  submitFeedback: vi.fn(),
  user: null as { email: string | null } | null,
}))

vi.mock('../api/client', () => ({ submitFeedback: mocks.submitFeedback }))
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }))

function renderWidget(path = '/reports?sort=recent') {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <FeedbackWidget />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.user = null
  mocks.submitFeedback.mockResolvedValue({ id: 'feedback-1', created_at: '2026-08-01T00:00:00Z' })
})

describe('FeedbackWidget', () => {
  it('submits structured feedback without route identifiers or query parameters', async () => {
    mocks.user = { email: 'member@example.com' }
    renderWidget('/report/private-report-id/resume?tab=skills')

    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Problem' }))
    fireEvent.change(screen.getByLabelText('Your feedback'), {
      target: { value: 'The saved reports page is difficult to scan.' },
    })
    fireEvent.click(screen.getAllByRole('button', { name: 'Send feedback' })[1])

    await waitFor(() => expect(mocks.submitFeedback).toHaveBeenCalledWith({
      category: 'problem',
      message: 'The saved reports page is difficult to scan.',
      contact_email: 'member@example.com',
      page_path: '/report/:id/resume',
    }))
    expect(await screen.findByRole('heading', { name: 'Thanks for the feedback' })).toBeInTheDocument()
  })

  it('keeps the draft available when sending fails', async () => {
    mocks.submitFeedback.mockRejectedValueOnce(new Error('Feedback service is unavailable.'))
    renderWidget('/resume/example')

    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    const message = screen.getByLabelText('Your feedback')
    fireEvent.change(message, { target: { value: 'Please support another resume layout.' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Send feedback' })[1])

    expect(await screen.findByRole('alert')).toHaveTextContent('Feedback service is unavailable.')
    expect(message).toHaveValue('Please support another resume layout.')
  })
})