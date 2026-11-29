import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Nav from './Nav'
import FeedbackWidget, { requestFeedback } from './FeedbackWidget'

const mocks = vi.hoisted(() => ({
  submitFeedback: vi.fn(),
  user: null as { email: string | null } | null,
}))

vi.mock('../api/client', () => ({ submitFeedback: mocks.submitFeedback }))
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }))

function renderWidget(path = '/reports?sort=recent') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <FeedbackWidget />
    </MemoryRouter>,
  )
}

// jsdom exposes <dialog> but does not implement the native modal methods.
beforeAll(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
  })
})

afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 })
  mocks.user = null
  mocks.submitFeedback.mockResolvedValue({ id: 'feedback-1', created_at: '2026-08-01T00:00:00Z' })
})

afterEach(() => vi.restoreAllMocks())

describe('FeedbackWidget', () => {
  it('opens feedback from Help on a focused screen and returns keyboard focus on Escape', async () => {
    render(<MemoryRouter initialEntries={['/resume-editor/guest']}>
      <Nav feedbackInHelp /><FeedbackWidget floating={false} />
    </MemoryRouter>)
    expect(screen.queryByRole('button', { name: 'Send feedback' })).not.toBeInTheDocument()
    const help = screen.getByRole('button', { name: 'Help and feedback' })
    fireEvent.click(help)
    await waitFor(() => expect(screen.getByLabelText('Your feedback')).toHaveFocus())
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    await waitFor(() => expect(help).toHaveFocus())
  })

  it('uses privacy-specific language for privacy questions', async () => {
    renderWidget('/privacy')

    requestFeedback('other', 'privacy')

    expect(await screen.findByRole('dialog', { name: 'Ask a privacy question' })).toBeInTheDocument()
    expect(screen.getByText('Ask how TryResumeIQ handles, stores, shares, or deletes your data.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'What kind of feedback?' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Your privacy question')).toHaveAttribute(
      'placeholder',
      'What would you like to know about your data or privacy?',
    )
    expect(screen.getByLabelText(/Email for a reply/)).toBeInTheDocument()
    const sendQuestion = screen.getByRole('button', { name: 'Send question' })
    expect(sendQuestion).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Your privacy question'), {
      target: { value: 'How can I remove guest feedback?' },
    })
    fireEvent.click(sendQuestion)

    await waitFor(() => expect(mocks.submitFeedback).toHaveBeenCalledWith({
      category: 'other',
      message: 'How can I remove guest feedback?',
      contact_email: undefined,
      page_path: '/privacy',
    }))
    expect(await screen.findByRole('heading', { name: 'Privacy question received' })).toBeInTheDocument()
  })

  it('submits structured feedback without route identifiers or query parameters', async () => {
    mocks.user = { email: 'member@example.com' }
    renderWidget('/report/private-report-id/resume?tab=skills')

    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Problem' }))
    fireEvent.change(screen.getByLabelText('Your feedback'), {
      target: { value: 'The saved reports page is difficult to scan.' },
    })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send feedback' }))

    await waitFor(() => expect(mocks.submitFeedback).toHaveBeenCalledWith({
      category: 'problem',
      message: 'The saved reports page is difficult to scan.',
      contact_email: 'member@example.com',
      page_path: '/report/:id/resume',
    }))
    expect(await screen.findByRole('heading', { name: 'Thanks for the feedback' })).toBeInTheDocument()
  })

  it('keeps a late submission from taking focus in a reopened dialog', async () => {
    let finish!: () => void
    mocks.submitFeedback.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    renderWidget()
    const trigger = screen.getByRole('button', { name: 'Send feedback' })
    fireEvent.click(trigger)
    fireEvent.change(screen.getByLabelText('Your feedback'), { target: { value: 'My feedback for this page.' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send feedback' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(trigger).toHaveFocus()
    fireEvent.click(trigger)
    await act(() => finish())
    expect(screen.getByLabelText('Your feedback')).toHaveFocus()
    expect(screen.queryByText('Thanks for the feedback')).toBeNull()
  })

  it('keeps the draft available when sending fails', async () => {
    mocks.submitFeedback.mockRejectedValueOnce(new Error('Feedback service is unavailable.'))
    renderWidget('/resume/example')

    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    const message = screen.getByLabelText('Your feedback')
    fireEvent.change(message, { target: { value: 'Please support another resume layout.' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send feedback' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Feedback service is unavailable.')
    expect(message).toHaveValue('Please support another resume layout.')
  })

  it.each(['analyze', 'build-resume', 'build-resume-end'])('stays clear of the %s flow on mobile', async (primaryId) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    let analysisBounds = { top: 100, bottom: 700 }
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.id === primaryId) {
        return { ...analysisBounds, left: 0, right: 390, width: 390, height: 600, x: 0, y: analysisBounds.top, toJSON: () => ({}) }
      }
      return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }
    })

    render(
      <MemoryRouter>
        <div id={primaryId} />
        <FeedbackWidget />
      </MemoryRouter>,
    )

    const trigger = screen.getByRole('button', { name: 'Send feedback' })
    await waitFor(() => expect(trigger).toHaveClass('hidden'))

    analysisBounds = { top: -700, bottom: -100 }
    fireEvent.scroll(window)

    await waitFor(() => expect(trigger).not.toHaveClass('hidden'))
  })
})