import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeEditorStartPage from './ResumeEditorStartPage'

const mocks = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getOwnedReports: vi.fn(),
  getReport: vi.fn(),
  renameManualResume: vi.fn(),
  updateResumeTags: vi.fn(),
  updateReportTags: vi.fn(),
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
  getReport: mocks.getReport,
  renameManualResume: mocks.renameManualResume,
  updateResumeTags: mocks.updateResumeTags,
  updateReportTags: mocks.updateReportTags,
  getManualResume: mocks.getManualResume,
  createManualResume: mocks.createManualResume,
  downloadManualResumePdf: mocks.downloadManualResumePdf,
  getCareerVault: mocks.getCareerVault,
}))

function renderPage(initialPath = '/', recentOnly = false) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<ResumeEditorStartPage recentOnly={recentOnly} />} />
        <Route path="/resume-editor/new" element={<div>New resume methods</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = { id: 'user-1' }
  mocks.getManualResumes.mockResolvedValue([])
  mocks.getOwnedReports.mockResolvedValue([])
  mocks.getManualResume.mockResolvedValue(null)
  mocks.getReport.mockResolvedValue(null)
  mocks.updateResumeTags.mockImplementation((id: string, tags: string[]) => Promise.resolve({ id, tags }))
  mocks.updateReportTags.mockImplementation((id: string, tags: string[]) => Promise.resolve({ id, tags }))
  mocks.getCareerVault.mockResolvedValue({
    id: 'vault-1',
    user_id: 'user-1',
    raw_content: 'Saved vault metrics',
    updated_at: null,
  })
})

