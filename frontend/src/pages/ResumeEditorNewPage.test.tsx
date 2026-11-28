import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeEditorNewPage from './ResumeEditorNewPage'

const mocks = vi.hoisted(() => ({
  createManualResume: vi.fn(),
  importManualResume: vi.fn(),
  signIn: vi.fn(),
  getCareerVault: vi.fn(),
  generateResumeFromVault: vi.fn(),
}))
const auth = vi.hoisted(() => ({
  user: { id: 'user-1', display_name: 'Jane Candidate' } as { id: string; display_name?: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
  },
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../api/client', () => ({
  createManualResume: mocks.createManualResume,
  importManualResume: mocks.importManualResume,
  getCareerVault: mocks.getCareerVault,
  generateResumeFromVault: mocks.generateResumeFromVault,
}))

function renderPage(path = '/resume-editor/new') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/resume-editor/new" element={<ResumeEditorNewPage />} />
        <Route path="/resume/:id" element={<div>Resume editor</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = { id: 'user-1', display_name: 'Jane Candidate' }
  mocks.getCareerVault.mockResolvedValue({
    raw_content: 'Alex Rivera\nSenior Engineer at Acme Cloud\n- Scaled distributed backend to 20k RPS',
    updated_at: '2026-10-25T12:00:00Z',
  })
})

