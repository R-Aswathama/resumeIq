import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeEditorStartPage from './ResumeEditorStartPage'

const mocks = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getOwnedReports: vi.fn(),
  renameManualResume: vi.fn(),
  getManualResume: vi.fn(),
  createManualResume: vi.fn(),
  downloadManualResumePdf: vi.fn(),
  getCareerVault: vi.fn(),
  signIn: vi.fn(),
}))
const auth = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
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
  getManualResumes: mocks.getManualResumes,
  getOwnedReports: mocks.getOwnedReports,
  renameManualResume: mocks.renameManualResume,
  getManualResume: mocks.getManualResume,
  createManualResume: mocks.createManualResume,
  downloadManualResumePdf: mocks.downloadManualResumePdf,
  getCareerVault: mocks.getCareerVault,
}))

function renderPage() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<ResumeEditorStartPage />} />
        <Route path="/resume-editor/new" element={<div>New resume methods</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getManualResumes.mockResolvedValue([])
  mocks.getOwnedReports.mockResolvedValue([])
  mocks.getCareerVault.mockResolvedValue({
    id: 'vault-1',
    user_id: 'user-1',
    raw_content: 'Saved vault metrics',
    updated_at: null,
  })
})

describe('ResumeEditorStartPage', () => {
  it('lists owned reports with direct editor actions', async () => {
    auth.user = { id: 'user-1' }
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Backend Engineer',
        target_company: 'Example Corp',
        overall_match: 82,
      },
    ])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'My resumes' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create new resume' })).toHaveAttribute('href', '/resume-editor/new')
    expect(await screen.findByText('Backend Engineer')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Improve resume' })).toHaveAttribute('href', '/report/report-1/resume')
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/report/report-1')
  })

  it('opens the dedicated new resume flow from the primary action', async () => {
    auth.user = { id: 'user-1' }
    renderPage()

    fireEvent.click(await screen.findByRole('link', { name: 'Create new resume' }))
    expect(await screen.findByText('New resume methods')).toBeInTheDocument()
  })

  it('lists saved manual resumes separately from report-backed resumes', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Candidate', display_name: 'Backend portfolio resume', updated_at: '2026-07-19T00:00:00Z' },
    ])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Your resumes' })).toBeInTheDocument()
    expect(screen.getByText('Backend portfolio resume')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue editing' })).toHaveAttribute('href', '/resume/resume-1')
  })

  it('renames a saved resume without changing its editing link', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Candidate', display_name: "Jane Candidate's resume", updated_at: '2026-07-19T00:00:00Z' },
    ])
    mocks.renameManualResume.mockResolvedValue({ id: 'resume-1', display_name: 'Java backend projects', updated_at: '2026-07-20T00:00:00Z' })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('Resume name'), { target: { value: 'Java backend projects' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }))

    await waitFor(() => expect(mocks.renameManualResume).toHaveBeenCalledWith('resume-1', 'Java backend projects'))
    expect(await screen.findByText('Java backend projects')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue editing' })).toHaveAttribute('href', '/resume/resume-1')
  })

  it.each(['success', 'failure'])('locks rename controls while saving and unlocks them after %s', async (outcome) => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Candidate', display_name: 'Backend projects', updated_at: '2026-07-19T00:00:00Z' },
      { id: 'resume-2', full_name: 'Jane Candidate', display_name: 'Frontend projects', updated_at: '2026-07-19T00:00:00Z' },
    ])
    const updated = { id: 'resume-1', display_name: 'Java backend projects', updated_at: '2026-07-20T00:00:00Z' }
    let finishRename!: () => void
    mocks.renameManualResume.mockImplementationOnce(() => new Promise<typeof updated>((resolve, reject) => {
      finishRename = () => {
        if (outcome === 'success') resolve(updated)
        else reject(new Error('Rename unavailable.'))
      }
    }))
    renderPage()

    fireEvent.click((await screen.findAllByRole('button', { name: 'Rename' }))[0])
    fireEvent.change(screen.getByLabelText('Resume name'), { target: { value: 'Java backend projects' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }))

    expect(screen.getByLabelText('Resume name')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    const otherRename = screen.getByRole('button', { name: 'Rename' })
    expect(otherRename).toBeDisabled()
    fireEvent.click(otherRename)
    expect(screen.getByLabelText('Resume name')).toHaveAttribute('id', 'resume-name-resume-1')
    expect(screen.getByLabelText('Resume name')).toHaveValue('Java backend projects')
    expect(mocks.renameManualResume).toHaveBeenCalledExactlyOnceWith('resume-1', 'Java backend projects')

    await act(async () => { finishRename() })

    if (outcome === 'success') {
      expect(await screen.findByText('Java backend projects')).toBeInTheDocument()
      expect(screen.queryByLabelText('Resume name')).not.toBeInTheDocument()
    } else {
      expect(await screen.findByRole('alert')).toHaveTextContent('Rename unavailable.')
      expect(screen.getByLabelText('Resume name')).toHaveValue('Java backend projects')
      expect(screen.getByLabelText('Resume name')).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Save name' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    }
    expect(otherRename).toBeEnabled()
    fireEvent.click(otherRename)
    expect(screen.getByLabelText('Resume name')).toHaveValue('Frontend projects')
    expect(screen.getByLabelText('Resume name')).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('offers secure sign-in when opened without an account', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in to improve your resume' })).toBeInTheDocument()
    expect(screen.getByText(/conventional single-column template/)).toBeInTheDocument()
    screen.getByRole('button', { name: 'Continue to sign in' }).click()
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor')
  })

  it('retries after saved work fails to load', async () => {
    auth.user = { id: 'user-1' }
    mocks.getOwnedReports.mockRejectedValueOnce(new Error('Saved work unavailable.'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Saved work unavailable.')
    expect(screen.getByRole('link', { name: 'Create new resume' })).toBeInTheDocument()
    mocks.getOwnedReports.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(mocks.getOwnedReports).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('opens Career Vault modal when dashboard Career Vault button is clicked', async () => {
    auth.user = { id: 'user-1' }
    renderPage()

    const vaultBtn = screen.getByRole('button', { name: 'Career Vault' })
    expect(vaultBtn).toBeInTheDocument()

    fireEvent.click(vaultBtn)
    expect(await screen.findByText(/Career Vault: Master History & Brag Sheet/)).toBeInTheDocument()

    const closeBtn = screen.getAllByRole('button', { name: 'Close' })[0]
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByText(/Career Vault: Master History & Brag Sheet/)).not.toBeInTheDocument()
    })
  })

  it('honors ?view=reports query parameter by filtering to reports view', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'resume-1',
        name: 'General Software Engineer',
        created_at: '2026-07-19T00:00:00Z',
        updated_at: '2026-07-20T00:00:00Z',
      },
    ])
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Backend Engineer',
        score: 82,
        ats_category: 'ready',
        target_company: 'Northwind Traders',
      },
    ])

    render(
      <MemoryRouter initialEntries={['/?view=reports']}>
        <Routes>
          <Route path="/" element={<ResumeEditorStartPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Backend Engineer')).toBeInTheDocument()
    expect(screen.queryByText('General Software Engineer')).not.toBeInTheDocument()
  })

  it('links directly to /analyze from the dashboard header', async () => {
    auth.user = { id: 'user-1' }
    renderPage()

    expect(await screen.findByRole('link', { name: 'Analyze for a job' })).toHaveAttribute('href', '/analyze')
  })

  it('opens quick preview slide-over drawer when eye button is clicked', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Rahul Sharma', display_name: 'Lead Developer Resume', updated_at: '2026-07-19T00:00:00Z' },
    ])
    mocks.getManualResume.mockResolvedValue({
      status: 'ready',
      resume_id: 'resume-1',
      template_version: '1',
      version: 1,
      display_name: 'Lead Developer Resume',
      document: {
        schema_version: '1',
        contact: { full_name: 'Rahul Sharma', email: 'rahul@example.com', links: [] },
        summary: 'Experienced distributed systems engineer.',
        experience: [
          {
            id: 'exp-1',
            title: 'Staff Software Engineer',
            organization: 'Acme Systems',
            bullets: [{ id: 'b-1', text: 'Architected real-time streaming pipeline processing 100k events/sec.' }],
          },
        ],
        skills: [{ id: 's-1', label: 'Backend', skills: ['Go', 'TypeScript', 'Kubernetes'] }],
        education: [],
        projects: [],
        achievements: [],
        section_order: [],
      },
      proposals: [],
      decisions: [],
    })

    renderPage()

    const previewBtn = await screen.findByTitle('Quick preview resume')
    fireEvent.click(previewBtn)

    expect(await screen.findByText('Experienced distributed systems engineer.')).toBeInTheDocument()
    expect(screen.getByText('Architected real-time streaming pipeline processing 100k events/sec.')).toBeInTheDocument()
    expect(screen.getByText('Kubernetes')).toBeInTheDocument()

    // Close preview drawer
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }))
    await waitFor(() => {
      expect(screen.queryByText('Experienced distributed systems engineer.')).not.toBeInTheDocument()
    })
  })

  it('filters dashboard items when a target company pill is clicked', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'res-1', full_name: 'Rahul Sharma', display_name: 'Microsoft Tailored Resume', updated_at: '2026-07-19T00:00:00Z' },
      { id: 'res-2', full_name: 'Rahul Sharma', display_name: 'Amazon Cloud Resume', updated_at: '2026-07-18T00:00:00Z' },
    ])
    mocks.getOwnedReports.mockResolvedValue([
      { id: 'rep-1', created_at: '2026-07-19T00:00:00Z', target_role: 'Azure Architect', target_company: 'Microsoft', overall_match: 91 },
      { id: 'rep-2', created_at: '2026-07-18T00:00:00Z', target_role: 'AWS Specialist', target_company: 'Amazon', overall_match: 78 },
    ])

    renderPage()

    expect(await screen.findByRole('button', { name: 'Microsoft' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Amazon' })).toBeInTheDocument()

    // Click Microsoft pill
    fireEvent.click(screen.getByRole('button', { name: 'Microsoft' }))

    // Microsoft should remain visible, Amazon should be filtered out
    expect(screen.getByText('Microsoft Tailored Resume')).toBeInTheDocument()
    expect(screen.queryByText('Amazon Cloud Resume')).not.toBeInTheDocument()
  })

  it('switches between list and grid views', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'res-1', full_name: 'Rahul Sharma', display_name: 'DevOps Resume', updated_at: '2026-07-19T00:00:00Z' },
    ])

    renderPage()

    expect(await screen.findByText('DevOps Resume')).toBeInTheDocument()

    // Switch to grid view
    fireEvent.click(screen.getByLabelText('Grid view'))
    expect(screen.getByText('DevOps Resume')).toBeInTheDocument()

    // Switch back to list view
    fireEvent.click(screen.getByLabelText('List view'))
    expect(screen.getByText('DevOps Resume')).toBeInTheDocument()
  })

  it('shows honest empty states with no fake 93% score, hardcoded checkmarks, or active vault badge', async () => {
    auth.user = { id: 'user-1' }
    mocks.getCareerVault.mockResolvedValue({
      id: 'vault-1',
      user_id: 'user-1',
      raw_content: '   ',
      updated_at: null,
    })
    renderPage()

    expect(await screen.findByText('No reports yet')).toBeInTheDocument()
    expect(screen.getAllByText('Empty').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('93%')).not.toBeInTheDocument()
    expect(screen.queryByText('High Compatibility')).not.toBeInTheDocument()
    expect(screen.queryByText('Single-column format validated')).not.toBeInTheDocument()
    expect(screen.queryByText('Action verbs & metrics active')).not.toBeInTheDocument()
    expect(screen.queryByText('Career Vault alignment verified')).not.toBeInTheDocument()
    expect(screen.queryByText('Single-column validated')).not.toBeInTheDocument()
    expect(screen.queryByText('Active')).not.toBeInTheDocument()
  })

  it('displays real report match scores and real Career Vault word count without fake ATS Ready badges', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'res-1', full_name: 'Rahul Sharma', display_name: 'Backend Draft', updated_at: '2026-07-19T00:00:00Z' },
    ])
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'rep-real',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Platform Engineer',
        target_company: 'Acme',
        overall_match: 84,
      },
    ])
    mocks.getCareerVault.mockResolvedValue({
      id: 'vault-1',
      user_id: 'user-1',
      raw_content: 'Reduced p99 API latency by 45 percent.',
      updated_at: null,
    })
    renderPage()

    await waitFor(() => expect(screen.getByText('84%')).toBeInTheDocument())
    expect(screen.getByText('84% match')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('7 words')).toBeInTheDocument())
    expect(screen.queryByText('ATS Ready')).not.toBeInTheDocument()
  })
})
