import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import WritingStudioLayout from './WritingStudioLayout'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveAnalysisJdContext } from '../analysisJdStorage'
import CoverLetterPage from './CoverLetterPage'
import OutreachPage from './OutreachPage'

const mocks = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getManualResume: vi.fn(),
  getResumeDocument: vi.fn(),
  importManualResume: vi.fn(),
  generateCoverLetter: vi.fn(),
  generateOutreach: vi.fn(),
  generateReportOutreach: vi.fn(),
  signIn: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: { id: 'user-1', display_name: 'Rahul Sharma' } as { id: string; display_name?: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
  },
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../api/client', () => ({
  getManualResumes: mocks.getManualResumes,
  getManualResume: mocks.getManualResume,
  getResumeDocument: mocks.getResumeDocument,
  importManualResume: mocks.importManualResume,
  generateCoverLetter: mocks.generateCoverLetter,
  generateOutreach: mocks.generateOutreach,
  generateReportOutreach: mocks.generateReportOutreach,
}))

function renderPage(initialEntry = '/outreach') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<WritingStudioLayout />}>
          <Route path="/cover-letter" element={<CoverLetterPage />} />
          <Route path="/outreach" element={<OutreachPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const mockDoc = {
  contact: { full_name: 'Rahul Sharma', email: 'rahul@example.com' },
  experiences: [{ company: 'Acme', role: 'Developer', bullets: ['Built things'] }],
}

const mockKit = {
  linkedin_connection_note: 'Hi [Name], noticed your team at Acme is hiring for Backend Engineer. I recently built high-throughput APIs. Just applied and would love to connect!',
  linkedin_inmail: 'Hi [Name], noticed you lead the backend team at Acme. Would love a 5-minute chat.',
  email_subject: 'Application follow-up: Backend Engineer - Rahul Sharma',
  cold_email_body: 'Hi [Name], I recently applied for Backend Engineer at Acme. Resume attached. Open to a 5-min call?',
  follow_up_email_body: 'Hi [Name], following up on my application. Would love to know if my background fits.',
  search_query_linkedin: 'site:linkedin.com/in "Acme" recruiter "Backend Engineer"',
  vault_story_used: 'Built 2.4M QPS Kafka pipeline',
}

describe('OutreachPage', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.clearAllMocks()
    auth.user = { id: 'user-1', display_name: 'Rahul Sharma' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', display_name: 'Backend Engineer Resume', updated_at: '2026-09-20T00:00:00Z' },
    ])
    mocks.getManualResume.mockResolvedValue({
      id: 'resume-1',
      display_name: 'Backend Engineer Resume',
      document: mockDoc,
    })
    mocks.generateOutreach.mockResolvedValue(mockKit)
  })

  it('prompts signed-out visitors to sign in', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in for recruiter outreach' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/outreach')
  })

  it('renders the header and form controls correctly when signed in', async () => {
    renderPage()

    expect(screen.getByRole('navigation', { name: 'Studio navigation' })).toBeInTheDocument()
    expect(screen.getByText(/Write recruiter outreach/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Resume and job' })).toBeInTheDocument()
    expect(screen.getByLabelText('Job posting URL')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Message options'))
    const recipient = screen.getByRole('combobox', { name: 'Recipient' })
    expect(recipient).toHaveValue('recruiter')
    fireEvent.change(recipient, { target: { value: 'hiring_manager' } })
    expect(recipient).toHaveValue('hiring_manager')
  })

  it('generates and displays outreach kit with live personalization and character counter', async () => {
    renderPage()

    expect(await screen.findByRole('option', { name: /Backend Engineer Resume/ })).toBeInTheDocument()

    // Fill in job URL
    fireEvent.change(screen.getByLabelText('Job posting URL'), {
      target: { value: 'https://jobs.lever.co/acme/backend' },
    })

    // Click generate
    fireEvent.click(screen.getByRole('button', { name: /Generate messages/i }))

    // Expect API call
    await waitFor(() => {
      expect(mocks.generateOutreach).toHaveBeenCalledWith(
        'resume-1',
        mockDoc,
        expect.objectContaining({
          jdUrl: 'https://jobs.lever.co/acme/backend',
          recipientRole: 'recruiter',
          useVault: true,
        }),
      )
    })

    // Output should display LinkedIn connection note
    await waitFor(() => {
      expect(screen.getByText(/LinkedIn Connection Request Note/i)).toBeInTheDocument()
    })

    // Check character count indicator
    expect(screen.getByText(/chars/i)).toBeInTheDocument()

    // Preview should display target persona
    expect(screen.getByText(/To: In-House Recruiter/i)).toBeInTheDocument()
    expect(screen.getByText(/Hi \[Name\], noticed your team at Acme/i)).toBeInTheDocument()

    // Switch to Cold Email tab
    fireEvent.click(screen.getByRole('button', { name: /Cold Email/i }))
    expect(screen.getByText(/Subject:/i)).toBeInTheDocument()
    expect(screen.getByText(/Application follow-up: Backend Engineer/i)).toBeInTheDocument()
    expect(screen.getByText(/Open draft in Gmail/i)).toBeInTheDocument()
    expect(screen.getByText(/Copy Full Email/i)).toBeInTheDocument()

    // Switch to Day 4 Follow-Up tab
    fireEvent.click(screen.getByRole('button', { name: /Day 4 Follow-Up/i }))
    expect(screen.getByText(/Send 3-5 days after initial note/i)).toBeInTheDocument()

    // Verify Career Vault story badge is rendered
    expect(screen.getByText(/Built 2.4M QPS Kafka pipeline/i)).toBeInTheDocument()
  })

  it('carries a changed resume and job between studios and restores edited output', async () => {
    mocks.getManualResumes.mockResolvedValue([
      { id: 'first', display_name: 'First draft' },
      { id: 'second', display_name: 'Second draft' },
    ])
    saveAnalysisJdContext('user-1', 'resume', 'first', { jdText: 'Private first job', targetRole: 'First role' })
    mocks.generateCoverLetter.mockResolvedValue({ body: 'Example letter' })
    renderPage('/outreach?resumeId=first')

    expect(await screen.findByLabelText('Job description')).toHaveValue('Private first job')
    fireEvent.change(screen.getByLabelText('Change source'), { target: { value: 'resume:second' } })
    expect(screen.getByLabelText('Job posting URL')).toHaveValue('')
    expect(screen.queryByText('First role')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Paste text' }))
    const job = 'Build and maintain billing infrastructure for the platform team.'
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: job } })
    fireEvent.click(screen.getByRole('button', { name: /Generate messages/i }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('LinkedIn connection note'), { target: { value: 'An edited note.' } })

    const switchToLetter = screen.getByRole('link', { name: /Cover letter/ })
    expect(switchToLetter).toHaveAttribute('href', '/cover-letter?resumeId=second')
    fireEvent.click(switchToLetter)
    expect(screen.getByLabelText('Job description')).toHaveValue(job)
    fireEvent.click(screen.getByRole('button', { name: /Generate cover letter/ }))
    await screen.findByText('Example letter')
    expect(mocks.generateCoverLetter).toHaveBeenCalledWith('second', mockDoc, expect.objectContaining({ jdText: job }))
    fireEvent.click(screen.getByRole('link', { name: /Recruiter outreach/ }))
    expect(await screen.findByText('An edited note.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: /Cover letter/ }))
    expect(screen.getByText('Example letter')).toBeInTheDocument()
    expect(mocks.getManualResumes).toHaveBeenCalledTimes(1)
    expect(mocks.generateOutreach).toHaveBeenCalledTimes(1)
    expect(mocks.generateCoverLetter).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'A different vacancy' } })
    expect(screen.queryByText('Example letter')).not.toBeInTheDocument()
  })

  it('keeps the uploaded source across studios and selects the full email if clipboard access fails', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) } })
    mocks.importManualResume.mockResolvedValue({ resume_id: 'imported', document: mockDoc })
    mocks.generateCoverLetter.mockResolvedValue({ body: 'Letter from upload' })
    renderPage('/cover-letter?source=upload')
    fireEvent.change(screen.getByLabelText('Job posting URL'), { target: { value: 'https://example.com/job' } })
    const file = new File(['Example'], 'draft.txt')
    fireEvent.change(screen.getByLabelText('Upload resume'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: /Generate cover letter/ }))
    await screen.findByText('Letter from upload')
    fireEvent.click(screen.getByRole('button', { name: /Copy text/ }))
    expect(await screen.findByLabelText('Copy the selected text manually')).toHaveValue('Letter from upload')
    fireEvent.click(screen.getByRole('link', { name: /Recruiter outreach/ }))
    expect(screen.getByText('draft.txt')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Generate messages/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Cold Email/i }))
    fireEvent.click(screen.getByRole('button', { name: /Copy Full Email/i }))
    const fallback: HTMLTextAreaElement = await screen.findByLabelText('Copy the selected text manually')
    expect(fallback).toHaveValue(mockKit.email_subject + '\n\n' + mockKit.cold_email_body)
    expect(fallback).toHaveFocus()
    expect(fallback.selectionEnd - fallback.selectionStart).toBe(fallback.value.length)
    expect(screen.queryByText('Copied Full Email')).not.toBeInTheDocument()
    expect(mocks.importManualResume).toHaveBeenCalledTimes(1)
  })

  it('asks for a job on direct entry even when the default resume has an earlier job', async () => {
    saveAnalysisJdContext('user-1', 'resume', 'resume-1', { jdText: 'Earlier private vacancy' })
    renderPage()
    await screen.findByRole('option', { name: /Backend Engineer Resume/ })
    expect(screen.getByLabelText('Job posting URL')).toHaveValue('')
    expect(screen.getByText(/Add a job link or paste the description/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Generate messages/ })).toBeDisabled()
  })

  it('renders smart LinkedIn search helper button', () => {
    renderPage()

    const searchLink = screen.getByRole('link', { name: /Find on LinkedIn/i })
    expect(searchLink).toBeInTheDocument()
    expect(searchLink).toHaveAttribute('href', expect.stringContaining('linkedin.com/search'))
  })
})
