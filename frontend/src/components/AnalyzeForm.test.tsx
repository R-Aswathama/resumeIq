import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResponse } from '../types'
import { getAnalysisJdContext } from '../analysisJdStorage'
import { MAX_RESUME_BYTES } from '../resumeUpload'

import AnalyzeForm from './AnalyzeForm'

const mocks = vi.hoisted(() => ({
  authLoading: false,
  analyze: vi.fn(),
  getManualResumes: vi.fn(),
  clearTransientReview: vi.fn(),
  saveTransientReview: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ loading: mocks.authLoading, status: { resume_editor_available: true }, user: { id: 'user-1' } }) }))
vi.mock('../api/client', () => ({ analyze: mocks.analyze, getManualResumes: mocks.getManualResumes }))
vi.mock('../transientReview', () => ({
  clearTransientReview: mocks.clearTransientReview,
  saveTransientReview: mocks.saveTransientReview,
}))

const jobDescription = 'Build and maintain Python APIs for our engineering team.'
const report: AnalysisResponse = {
  created_at: '2026-09-09T12:00:00Z',
  persisted: false,
  is_owner: false,
  result: {
    resume_score: 72, ats_score: 68, experience_match: 70, overall_match: 69,
    interview_probability: 64, interview_risk: 'Medium', referral_ready: false,
    referral_recommendation: 'Not Yet', referral_reason: 'Review the role requirements.',
    strengths: ['Python'], missing_skills: [], missing_projects: [], bullet_improvements: [],
    resume_additions: [], roadmap: [], interview_questions: [], summary: 'Readiness review.',
  },
}

function Destination() {
  const location = useLocation()
  return <div data-testid="destination" data-has-state={Boolean(location.state)}>{location.pathname}</div>
}

function renderForm(initialResumeId?: string) {
  return render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<AnalyzeForm initialResumeId={initialResumeId} />} />
        <Route path="/review" element={<Destination />} />
        <Route path="/report/:id" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  )
}

function chooseResume(name = 'resume.txt'): File {
  const file = new File(['Synthetic candidate with experience building Python APIs.'], name, { type: 'text/plain' })
  fireEvent.change(screen.getByLabelText('Your resume'), { target: { files: [file] } })
  return file
}

function fillForm(): File {
  const file = chooseResume()
  fireEvent.change(screen.getByLabelText('Job description'), { target: { value: jobDescription } })
  return file
}

function pendingAnalysis() {
  let resolve!: (value: AnalysisResponse) => void
  let reject!: (error: Error) => void
  const promise = new Promise<AnalysisResponse>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  mocks.analyze.mockReturnValueOnce(promise)
  return { promise, resolve, reject }
}

beforeEach(() => {
  sessionStorage.clear()
  mocks.authLoading = false
  mocks.getManualResumes.mockReset().mockResolvedValue([])
  mocks.analyze.mockReset()
  mocks.clearTransientReview.mockReset()
  mocks.saveTransientReview.mockReset().mockReturnValue(true)
})

afterEach(() => vi.useRealTimers())