describe('ResumeEditorNewPage', () => {
  it('creates a scratch resume after the user chooses that method', async () => {
    mocks.createManualResume.mockResolvedValue({ resume_id: 'resume-1' })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: /Start from scratch/ }))
    expect(screen.getByLabelText('Full name')).toHaveValue('Jane Candidate')
    fireEvent.click(screen.getByRole('button', { name: 'Create resume and continue' }))

    await waitFor(() => expect(mocks.createManualResume).toHaveBeenCalledWith('Jane Candidate'))
    expect(await screen.findByText('Resume editor')).toBeInTheDocument()
  })

  it('imports an existing resume and opens it in the same editor', async () => {
    mocks.importManualResume.mockResolvedValue({ resume_id: 'resume-2' })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: /Use an existing resume/ }))
    const source = new File(['Imported Candidate\nSkills: Python'], 'resume.txt', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText('Resume file'), { target: { files: [source] } })
    fireEvent.click(screen.getByRole('button', { name: 'Import and continue' }))

    await waitFor(() => expect(mocks.importManualResume).toHaveBeenCalledWith(source))
    expect(await screen.findByText('Resume editor')).toBeInTheDocument()
  })

  it.each(['', '?start=upload', '?start=vault', '?start=scratch'])('carries the method through sign-in for %s', search => {
    auth.user = null
    renderPage('/resume-editor/new' + search)
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor/new' + search)
  })

  it.each([
    ['upload', 'Upload your current resume'],
    ['vault', 'Synthesize Tailored Resume from Career Vault'],
    ['scratch', 'Start with your name'],
  ])('opens the %s form directly on return and lets the user change methods', async (method, heading) => {
    renderPage('/resume-editor/new?start=' + method)
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Resume starting method' })).toBeNull()
    if (method !== 'vault') expect(mocks.getCareerVault).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Choose another starting method' }))
    expect(screen.getByRole('group', { name: 'Resume starting method' })).toBeVisible()
  })

  it.each([
    { file: new File(['Resume content'], 'resume.exe'), message: 'Choose a PDF, DOCX, TXT, or MD resume.' },
    { file: new File([], 'resume.txt'), message: 'This resume file is empty. Choose a file with resume content.' },
  ])('uses shared validation before importing $file.name', ({ file, message }) => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Use an existing resume/ }))
    fireEvent.change(screen.getByLabelText('Resume file'), { target: { files: [file] } })

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Import and continue' })).toBeDisabled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
  })

  it('synthesizes a tailored resume from Career Vault using a job link', async () => {
    const mockResume = {
      schema_version: '1',
      contact: { full_name: 'Jane Candidate', links: [] },
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Senior Engineer',
          bullets: [{ id: 'b-1', text: 'Scaled backend.' }],
        },
      ],
      education: [],
      skills: [],
      projects: [],
      achievements: [],
      section_order: ['experience'],
    }
    mocks.getCareerVault.mockResolvedValue({ raw_content: '', records: [
      { bullet: 'Reduced p95 latency.', in_resume: true }, { bullet: 'Older work.', in_resume: false },
    ] })
    mocks.generateResumeFromVault.mockResolvedValue({
      resume: mockResume,
      missing_fields: ['phone'],
      matched_competencies: ['Distributed Systems'],
      vault_bullets_used: 1,
    })
    mocks.createManualResume.mockResolvedValue({ resume_id: 'vault-resume-123' })

    renderPage()

    // Default method is 'vault'
    await waitFor(() => expect(mocks.getCareerVault).toHaveBeenCalled())

    const roleInput = screen.getByLabelText(/Target role or title/)
    fireEvent.change(roleInput, { target: { value: 'Staff Platform Engineer' } })

    const urlInput = screen.getByPlaceholderText(/https:\/\/jobs\.lever\.co/)
    fireEvent.change(urlInput, { target: { value: 'https://jobs.lever.co/example/staff-sre' } })

    const generateBtn = screen.getByRole('button', { name: /Generate Tailored Resume/ })
    fireEvent.click(generateBtn)

    await waitFor(() => {
      expect(mocks.generateResumeFromVault).toHaveBeenCalledWith({
        target_role: 'Staff Platform Engineer',
        job_description: null,
        job_url: 'https://jobs.lever.co/example/staff-sre',
        vault_text: null,
      })
      expect(mocks.createManualResume).toHaveBeenCalledWith(undefined, mockResume)
    })

    expect(await screen.findByText('Resume editor')).toBeInTheDocument()
  })

  it('synthesizes a tailored resume from Career Vault using pasted job description', async () => {
    const mockResume = {
      schema_version: '1',
      contact: { full_name: 'Jane Candidate', links: [] },
      experience: [],
      education: [],
      skills: [],
      projects: [],
      achievements: [],
      section_order: [],
    }
    mocks.generateResumeFromVault.mockResolvedValue({
      resume: mockResume,
      missing_fields: [],
      matched_competencies: ['Go'],
      vault_bullets_used: 0,
    })
    mocks.createManualResume.mockResolvedValue({ resume_id: 'vault-resume-456' })

    renderPage()

    await waitFor(() => expect(mocks.getCareerVault).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: /Paste Text/ }))

    const jdTextarea = screen.getByPlaceholderText(/Paste the target job requirements/)
    fireEvent.change(jdTextarea, {
      target: { value: 'Seeking a senior software engineer with strong Go and Kubernetes background.' },
    })

    const generateBtn = screen.getByRole('button', { name: /Generate Tailored Resume/ })
    fireEvent.click(generateBtn)

    await waitFor(() => {
      expect(mocks.generateResumeFromVault).toHaveBeenCalledWith({
        target_role: null,
        job_description: 'Seeking a senior software engineer with strong Go and Kubernetes background.',
        job_url: null,
        vault_text: null,
      })
    })

    expect(await screen.findByText('Resume editor')).toBeInTheDocument()
  })

  it('displays empty Career Vault notice and allows custom career notes', async () => {
    mocks.getCareerVault.mockResolvedValueOnce({
      raw_content: '',
      updated_at: null,
    })

    renderPage()

    expect(await screen.findByText('Career Vault is empty')).toBeInTheDocument()

    // Click toggle to paste notes directly
    fireEvent.click(screen.getByRole('button', { name: 'Paste notes directly' }))

    const customNotes = screen.getByPlaceholderText(/Candidate: Jane Doe/)
    fireEvent.change(customNotes, {
      target: { value: 'Staff Engineer at Acme (2020-2024)\n- Led migration to microservices' },
    })

    const urlInput = screen.getByPlaceholderText(/https:\/\/jobs\.lever\.co/)
    fireEvent.change(urlInput, { target: { value: 'https://careers.example.com/job/1' } })

    mocks.generateResumeFromVault.mockResolvedValue({
      resume: {
        schema_version: '1',
        contact: { full_name: 'Jane Candidate', links: [] },
        experience: [],
        education: [],
        skills: [],
        projects: [],
        achievements: [],
        section_order: [],
      },
      missing_fields: [],
      matched_competencies: [],
      vault_bullets_used: 1,
    })
    mocks.createManualResume.mockResolvedValue({ resume_id: 'vault-resume-789' })

    fireEvent.click(screen.getByRole('button', { name: /Generate Tailored Resume/ }))

    await waitFor(() => {
      expect(mocks.generateResumeFromVault).toHaveBeenCalledWith(
        expect.objectContaining({
          vault_text: 'Staff Engineer at Acme (2020-2024)\n- Led migration to microservices',
          job_url: 'https://careers.example.com/job/1',
        })
      )
    })
  })

  it('opens Career Vault modal when clicking View Vault', async () => {
    renderPage()
    await waitFor(() => expect(mocks.getCareerVault).toHaveBeenCalled())

    const viewVaultBtn = screen.getByRole('button', { name: /View Vault/ })
    fireEvent.click(viewVaultBtn)

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('shows tactile click confirmation, aria-busy, and progress fill bar during synthesis', async () => {
    let resolveGen: (value: any) => void = () => {}
    mocks.generateResumeFromVault.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveGen = resolve
        })
    )

    renderPage()
    await waitFor(() => expect(mocks.getCareerVault).toHaveBeenCalled())

    const urlInput = screen.getByPlaceholderText(/https:\/\/jobs\.lever\.co/)
    fireEvent.change(urlInput, { target: { value: 'https://jobs.lever.co/example/staff-sre' } })

    const generateBtn = screen.getByRole('button', { name: /Generate Tailored Resume/ })
    fireEvent.click(generateBtn)

    // Button should now be aria-busy with cursor-wait and loading indicator
    expect(generateBtn).toHaveAttribute('aria-busy', 'true')
    expect(generateBtn).toBeDisabled()
    expect(await screen.findByRole('progressbar', { name: 'Resume synthesis progress' })).toBeInTheDocument()
    expect(screen.getAllByText(/Matching achievements from your Career Vault/).length).toBeGreaterThanOrEqual(1)

    // Resolve synthesis
    resolveGen({
      resume: {
        schema_version: '1',
        contact: { full_name: 'Jane Candidate', links: [] },
        experience: [],
        education: [],
        skills: [],
        projects: [],
        achievements: [],
        section_order: [],
      },
      missing_fields: [],
      matched_competencies: [],
      vault_bullets_used: 1,
    })

    mocks.createManualResume.mockResolvedValue({ resume_id: 'vault-resume-999' })
    expect(await screen.findByText('Resume editor')).toBeInTheDocument()
  })
})