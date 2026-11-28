import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HomePage from './HomePage'

const auth = vi.hoisted(() => ({
  user: null as { id: string; display_name?: string | null } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
    cover_letter_available: false,
  },
}))
const api = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getOwnedReports: vi.fn(),
  getCareerVault: vi.fn(),
  appendVaultDocument: vi.fn(),
  scanVaultWeakMetrics: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../components/AnalyzeForm', () => ({ default: () => <div>Analyze form</div> }))
vi.mock('../api/client', () => api)

function renderPage() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
}

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getManualResumes.mockResolvedValue([])
    api.getOwnedReports.mockResolvedValue([])
    api.getCareerVault.mockResolvedValue({ raw_content: '', updated_at: null })
    api.appendVaultDocument.mockResolvedValue({
      raw_content: '## Acme Cloud\n- Reduced API latency by 45% across 2M daily queries.',
      already_imported: false,
      updated_at: '2026-11-22T12:00:00Z',
    })
    api.scanVaultWeakMetrics.mockResolvedValue({
      weak_bullets: [],
      total_bullets_scanned: 0,
      quantified_count: 0,
      summary: 'No weak bullets found.',
    })
    auth.user = null
    auth.status.resume_editor_available = true
    auth.status.cover_letter_available = false
  })

  it('shows signed-out visitors the guest resume builder', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Get past the ATS. Land the interview.' })).toBeInTheDocument()
    const buildLink = screen.getByRole('link', { name: /Build a Resume/ })
    const analyzeLink = screen.getByRole('link', { name: /Analyze Resume/ })
    expect(buildLink).toHaveAttribute('href', '/resume-editor/guest')
    expect(buildLink).not.toHaveTextContent('Sign in')
    expect(analyzeLink).toHaveAttribute('href', '/analyze')
    expect(analyzeLink).toHaveTextContent('Sign in')
    expect(screen.getByRole('link', { name: /Write Cover Letter/ })).toHaveAttribute('href', '/cover-letter')
    expect(screen.getByRole('link', { name: /Recruiter Outreach/ })).toHaveAttribute('href', '/outreach')
  })

  it('keeps the signed-out homepage focused on its primary action pillars', () => {
    auth.user = null
    renderPage()

    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: /Review a resume/ })).not.toBeInTheDocument()
  })

  it('shows liquid shimmer loading state when clicking guest build resume action', () => {
    auth.user = null
    renderPage()

    const buildLink = screen.getByRole('link', { name: /Build a Resume/ })
    expect(screen.getByText('Start Building')).toBeInTheDocument()

    fireEvent.click(buildLink)

    expect(screen.getByText('Opening Resume Builder...')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(buildLink).toHaveAttribute('aria-busy', 'true')
    expect(buildLink).toHaveClass('pointer-events-none')
  })

  it('shows the empty Career Vault pedestal dock when Vault is empty without duplicating toolkit', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(await screen.findByText(/Welcome back, Jane · Career Vault Empty/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'One Career Vault, powering every tool.' })).toBeInTheDocument()
    expect(screen.getByText('Your saved work history and verified numbers flow directly into the tools below.')).toBeInTheDocument()
    expect(screen.getByText('Career Vault Empty · Feed Brain Once')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Drop PDF \/ DOCX here/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Feed Career Vault/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Build ATS-ready 1-page PDFs/ })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.getByRole('link', { name: /Resume Analysis/ })).toHaveAttribute('href', '/analyze')
    expect(screen.queryByText(/Vault Brain →/)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Your resume toolkit' })).not.toBeInTheDocument()
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalledOnce())
  })

  it('offers a retry when Vault notes cannot be loaded and restores the saved notes', async () => {
    auth.user = { id: 'user-1' }
    api.getCareerVault.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({
      raw_content: 'Existing career notes', updated_at: null,
    })
    renderPage()
    const retry = await screen.findByRole('button', { name: 'Retry loading Vault' })
    expect(screen.queryByText(/Career Vault Empty/)).toBeNull()
    expect(screen.queryByLabelText('Import resume file into Career Vault')).toBeNull()
    fireEvent.click(retry)
    expect(await screen.findByText(/Career Vault · 3 words/)).toBeInTheDocument()
  })

  it('imports a dropped PDF file into Career Vault and activates the pedestal Brain dock', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    const fileInput = await screen.findByLabelText('Import resume file into Career Vault')
    const pdfFile = new File(['dummy pdf bytes'], 'old-resume.pdf', { type: 'application/pdf' })
    fireEvent.change(fileInput, { target: { files: [pdfFile] } })

    await waitFor(() => expect(api.appendVaultDocument).toHaveBeenCalledWith(pdfFile))
    expect(await screen.findByText(/Career Vault · 13 words · 1 section/)).toBeInTheDocument()
    expect(screen.getByText(/Welcome back, Jane · Career Vault AI Active/)).toBeInTheDocument()
    expect(screen.getByText(/Imported "old-resume\.pdf"/)).toBeInTheDocument()
  })

  it('explains a repeated import even when the user has since cleared the notes', async () => {
    auth.user = { id: 'user-1' }
    api.appendVaultDocument.mockResolvedValueOnce({ raw_content: '', updated_at: null, already_imported: true })
    renderPage()
    const input = await screen.findByLabelText('Import resume file into Career Vault')
    fireEvent.change(input, { target: { files: [new File(['file'], 'resume.pdf', { type: 'application/pdf' })] } })
    expect(await screen.findByText(/"resume.pdf" was already imported/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Feed Career Vault' })).toBeInTheDocument()
  })

  it('highlights active floating pods on hover/focus without rendering the Vault Brain signal bar and opens Career Vault modal', async () => {
    auth.user = { id: 'user-1', display_name: 'Rahul Sharma' }
    auth.status.cover_letter_available = true
    api.getCareerVault.mockResolvedValue({
      raw_content: [
        '## Acme Cloud, Backend Engineer',
        '- Built Redis caching layer cutting p99 latency by 45% across 2M daily queries.',
        '- Reduced annual cloud infrastructure spend by $110k.',
        '## Infrastructure Migrations',
        '- Led database migration for core reporting pipeline.',
      ].join('\n'),
      updated_at: '2026-11-22T10:00:00Z',
    })

    renderPage()

    expect(await screen.findByText(/Welcome back, Rahul · Career Vault AI Active/)).toBeInTheDocument()
    expect(screen.getByText(/Career Vault · 38 words · 2 sections/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+1 Metric' })).toBeInTheDocument()
    expect(screen.queryByText(/Vault Brain →/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Streams metrics from/)).not.toBeInTheDocument()

    const editorPod = screen.getByRole('link', { name: /Resume Builder/ })
    const analysisPod = screen.getByRole('link', { name: /Resume Analysis/ })
    const coverPod = screen.getByRole('link', { name: /Cover Letter/ })
    const outreachPod = screen.getByRole('link', { name: /Recruiter Outreach/ })

    expect(editorPod).toHaveAttribute('data-active', 'true')
    fireEvent.mouseEnter(analysisPod)
    expect(analysisPod).toHaveAttribute('data-active', 'true')
    expect(editorPod).toHaveAttribute('data-active', 'false')

    fireEvent.focus(coverPod)
    expect(coverPod).toHaveAttribute('data-active', 'true')
    expect(coverPod).toHaveAttribute('href', '/cover-letter')

    fireEvent.mouseEnter(outreachPod)
    expect(outreachPod).toHaveAttribute('data-active', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Open Career Vault' }))
    expect(await screen.findByText(/Career Vault: Master History & Brag Sheet/)).toBeInTheDocument()
  })

  it('renders visual paper resume thumbnails and circular SVG score rings for recent job checks', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Doe', display_name: 'Java backend projects', updated_at: '2026-08-01T00:00:00Z' },
      { id: 'resume-2', full_name: 'Jane Doe', display_name: 'React frontend projects', updated_at: '2026-08-01T00:00:00Z' },
    ])
    api.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-08-01T00:00:00Z',
        candidate_name: 'Jane Doe',
        target_role: 'Backend Engineer',
        target_company: 'Stripe',
        overall_match: 82,
      },
      {
        id: 'report-2',
        created_at: '2026-08-01T00:00:00Z',
        candidate_name: 'Jane Doe',
        target_role: 'Critical Environment Technician',
        target_company: 'Microsoft',
        overall_match: 22,
      },
    ])

    renderPage()

    expect(await screen.findByRole('heading', { name: 'Java backend projects' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'React frontend projects' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Java backend projects/ })).toHaveAttribute('href', '/resume/resume-1')
    expect(screen.getByRole('link', { name: /React frontend projects/ })).toHaveAttribute('href', '/resume/resume-2')
    expect(screen.getByRole('link', { name: /Create tailored draft/ })).toHaveAttribute('href', '/resume-editor/new')

    expect(screen.getByText('82% match')).toBeInTheDocument()
    expect(screen.getByText('22% match')).toBeInTheDocument()
    expect(screen.getByText('82')).toHaveClass('text-emerald-700')
    expect(screen.getByText('22')).toHaveClass('text-rose-700')

    expect(screen.getByRole('link', { name: 'Report for Backend Engineer' })).toHaveAttribute('href', '/report/report-1')
    expect(screen.getByRole('link', { name: 'Fix gaps for Backend Engineer' })).toHaveAttribute('href', '/report/report-1/resume')
    expect(screen.getByRole('link', { name: 'Fix gaps for Critical Environment Technician' })).toHaveAttribute('href', '/report/report-2/resume')
  })

  it('shows a recoverable workspace error', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockRejectedValueOnce(new Error('Workspace unavailable.'))

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Workspace unavailable.')
    api.getManualResumes.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.getManualResumes).toHaveBeenCalledTimes(2))
  })

  it('shows navigating state when clicking Resume Analysis pod for signed-in user', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    const analyzePod = await screen.findByRole('link', { name: /Resume Analysis/ })
    fireEvent.click(analyzePod)

    expect(screen.getByText('Opening Analyzer...')).toBeInTheDocument()
    expect(analyzePod).toHaveAttribute('aria-busy', 'true')
  })
})