describe('AnalyzeForm', () => {
  it('associates visible labels with each native input', () => {
    renderForm()

    expect(screen.getByLabelText('Your resume')).toHaveAttribute('type', 'file')
    expect(screen.getByLabelText('Your resume')).toHaveAttribute('accept', '.pdf,.docx,.txt,.md')
    expect(screen.getByLabelText('Job description')).toHaveAttribute('id', 'job-description-text')
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toHaveAccessibleDescription('Add a resume and job description to continue.')
  })

  it('updates the associated job-description field when the input method changes', () => {
    renderForm()

    fireEvent.click(screen.getByRole('button', { name: 'Job link' }))

    expect(screen.getByRole('button', { name: 'Job link' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Job description')).toHaveAttribute('id', 'job-description-url')
  })

  it('explains which input is missing instead of repeating the initial prompt', () => {
    renderForm()
    chooseResume()
    const submit = screen.getByRole('button', { name: 'Analyze my readiness →' })
    expect(submit).toHaveAccessibleDescription('Paste the full job description to continue.')

    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: jobDescription } })
    expect(submit).toBeEnabled()
    expect(submit).toHaveAccessibleDescription(`resume.txt · ${jobDescription}`)
  })

  it('asks for a resume when the job description is already present', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: jobDescription } })
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toHaveAccessibleDescription('Choose a resume file to continue.')
  })

  it('rejects unsupported picker uploads immediately and recovers with a valid replacement', () => {
    renderForm()
    chooseResume('resume.exe')

    expect(screen.getByRole('alert')).toHaveTextContent('Choose a PDF, DOCX, TXT, or MD resume.')
    expect(screen.getByLabelText('Your resume')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', { name: 'Choose resume file' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Choose resume file' })).toHaveAccessibleDescription(/Choose a PDF, DOCX, TXT, or MD resume/)
    expect(screen.queryByText('resume.exe')).not.toBeInTheDocument()
    expect(mocks.analyze).not.toHaveBeenCalled()

    chooseResume('resume.PDF')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('resume.PDF')).toBeInTheDocument()
    expect(screen.getByLabelText('Your resume')).toHaveAttribute('aria-invalid', 'false')
  })

  it.each([
    { name: 'resume.exe', size: 100, message: 'Choose a PDF, DOCX, TXT, or MD resume.' },
    { name: 'resume.txt', size: 0, message: 'This resume file is empty. Choose a file with resume content.' },
    { name: 'resume.pdf', size: MAX_RESUME_BYTES + 1, message: 'Resume files must be 10 MB or smaller.' },
  ])('validates a dropped $name of $size bytes before submitting', ({ name, size, message }) => {
    renderForm()
    const file = new File(['Resume content'], name)
    Object.defineProperty(file, 'size', { value: size })
    fireEvent.drop(screen.getByRole('button', { name: 'Choose resume file' }), { dataTransfer: { files: [file] } })

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toBeDisabled()
    expect(mocks.analyze).not.toHaveBeenCalled()
  })

  it('accepts a supported dropped file at the exact size limit', () => {
    renderForm()
    const file = new File(['Resume content'], 'resume.DOCX')
    Object.defineProperty(file, 'size', { value: MAX_RESUME_BYTES })
    fireEvent.drop(screen.getByRole('button', { name: 'Choose resume file' }), { dataTransfer: { files: [file] } })

    expect(screen.getByText('resume.DOCX')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: jobDescription } })
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toBeEnabled()
  })

  it('does not silently choose one file from a multiple-file drop', () => {
    renderForm()
    fireEvent.drop(screen.getByRole('button', { name: 'Choose resume file' }), {
      dataTransfer: { files: [new File(['First'], 'first.txt'), new File(['Second'], 'second.txt')] },
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Choose one resume file at a time.')
    expect(screen.queryByText('first.txt')).not.toBeInTheDocument()
  })

  it('preserves the selected resume when the replacement picker is cancelled', () => {
    renderForm()
    fillForm()
    fireEvent.change(screen.getByLabelText('Your resume'), { target: { files: [] } })
    expect(screen.getByText('resume.txt')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toBeEnabled()
  })

  it('matches the API minimum of 30 trimmed characters and validates after blur', () => {
    renderForm()
    chooseResume()
    const input = screen.getByLabelText('Job description')
    const submit = screen.getByRole('button', { name: 'Analyze my readiness →' })
    fireEvent.change(input, { target: { value: `  ${'a'.repeat(29)}  ` } })
    expect(submit).toBeDisabled()
    expect(input).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    fireEvent.blur(input)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/Paste at least 30 characters/)
    fireEvent.change(input, { target: { value: `  ${'a'.repeat(30)}  ` } })
    expect(submit).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('counts Unicode code points consistently with the analysis API', () => {
    renderForm()
    chooseResume()
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: '\u{1F4BC}'.repeat(15) } })
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toBeDisabled()
  })

  it.each(['careers.example.com/job/123', 'ftp://example.com/job/123', 'https://', 'https://[broken'])('rejects invalid job link %s', (url) => {
    renderForm()
    chooseResume()
    fireEvent.click(screen.getByRole('button', { name: 'Job link' }))
    const input = screen.getByLabelText('Job description')
    fireEvent.change(input, { target: { value: url } })
    fireEvent.blur(input)

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a complete job link starting with http:// or https://.')
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toBeDisabled()
    fireEvent.submit(screen.getByRole('form', { name: 'Resume readiness analysis' }))
    expect(mocks.analyze).not.toHaveBeenCalled()
  })

  it('preserves each input mode and sends only the active, trimmed job link', async () => {
    mocks.analyze.mockResolvedValue(report)
    renderForm()
    const file = fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Job link' }))
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: '  https://careers.example.com/job/123  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Paste text' }))
    expect(screen.getByLabelText('Job description')).toHaveValue(jobDescription)
    fireEvent.click(screen.getByRole('button', { name: 'Job link' }))
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))

    await waitFor(() => expect(mocks.analyze).toHaveBeenCalledWith({
      resume: file, jdText: undefined, jdUrl: 'https://careers.example.com/job/123',
    }))
    expect(await screen.findByTestId('destination')).toHaveTextContent('/review')
  })

  it('explains account checking and does not bypass it on direct form submission', () => {
    mocks.authLoading = true
    const view = renderForm()
    fillForm()
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toHaveAccessibleDescription('Checking your account before starting the analysis...')
    fireEvent.submit(screen.getByRole('form', { name: 'Resume readiness analysis' }))
    expect(mocks.analyze).not.toHaveBeenCalled()
    view.unmount()
  })

  it('guards submission even when disabled controls are bypassed', () => {
    renderForm()
    const form = screen.getByRole('form', { name: 'Resume readiness analysis' })
    fireEvent.submit(form)
    expect(screen.getByRole('alert')).toHaveTextContent('Please upload your resume first.')
    chooseResume()
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'Too short' } })
    fireEvent.submit(form)
    expect(screen.getByLabelText('Job description')).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent('Paste at least 30 characters')
    expect(mocks.analyze).not.toHaveBeenCalled()
  })

  it('announces pending work, locks the inputs, and prevents duplicate analysis requests', async () => {
    const pending = pendingAnalysis()
    renderForm()
    const originalFile = fillForm()
    const form = screen.getByRole('form', { name: 'Resume readiness analysis' })
    fireEvent.submit(form)
    fireEvent.submit(form)

    expect(mocks.analyze).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status', { name: 'Analysis progress' })).toHaveTextContent('Preparing your readiness review')
    expect(screen.getByRole('button', { name: 'Analyzing...' })).toHaveAccessibleDescription(/Keep this page open/)
    expect(screen.getByLabelText('Your resume')).toBeDisabled()
    expect(screen.getByLabelText('Job description')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Job link' })).toBeDisabled()
    fireEvent.drop(screen.getByRole('button', { name: 'Replace resume file' }), {
      dataTransfer: { files: [new File(['Different resume'], 'different.txt')] },
    })
    expect(screen.getByText('resume.txt')).toBeInTheDocument()
    expect(screen.queryByText('different.txt')).not.toBeInTheDocument()
    expect(mocks.analyze).toHaveBeenCalledWith({ resume: originalFile, jdText: jobDescription, jdUrl: undefined })
    await act(async () => pending.resolve(report))
  })

  it('reports a longer wait without advancing invented stages', async () => {
    vi.useFakeTimers()
    const pending = pendingAnalysis()
    renderForm()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))
    const progress = screen.getByRole('status', { name: 'Analysis progress' })
    act(() => vi.advanceTimersByTime(16_000))
    expect(progress).toHaveTextContent('Preparing your readiness review')
    expect(progress).not.toHaveTextContent(/Step|%/)
    act(() => vi.advanceTimersByTime(4_000))
    expect(progress).toHaveTextContent('Still waiting for your report')

    await act(async () => pending.resolve(report))
  })

  it('retains both inputs after failure and supports an explicit successful retry', async () => {
    mocks.analyze.mockRejectedValueOnce(new Error('Could not analyze this resume right now. Please try again.')).mockResolvedValueOnce(report)
    renderForm()
    const file = fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not analyze this resume right now')
    expect(screen.getByRole('alert')).toHaveTextContent('Your resume selection and job description are still here')
    expect(screen.getByText('resume.txt')).toBeInTheDocument()
    expect(screen.getByLabelText('Job description')).toHaveValue(jobDescription)
    expect(screen.getByLabelText('Job description')).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Try analysis again' }))

    expect(await screen.findByTestId('destination')).toHaveTextContent('/review')
    expect(mocks.analyze).toHaveBeenCalledTimes(2)
    expect(mocks.analyze).toHaveBeenLastCalledWith({ resume: file, jdText: jobDescription, jdUrl: undefined })
  })

  it('resets the longer-wait state when retrying and cleans up the timer after success', async () => {
    vi.useFakeTimers()
    const first = pendingAnalysis()
    renderForm()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))
    act(() => vi.advanceTimersByTime(20_000))
    expect(screen.getByRole('status', { name: 'Analysis progress' })).toHaveTextContent('Still waiting for your report')
    await act(async () => first.reject(new Error('Please try again.')))

    const second = pendingAnalysis()
    fireEvent.click(screen.getByRole('button', { name: 'Try analysis again' }))
    expect(screen.getByRole('status', { name: 'Analysis progress' })).toHaveTextContent('Preparing your readiness review')
    expect(screen.getByRole('status', { name: 'Analysis progress' })).not.toHaveTextContent('Still waiting')
    await act(async () => second.resolve(report))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cleans up all progress and delayed feedback timers when leaving the form', () => {
    vi.useFakeTimers()
    pendingAnalysis()
    const view = renderForm()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('clears obsolete request errors when the user changes an input', async () => {
    mocks.analyze.mockRejectedValue(new Error('Analysis temporarily unavailable.'))
    renderForm()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))
    await screen.findByRole('alert')
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: `${jobDescription} Own services.` } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toBeEnabled()
  })

  it.each([
    { response: report, destination: '/review', saved: true },
    { response: { ...report, id: 'private-report-1', persisted: true, is_owner: true }, destination: '/report/private-report-1', saved: false },
  ])('preserves report routing and retention for $destination', async ({ response, destination, saved }) => {
    mocks.analyze.mockResolvedValue(response)
    renderForm()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))

    expect(await screen.findByTestId('destination')).toHaveTextContent(destination)
    if (saved) {
      expect(mocks.saveTransientReview).toHaveBeenCalledWith(response)
      expect(mocks.clearTransientReview).not.toHaveBeenCalled()
    } else {
      expect(getAnalysisJdContext('user-1', 'report', response.id)?.jdText).toBe(jobDescription)
      expect(screen.getByTestId('destination')).toHaveAttribute('data-has-state', 'false')
      expect(mocks.clearTransientReview).toHaveBeenCalledOnce()
      expect(mocks.saveTransientReview).not.toHaveBeenCalled()
    }
  })

  it('auto-switches to Paste text with extracted company/role hints and clipboard paste when a job link fails (#95)', async () => {
    mocks.analyze
      .mockRejectedValueOnce(new Error('This job page requires a login or blocks automated access. Paste the job description text instead.'))
      .mockResolvedValueOnce(report)

    const readText = vi.fn().mockResolvedValue(jobDescription)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText },
    })

    renderForm()
    const file = new File(['Jane Doe resume'], 'resume.txt', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText('Your resume'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Job link' }))
    fireEvent.change(screen.getByLabelText('Job description'), {
      target: { value: 'https://www.linkedin.com/jobs/view/senior-backend-engineer-at-stripe-4012345678/' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))

    // Automatically transitions to Paste text with board, company, and role metadata
    const banner = await screen.findByRole('alert', { name: 'Job link switched to paste text' })
    expect(banner).toHaveTextContent('LinkedIn requires login or blocks automated reading.')
    expect(banner).toHaveTextContent('Stripe')
    expect(banner).toHaveTextContent('Senior Backend Engineer')
    expect(screen.getByRole('button', { name: 'Paste text' })).toHaveAttribute('aria-pressed', 'true')

    // 1-click clipboard paste fills the job description and submits with extracted company/role
    fireEvent.click(screen.getByRole('button', { name: 'Paste from clipboard' }))
    await waitFor(() => expect(screen.getByLabelText('Job description')).toHaveValue(jobDescription))

    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))
    expect(await screen.findByTestId('destination')).toHaveTextContent('/review')
    expect(mocks.analyze).toHaveBeenLastCalledWith({
      resume: file,
      jdText: jobDescription,
      jdUrl: undefined,
      company: 'Stripe',
      role: 'Senior Backend Engineer',
    })
  })

  it('uses the selected workspace draft by ID and retains the draft and job on retry', async () => {
    mocks.getManualResumes.mockResolvedValue([{ id: 'draft-1', display_name: 'Platform resume' }])
    mocks.analyze.mockRejectedValueOnce(new Error('Please try again.')).mockResolvedValueOnce(report)
    renderForm('draft-1')
    const select = await screen.findByRole('combobox', { name: 'Your resume' })
    await waitFor(() => expect(select).toHaveValue('draft-1'))
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: jobDescription } })
    const submit = screen.getByRole('button', { name: /Analyze my readiness/ })
    expect(submit).toHaveAccessibleDescription(`Platform resume · ${jobDescription}`)
    fireEvent.click(submit)
    await screen.findByRole('alert')
    expect(select).toHaveValue('draft-1')
    fireEvent.click(screen.getByRole('button', { name: 'Try analysis again' }))
    expect(await screen.findByTestId('destination')).toHaveTextContent('/review')
    expect(mocks.analyze.mock.calls.map(call => call[0])).toEqual(Array(2).fill({ resumeId: 'draft-1', jdText: jobDescription }))
  })

  it('requires an explicit replacement if a linked draft is missing', async () => {
    mocks.getManualResumes.mockResolvedValue([{ id: 'other', display_name: 'Other resume' }])
    renderForm('removed-draft')
    await screen.findByText(/This resume is unavailable/)
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: jobDescription } })
    expect(screen.getByRole('button', { name: /Analyze my readiness/ })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Your resume'), { target: { value: 'other' } })
    expect(screen.getByRole('button', { name: /Analyze my readiness/ })).toBeEnabled()
  })

  it('loads a sample resume + JD preset in one click and supports pasted resume text', async () => {
    mocks.analyze.mockResolvedValue(report)
    renderForm()

    fireEvent.click(screen.getByRole('button', { name: /Try a sample resume \+ JD/i }))
    expect(screen.getByText('sample-backend-resume.txt')).toBeInTheDocument()
    expect((screen.getByLabelText('Job description') as HTMLTextAreaElement).value).toContain('Backend Software Engineer')
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toBeEnabled()

    // Switch to Paste resume mode and submit pasted text cleanly as a File payload
    fireEvent.click(screen.getByRole('button', { name: 'Paste resume' }))
    fireEvent.change(screen.getByLabelText('Your resume'), {
      target: { value: 'Arjun Mehta - Backend Engineer with FastAPI, Redis, and PostgreSQL experience.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze my readiness →' }))

    await waitFor(() => expect(mocks.analyze).toHaveBeenCalledTimes(1))
    const callArg = mocks.analyze.mock.calls[0][0]
    expect(callArg.resume).toBeInstanceOf(File)
    expect(callArg.resume.name).toBe('pasted-resume.txt')
    expect(await screen.findByTestId('destination')).toHaveTextContent('/review')
  })
})