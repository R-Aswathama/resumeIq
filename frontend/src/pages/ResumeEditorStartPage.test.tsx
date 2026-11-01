import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeEditorStartPage from './ResumeEditorStartPage'

const mocks = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getOwnedReports: vi.fn(),
  renameManualResume: vi.fn(),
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
  getCareerVault: vi.fn().mockResolvedValue({
    id: 'vault-1',
    user_id: 'user-1',
    raw_content: 'Saved vault metrics',
    updated_at: null,
  }),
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

    const vaultBtn = screen.getByRole('button', { name: /Career Vault/ })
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

  it('links directly to /analyze from top action and quick action panels', async () => {
    auth.user = { id: 'user-1' }
    renderPage()

    expect(screen.getByRole('link', { name: /Analyze for a job/ })).toHaveAttribute('href', '/analyze')
    expect(screen.getByRole('link', { name: /Analyze Job Link/ })).toHaveAttribute('href', '/analyze')
  })
})