describe('ResumeEditorStartPage', () => {
  it('lists owned reports and shows direct report actions in the inspector', async () => {
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Backend Engineer',
        target_company: 'Example Corp',
        overall_match: 82,
        tags: [],
      },
    ])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Workspace' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create new resume' })).toHaveAttribute('href', '/resume-editor/new')
    await waitFor(() => expect(screen.getAllByText('Backend Engineer').length).toBeGreaterThanOrEqual(1))
    expect(screen.getByRole('link', { name: 'Analyze for a job' })).toHaveAttribute('href', '/analyze')
    expect(screen.getByRole('link', { name: 'Backend Engineer' })).toHaveAttribute('href', '/report/report-1')
    expect(mocks.getReport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Details for Backend Engineer' }))
    expect(await screen.findByRole('link', { name: 'Improve resume' })).toHaveAttribute('href', '/report/report-1/resume')
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/report/report-1')
  })

  it('opens the dedicated new resume flow from the primary action', async () => {
    renderPage()

    fireEvent.click(await screen.findByRole('link', { name: 'Create new resume' }))
    expect(await screen.findByText('New resume methods')).toBeInTheDocument()
  })

  it('lists saved manual resumes and exposes Continue editing in the live inspector', async () => {
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'resume-1',
        full_name: 'Jane Candidate',
        display_name: 'Backend portfolio resume',
        updated_at: '2026-07-19T00:00:00Z',
        tags: [],
      },
    ])
    renderPage()

    expect(await screen.findByRole('link', { name: 'Backend portfolio resume' })).toHaveAttribute('href', '/resume/resume-1')
    expect(mocks.getManualResume).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Details for Backend portfolio resume' }))
    expect(screen.getByRole('link', { name: 'Analyze this saved resume' })).toHaveAttribute('href', '/analyze?resumeId=resume-1')
    expect(screen.getByRole('link', { name: 'Continue editing' })).toHaveAttribute('href', '/resume/resume-1')
  })

  it('renames the selected resume inline without changing its editing link', async () => {
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'resume-1',
        full_name: 'Jane Candidate',
        display_name: "Jane Candidate's resume",
        updated_at: '2026-07-19T00:00:00Z',
        tags: [],
      },
    ])
    mocks.renameManualResume.mockResolvedValue({
      id: 'resume-1',
      display_name: 'Java backend projects',
      updated_at: '2026-07-20T00:00:00Z',
    })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /^Details for / }))
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('Resume name'), { target: { value: 'Java backend projects' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }))

    await waitFor(() => expect(mocks.renameManualResume).toHaveBeenCalledWith('resume-1', 'Java backend projects'))
    await waitFor(() => expect(screen.getAllByText('Java backend projects').length).toBeGreaterThanOrEqual(1))
    expect(screen.getByRole('link', { name: 'Continue editing' })).toHaveAttribute('href', '/resume/resume-1')
  })

  it.each(['success', 'failure'])('locks rename controls while saving and unlocks them after %s', async (outcome) => {
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'resume-1',
        full_name: 'Jane Candidate',
        display_name: 'Backend projects',
        updated_at: '2026-07-19T00:00:00Z',
        tags: [],
      },
    ])
    const updated = {
      id: 'resume-1',
      display_name: 'Java backend projects',
      updated_at: '2026-07-20T00:00:00Z',
    }
    let finishRename!: () => void
    mocks.renameManualResume.mockImplementationOnce(
      () =>
        new Promise<typeof updated>((resolve, reject) => {
          finishRename = () => {
            if (outcome === 'success') resolve(updated)
            else reject(new Error('Rename unavailable.'))
          }
        }),
    )
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /^Details for / }))
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('Resume name'), { target: { value: 'Java backend projects' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }))

    expect(screen.getByLabelText('Resume name')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(mocks.renameManualResume).toHaveBeenCalledExactlyOnceWith('resume-1', 'Java backend projects')

    await act(async () => {
      finishRename()
    })

    if (outcome === 'success') {
      await waitFor(() => expect(screen.getAllByText('Java backend projects').length).toBeGreaterThanOrEqual(1))
      expect(screen.queryByLabelText('Resume name')).not.toBeInTheDocument()
    } else {
      expect(await screen.findByRole('alert')).toHaveTextContent('Rename unavailable.')
      expect(screen.getByLabelText('Resume name')).toHaveValue('Java backend projects')
      expect(screen.getByLabelText('Resume name')).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Save name' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    }
  })

  it('offers secure sign-in when opened without an account', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in to improve your resume' })).toBeInTheDocument()
    expect(screen.getByText(/conventional single-column template/)).toBeInTheDocument()
    screen.getByRole('button', { name: 'Continue to sign in' }).click()
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor')
  })

  it.each([false, true])('keeps drafts usable while reports load, fail and retry (recentOnly=%s)', async recentOnly => {
    let fail!: (error: Error) => void
    let recover!: (rows: unknown[]) => void
    mocks.getOwnedReports
      .mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
      .mockImplementationOnce(() => new Promise(resolve => { recover = resolve }))
    mocks.getManualResumes.mockResolvedValue([{ id: 'draft', display_name: 'Platform draft', updated_at: '2026-07-19' }])
    renderPage('/', recentOnly)

    const draft = await screen.findByRole('link', { name: /Platform draft/ })
    expect(draft).toHaveAttribute('href', '/resume/draft')
    expect(screen.getByText('Loading saved reports…')).toBeVisible()
    await act(() => fail(new Error('Unavailable')))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load saved reports.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry reports' }))
    expect(screen.getByText('Loading saved reports…')).toBeVisible()
    expect(draft).toBeVisible()
    await act(() => recover([{ id: 'report', target_role: 'Platform engineer', created_at: '2026-07-20' }]))
    expect(await screen.findByRole('link', { name: /Platform engineer/ })).toHaveAttribute('href', '/report/report')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(mocks.getOwnedReports).toHaveBeenCalledTimes(2)
    expect(mocks.getManualResumes).toHaveBeenCalledTimes(1)
    expect(mocks.getCareerVault).toHaveBeenCalledTimes(recentOnly ? 0 : 1)
  })

  it('retries resumes independently when both lists fail', async () => {
    mocks.getManualResumes.mockRejectedValueOnce(new Error('Unavailable'))
    mocks.getOwnedReports.mockRejectedValueOnce(new Error('Unavailable'))
    renderPage('/?view=resumes')
    fireEvent.click(await screen.findByRole('button', { name: 'Retry resumes' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry resumes' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Retry reports' })).toBeVisible()
    expect(mocks.getOwnedReports).toHaveBeenCalledTimes(1)
    expect(mocks.getManualResumes).toHaveBeenCalledTimes(2)
    expect(mocks.getCareerVault).toHaveBeenCalledTimes(1)
  })

  it('opens Career Vault modal from the workspace footer shortcut', async () => {
    renderPage()

    const vaultBtn = await screen.findByRole('button', { name: 'Career Vault' })
    fireEvent.click(vaultBtn)
    expect(await screen.findByText(/Career Vault: Master History & Brag Sheet/)).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0])
    await waitFor(() => {
      expect(screen.queryByText(/Career Vault: Master History & Brag Sheet/)).not.toBeInTheDocument()
    })
  })

  it('honors ?view=reports query parameter by filtering to reports', async () => {
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'resume-1',
        full_name: 'Jane',
        display_name: 'General Software Engineer',
        updated_at: '2026-07-20T00:00:00Z',
        tags: [],
      },
    ])
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Backend Engineer',
        target_company: 'Northwind Traders',
        overall_match: 82,
        tags: [],
      },
    ])

    renderPage('/?view=reports')

    await waitFor(() => expect(screen.getAllByText('Backend Engineer').length).toBeGreaterThanOrEqual(1))
    expect(screen.queryByText('General Software Engineer')).not.toBeInTheDocument()
  })

  it('loads the selected resume snapshot directly into the right inspector pane', async () => {
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'resume-1',
        full_name: 'Rahul Sharma',
        display_name: 'Lead Developer Resume',
        updated_at: '2026-07-19T00:00:00Z',
        tags: [],
      },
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

    const details = await screen.findByRole('button', { name: 'Details for Lead Developer Resume' })
    fireEvent.click(details)
    expect(await screen.findByText('Experienced distributed systems engineer.')).toBeInTheDocument()
    expect(screen.getByText('Architected real-time streaming pipeline processing 100k events/sec.')).toBeInTheDocument()
    expect(screen.getByText('Kubernetes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
    expect(details).toHaveFocus()
    expect(screen.queryByText('Kubernetes')).toBeNull()
    fireEvent.click(details)
    expect(screen.getByText('Kubernetes')).toBeInTheDocument()
    expect(mocks.getManualResume).toHaveBeenCalledExactlyOnceWith('resume-1')
  })

  it('allows adding, removing, and filtering by custom workspace tags on resumes and reports', async () => {
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'res-1',
        full_name: 'Rahul Sharma',
        display_name: 'Microsoft Purview Resume',
        updated_at: '2026-07-20T00:00:00Z',
        tags: ['microsoft'],
      },
      {
        id: 'res-2',
        full_name: 'Rahul Sharma',
        display_name: 'Amazon Cloud Resume',
        updated_at: '2026-07-18T00:00:00Z',
        tags: ['amazon'],
      },
    ])
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'rep-1',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Azure Architect',
        target_company: 'Microsoft',
        overall_match: 91,
        tags: ['microsoft'],
      },
    ])

    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Details for Microsoft Purview Resume' }))
    // Add a custom tag to the selected resume
    const tagInput = await screen.findByLabelText('Add tag')
    fireEvent.change(tagInput, { target: { value: '#Applied' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(mocks.updateResumeTags).toHaveBeenCalledWith('res-1', ['microsoft', 'applied']))

    // Filter the whole workspace by the new #applied tag pill in the top bar
    const appliedPills = await screen.findAllByRole('button', { name: '#applied' })
    fireEvent.click(appliedPills[0])

    expect(screen.getAllByText('Microsoft Purview Resume').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('Amazon Cloud Resume')).not.toBeInTheDocument()
    expect(screen.queryByText('Azure Architect')).not.toBeInTheDocument()

    // Remove the tag and confirm persistence call
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag applied' }))
    await waitFor(() => expect(mocks.updateResumeTags).toHaveBeenCalledWith('res-1', ['microsoft']))
  })

  it('lets keyboard users inspect adjacent rows and returns focus to the current row', async () => {
    mocks.getOwnedReports.mockResolvedValue([
      { id: 'r1', target_role: 'Engineer', created_at: '2026-10-10', tags: [] },
      { id: 'r2', target_role: 'Architect', created_at: '2026-10-09', tags: [] },
    ])
    renderPage()
    const first = await screen.findByRole('button', { name: 'Details for Engineer' })
    const second = screen.getByRole('button', { name: 'Details for Architect' })
    fireEvent.click(first)
    const close = screen.getByRole('button', { name: 'Close details' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(close, { key: 'ArrowDown' })
    expect(second).toHaveFocus()
    expect(second).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/report/r2')
    fireEvent.keyDown(second, { key: 'Escape' })
    expect(screen.queryByRole('complementary', { name: 'Selected item details' })).toBeNull()
    expect(second).toHaveFocus()
  })

  it('searches across resumes, reports, companies, and #tags via one unified search bar', async () => {
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'res-1',
        full_name: 'Rahul Sharma',
        display_name: 'Stripe Billing Resume',
        updated_at: '2026-07-19T00:00:00Z',
        tags: ['referral'],
      },
      {
        id: 'res-2',
        full_name: 'Rahul Sharma',
        display_name: 'Amazon Infra Resume',
        updated_at: '2026-07-18T00:00:00Z',
        tags: [],
      },
    ])
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'rep-1',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Payments API Engineer',
        target_company: 'Stripe',
        overall_match: 86,
        tags: ['referral'],
      },
    ])

    renderPage()

    const searchInput = await screen.findByLabelText('Search resumes, reports, companies, or tags')
    fireEvent.change(searchInput, { target: { value: '#referral' } })

    expect(screen.getByText(/2 items \(1 resume, 1 report\)/)).toBeInTheDocument()
    expect(screen.queryByText('Amazon Infra Resume')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(screen.getByText('Amazon Infra Resume')).toBeInTheDocument()
  })

  it('shows honest empty states with no fake scores or hardcoded checkmarks', async () => {
    mocks.getCareerVault.mockResolvedValue({
      id: 'vault-1',
      user_id: 'user-1',
      raw_content: '   ',
      updated_at: null,
    })
    renderPage()

    expect(await screen.findByText('No reports or resumes yet')).toBeInTheDocument()
    expect(screen.getByText('Empty')).toBeInTheDocument()
    expect(screen.queryByText('93%')).not.toBeInTheDocument()
    expect(screen.queryByText('ATS Ready')).not.toBeInTheDocument()
  })

  it('displays real report match scores and real Career Vault word count when data exists', async () => {
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'rep-real',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Platform Engineer',
        target_company: 'Acme',
        overall_match: 84,
        tags: [],
      },
    ])
    mocks.getCareerVault.mockResolvedValue({
      id: 'vault-1',
      user_id: 'user-1',
      raw_content: 'Reduced p99 API latency by 45 percent.',
      updated_at: null,
    })
    renderPage()

    expect(await screen.findByText('84%')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Details for Platform Engineer' }))
    expect(screen.getAllByText('84%').length).toBeGreaterThanOrEqual(2)
    await waitFor(() => expect(screen.getByText('7 words')).toBeInTheDocument())
  })
})
