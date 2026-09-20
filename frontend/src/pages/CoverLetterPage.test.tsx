import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CoverLetterPage from './CoverLetterPage'

const mocks = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getManualResume: vi.fn(),
  importManualResume: vi.fn(),
  generateCoverLetter: vi.fn(),
  saveCoverLetter: vi.fn(),
  renameManualResume: vi.fn(),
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
  importManualResume: mocks.importManualResume,
  generateCoverLetter: mocks.generateCoverLetter,
  saveCoverLetter: mocks.saveCoverLetter,
  renameManualResume: mocks.renameManualResume,
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cover-letter']}>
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
    mocks.generateCoverLetter.mockResolvedValue({
      body: 'Dear Hiring Manager,\n\nI am thrilled to apply for this role.\n\nSincerely,\nJane Doe',
    })
    mocks.renameManualResume.mockResolvedValue({
      id: 'resume-1',
      display_name: 'Software Engineer - Acme Lead',
      updated_at: '2026-09-20T12:00:00Z',
    })
  })

  it('prompts signed-out visitors to sign in', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in to write a cover letter' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/cover-letter')
  })

  it('renders saved resumes and selects the first one by default', async () => {
    renderPage()

    expect(await screen.findByText('Software Engineer Resume')).toBeInTheDocument()
    expect(screen.getByText('Backend Lead Resume')).toBeInTheDocument()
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

  it('allows copying, renaming, and saving the generated cover letter', async () => {
    mocks.saveCoverLetter.mockResolvedValue({ body: 'Saved body' })
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText: writeTextMock } })

    renderPage()
    await screen.findByText('Software Engineer Resume')

    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345')
    fireEvent.change(jobUrlInput, { target: { value: 'https://company.com/jobs/1' } })
    fireEvent.click(screen.getByRole('button', { name: /Generate Cover Letter/ }))

    await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })

    // Copy action
    fireEvent.click(screen.getByRole('button', { name: /Copy/ }))
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('I am thrilled to apply for this role'))

    // Click Save to resume opens the rename modal
    fireEvent.click(screen.getByRole('button', { name: /Save to resume/ }))
    expect(await screen.findByRole('heading', { name: 'Save to Resume' })).toBeInTheDocument()

    const nameInput = screen.getByLabelText('Resume Name') as HTMLInputElement
    expect(nameInput.value).toBe('Software Engineer Resume')

    // Change the name to a custom descriptive name
    fireEvent.change(nameInput, { target: { value: 'Software Engineer - Acme Lead' } })

    // Submit the save modal
    fireEvent.click(screen.getByRole('button', { name: /Save cover letter/ }))

    await waitFor(() => {
      expect(mocks.saveCoverLetter).toHaveBeenCalledWith('resume-1', expect.stringContaining('I am thrilled to apply'))
      expect(mocks.renameManualResume).toHaveBeenCalledWith('resume-1', 'Software Engineer - Acme Lead')
    })

    // Modal closes
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Save to Resume' })).not.toBeInTheDocument()
    })

    // The resume list should reflect the updated name
    expect(await screen.findByText('Software Engineer - Acme Lead')).toBeInTheDocument()
  })

  it('allows cancelling the save modal without saving', async () => {
    renderPage()
    await screen.findByText('Software Engineer Resume')

    const jobUrlInput = screen.getByPlaceholderText('https://careers.company.com/job/12345')
    fireEvent.change(jobUrlInput, { target: { value: 'https://company.com/jobs/1' } })
    fireEvent.click(screen.getByRole('button', { name: /Generate Cover Letter/ }))

    await screen.findByRole('heading', { name: 'Your Tailored Cover Letter' })

    fireEvent.click(screen.getByRole('button', { name: /Save to resume/ }))
    expect(await screen.findByRole('heading', { name: 'Save to Resume' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('heading', { name: 'Save to Resume' })).not.toBeInTheDocument()
    expect(mocks.saveCoverLetter).not.toHaveBeenCalled()
    expect(mocks.renameManualResume).not.toHaveBeenCalled()
  })
})
