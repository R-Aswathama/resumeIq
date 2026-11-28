import { saveAnalysisJdContext } from '../analysisJdStorage'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CoverLetterPage from './CoverLetterPage'

const mocks = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getManualResume: vi.fn(),
  getResumeDocument: vi.fn(),
  importManualResume: vi.fn(),
  generateCoverLetter: vi.fn(),
  generateReportCoverLetter: vi.fn(),
  signIn: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: { id: 'user-1', display_name: 'Jane Doe' } as { id: string; display_name?: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    cover_letter_available: true,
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
  generateReportCoverLetter: mocks.generateReportCoverLetter,
}))

function renderPage(initialEntry = '/cover-letter') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/cover-letter" element={<CoverLetterPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const mockDoc = {
  contact: { full_name: 'Jane Doe', email: 'jane@example.com' },
  experiences: [{ company: 'Acme', role: 'Developer', bullets: ['Built things'] }],
}

describe('CoverLetterPage', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.clearAllMocks()
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', display_name: 'Software Engineer Resume', updated_at: '2026-09-20T00:00:00Z' },
      { id: 'resume-2', display_name: 'Backend Lead Resume', updated_at: '2026-09-19T00:00:00Z' },
    ])
    mocks.getManualResume.mockResolvedValue({
      resume_id: 'resume-1',
      document: mockDoc,
    })
    mocks.getResumeDocument.mockResolvedValue({
      resume_id: 'report-resume-1',
      document: mockDoc,
    })
    mocks.generateCoverLetter.mockResolvedValue({
      body: 'Dear Hiring Manager,\n\nI am thrilled to apply for this role.\n\nSincerely,\nJane Doe',
    })
    mocks.generateReportCoverLetter.mockResolvedValue({
      body: 'Dear Hiring Manager,\n\nI am thrilled to apply for this role.\n\nSincerely,\nJane Doe',
    })
  })

  it('prompts signed-out visitors to sign in', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in to write a cover letter' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/cover-letter')
  })

  it('renders saved resumes in a scrollable container and selects the first one by default', async () => {
    renderPage()

    expect(await screen.findByText('Software Engineer Resume')).toBeInTheDocument()
    expect(screen.getByText('Backend Lead Resume')).toBeInTheDocument()
    const container = screen.getByLabelText('Saved resumes')
    expect(container).toHaveClass('overflow-y-auto')
    expect(container).toHaveClass('max-h-72')
    expect(screen.getByRole('heading', { name: 'Generate a job-tailored cover letter' })).toBeInTheDocument()
  })

  it('generates a cover letter using an existing saved resume and job URL', async () => {
    renderPage()

    await screen.findByText('Software Engineer Resume')
    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345')
    fireEvent.change(jobUrlInput, { target: { value: 'https://careers.example.com/job/dev-123' } })

    const generateBtn = screen.getByRole('button', { name: /Generate Cover Letter/ })
    expect(generateBtn).not.toBeDisabled()
    fireEvent.click(generateBtn)

    expect(await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })).toBeInTheDocument()
    expect(screen.getByText(/I am thrilled to apply for this role/)).toBeInTheDocument()
    expect(mocks.generateCoverLetter).toHaveBeenCalledWith('resume-1', mockDoc, expect.objectContaining({
      jdUrl: 'https://careers.example.com/job/dev-123',
      tone: 'formal',
      length: 'medium',
    }))
  })

  it('allows uploading a new resume file to generate a cover letter', async () => {
    mocks.importManualResume.mockResolvedValue({
      resume_id: 'uploaded-resume-99',
      document: mockDoc,
    })

    renderPage()
    await screen.findByText('Software Engineer Resume')

    // Switch to upload tab
    fireEvent.click(screen.getByRole('button', { name: 'Upload new' }))

    const file = new File(['mock content'], 'my-resume.pdf', { type: 'application/pdf' })
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(fileInput, { target: { files: [file] } })

    expect(screen.getByText(/Ready: my-resume\.pdf/)).toBeInTheDocument()

    // Enter job URL
    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345')
    fireEvent.change(jobUrlInput, { target: { value: 'https://company.com/jobs/1' } })

    fireEvent.click(screen.getByRole('button', { name: /Generate Cover Letter/ }))

    expect(await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })).toBeInTheDocument()
    expect(mocks.importManualResume).toHaveBeenCalledWith(file)
    expect(mocks.generateCoverLetter).toHaveBeenCalledWith('uploaded-resume-99', mockDoc, expect.anything())
  })

  it('allows copying to clipboard and downloading the generated cover letter without save button', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText: writeTextMock } })

    renderPage()
    await screen.findByText('Software Engineer Resume')

    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345')
    fireEvent.change(jobUrlInput, { target: { value: 'https://company.com/jobs/1' } })
    fireEvent.click(screen.getByRole('button', { name: /Generate Cover Letter/ }))

    await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })

    // Verify "Save to resume" button is not present
    expect(screen.queryByRole('button', { name: /Save to resume/ })).not.toBeInTheDocument()

    // Verify format export options are available
    expect(screen.getByTitle('Download PDF (.pdf)')).toBeInTheDocument()
    expect(screen.getByTitle('Download Word Document (.docx)')).toBeInTheDocument()
    expect(screen.getByTitle('Download Text (.txt)')).toBeInTheDocument()
    expect(screen.getByTitle('Download Markdown (.md)')).toBeInTheDocument()

    // Copy action
    const copyBtn = screen.getByRole('button', { name: /Copy text/ })
    fireEvent.click(copyBtn)
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('I am thrilled to apply for this role'))

    // Shows copied feedback
    expect(await screen.findByText('Copied to clipboard')).toBeInTheDocument()
  })

  it('loads report resume, displays context banner, and pre-fills target role, company, and JD from report URL parameters', async () => {
    renderPage(
      '/cover-letter?reportId=rep-123&targetRole=Backend%20Engineer&targetCompany=Acme%20Corp&jdUrl=https%3A%2F%2Fcareers.acme.com%2Fjob%2F456',
    )

    // Verify context banner
    expect(await screen.findByText(/Tailoring cover letter for/)).toBeInTheDocument()
    expect(screen.getByText('Backend Engineer')).toBeInTheDocument()
    expect(screen.getByText('Acme Corp')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to report →' })).toHaveAttribute('href', '/report/rep-123')
    expect(screen.getByRole('link', { name: /Recruiter outreach kit/ })).toHaveAttribute(
      'href',
      '/outreach?reportId=rep-123',
    )

    // Verify getResumeDocument called with reportId
    expect(mocks.getResumeDocument).toHaveBeenCalledWith('rep-123')

    // Verify "From report" source mode is rendered and active
    const fromReportTab = await screen.findByRole('button', { name: 'From report' })
    expect(fromReportTab).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText("Jane Doe's resume")).toBeInTheDocument()
    expect(screen.getByText('Aligned to Backend Engineer at Acme Corp')).toBeInTheDocument()

    // Verify JD URL was pre-filled
    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345') as HTMLInputElement
    expect(jobUrlInput.value).toBe('https://careers.acme.com/job/456')

    // Generate cover letter using report resume
    const generateBtn = screen.getByRole('button', { name: /Generate Cover Letter/ })
    expect(generateBtn).not.toBeDisabled()
    fireEvent.click(generateBtn)

    expect(await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })).toBeInTheDocument()
    expect(mocks.generateReportCoverLetter).toHaveBeenCalledWith(
      'rep-123',
      mockDoc,
      expect.objectContaining({
        jdUrl: 'https://careers.acme.com/job/456',
      }),
    )
  })

  it('enables generation and generates cover letter when report has no resume document (source_required)', async () => {
    mocks.getResumeDocument.mockResolvedValue({
      status: 'source_required',
      resume_id: null,
      document: null,
    })

    renderPage(
      '/cover-letter?reportId=rep-guest-1&targetRole=Financial%20Analyst%20Intern&targetCompany=Microsoft&jdUrl=https%3A%2F%2Fapply.careers.microsoft.com%2Fcareers%2Fjob%2F1',
    )

    // Context banner
    expect(await screen.findByText(/Tailoring cover letter for/)).toBeInTheDocument()
    expect(screen.getByText('Financial Analyst Intern')).toBeInTheDocument()
    expect(screen.getByText('Microsoft')).toBeInTheDocument()

    // Resume selection
    const fromReportTab = await screen.findByRole('button', { name: 'From report' })
    expect(fromReportTab).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Analyzed report resume')).toBeInTheDocument()
    expect(screen.getByText('Aligned to Financial Analyst Intern at Microsoft')).toBeInTheDocument()

    // Generate button should NOT be disabled even though document is null
    const generateBtn = screen.getByRole('button', { name: /Generate Cover Letter/ })
    expect(generateBtn).not.toBeDisabled()

    fireEvent.click(generateBtn)

    expect(await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })).toBeInTheDocument()
    expect(mocks.generateReportCoverLetter).toHaveBeenCalledWith(
      'rep-guest-1',
      null,
      expect.objectContaining({
        jdUrl: 'https://apply.careers.microsoft.com/careers/job/1',
        tone: 'formal',
        length: 'medium',
      }),
    )
  })

  it('opens an older report with only its own job description', async () => {
    saveAnalysisJdContext('user-1', 'report', 'older', { jdText: 'Earlier vacancy' })
    saveAnalysisJdContext('user-1', 'report', 'newer', { jdText: 'Later vacancy' })
    saveAnalysisJdContext('another-user', 'report', 'older', { jdText: 'Private vacancy' })
    renderPage('/cover-letter?reportId=older')
    expect(await screen.findByPlaceholderText(/Paste the full job description/i)).toHaveValue('Earlier vacancy')
  })

  it('removes legacy job text before sending a signed-out visitor to login', async () => {
    auth.user = null
    renderPage('/cover-letter?reportId=r1&jdText=Private')
    fireEvent.click(await screen.findByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/cover-letter?reportId=r1')
  })

  it('loads pre-filled JD text from query params and automatically selects text mode', async () => {
    const sampleJdText = 'We are looking for a Senior Python Developer with experience in FastAPI and PostgreSQL.'
    renderPage(
      `/cover-letter?reportId=rep-456&role=Lead%20Architect&jdText=${encodeURIComponent(sampleJdText)}`,
    )

    expect(await screen.findByText(/Tailoring cover letter for/)).toBeInTheDocument()
    expect(screen.getByText('Lead Architect')).toBeInTheDocument()

    // Job mode should be set to 'text'
    const jdTextArea = screen.getByPlaceholderText(/Paste the full job description/i) as HTMLTextAreaElement
    expect(jdTextArea.value).toBe(sampleJdText)
  })

  it('preserves search params when prompting signed-out visitors to sign in', () => {
    auth.user = null
    renderPage('/cover-letter?reportId=rep-789&targetRole=Frontend%20Dev')

    expect(screen.getByRole('heading', { name: 'Sign in to write a cover letter' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/cover-letter?reportId=rep-789&targetRole=Frontend%20Dev')
  })

  it('handles report resume load failure by falling back to existing resumes', async () => {
    mocks.getResumeDocument.mockRejectedValue(new Error('Report resume not found'))

    renderPage('/cover-letter?reportId=rep-nonexistent')

    // Should fall back to existing resumes
    expect(await screen.findByText('Software Engineer Resume')).toBeInTheDocument()
    const existingTab = screen.getByRole('button', { name: /Saved/ })
    expect(existingTab).toHaveAttribute('aria-pressed', 'true')
  })

  it('displays the Career Vault story badge when returned from generation', async () => {
    mocks.generateCoverLetter.mockResolvedValue({
      body: 'Dear Hiring Manager,\n\nI am thrilled to apply for this role.\n\nSincerely,\nJane Doe',
      vault_story_used: 'Engineered Kafka streaming pipeline sustaining 2.4M peak QPS with 0 downtime',
    })

    renderPage()
    await screen.findByText('Software Engineer Resume')
    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345')
    fireEvent.change(jobUrlInput, { target: { value: 'https://careers.example.com/job/backend-456' } })

    const generateBtn = screen.getByRole('button', { name: /Generate Cover Letter/ })
    fireEvent.click(generateBtn)

    expect(await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })).toBeInTheDocument()
    expect(screen.getByText(/Enhanced with Career Vault Story:/)).toBeInTheDocument()
    expect(screen.getByText(/"Engineered Kafka streaming pipeline sustaining 2.4M peak QPS with 0 downtime"/)).toBeInTheDocument()
    expect(mocks.generateCoverLetter).toHaveBeenCalledWith('resume-1', mockDoc, expect.objectContaining({
      useVault: true,
    }))
  })

  it('allows toggling off Career Vault inclusion', async () => {
    renderPage()
    await screen.findByText('Software Engineer Resume')
    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345')
    fireEvent.change(jobUrlInput, { target: { value: 'https://careers.example.com/job/backend-456' } })

    const vaultCheckbox = screen.getByLabelText(/Weave Career Vault war stories/)
    expect(vaultCheckbox).toBeChecked()
    fireEvent.click(vaultCheckbox)
    expect(vaultCheckbox).not.toBeChecked()

    const generateBtn = screen.getByRole('button', { name: /Generate Cover Letter/ })
    fireEvent.click(generateBtn)

    expect(await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })).toBeInTheDocument()
    expect(mocks.generateCoverLetter).toHaveBeenCalledWith('resume-1', mockDoc, expect.objectContaining({
      useVault: false,
    }))
  })
})
