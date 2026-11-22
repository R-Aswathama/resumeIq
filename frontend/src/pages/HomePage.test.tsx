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
  importVaultDocument: vi.fn(),
  updateCareerVault: vi.fn(),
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
    api.importVaultDocument.mockResolvedValue({
      extracted_text: '## Acme Cloud\n- Reduced API latency by 45% across 2M daily queries.',
      filename: 'old-resume.pdf',
      character_count: 66,
      word_count: 12,
    })
    api.updateCareerVault.mockImplementation(async (raw: string) => ({
      raw_content: raw,
      updated_at: '2026-11-22T12:00:00Z',
    }))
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
    expect(screen.getByRole('link', { name: /Build a Resume/ })).toHaveAttribute('href', '/resume-editor/guest')
    expect(screen.getByRole('link', { name: /Analyze Resume/ })).toHaveAttribute('href', '/analyze')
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

  it('shows the idle Career Vault Brain dock and waiting floating pods when Vault is empty', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Welcome back, Jane' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Career Vault' })).toBeInTheDocument()
    expect(screen.getByText('Brain Idle · 0 Memories Loaded')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Drop PDF or DOCX here/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Populate Career Vault/ })).toBeInTheDocument()
    expect(screen.getByText('Waiting for Vault metrics')).toBeInTheDocument()
    expect(screen.getByText('Waiting for skill history')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Analyze a job' })).toHaveAttribute('href', '/analyze')
    expect(screen.getByRole('link', { name: 'New resume' })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.queryByRole('heading', { name: 'Your resume toolkit' })).not.toBeInTheDocument()
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalledOnce())
  })

  it('imports a dropped PDF file straight into Career Vault Brain and activates floating pods', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    const fileInput = await screen.findByLabelText('Import resume file into Career Vault')
    const pdfFile = new File(['dummy pdf bytes'], 'old-resume.pdf', { type: 'application/pdf' })
    fireEvent.change(fileInput, { target: { files: [pdfFile] } })

    await waitFor(() => expect(api.importVaultDocument).toHaveBeenCalledWith(pdfFile))
    await waitFor(() => expect(api.updateCareerVault).toHaveBeenCalledOnce())
    expect(await screen.findByText(/AI Brain Active · 13 words · 1 section/)).toBeInTheDocument()
    expect(screen.getByText('Receives real bullet metrics')).toBeInTheDocument()
    expect(screen.getByText('Receives hidden skill proof')).toBeInTheDocument()
    expect(screen.getByText(/Imported "old-resume\.pdf"/)).toBeInTheDocument()
  })

  it('activates synaptic transmission bar on hovering floating pods and opens Career Vault modal', async () => {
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

    expect(await screen.findByRole('heading', { name: 'Welcome back, Rahul' })).toBeInTheDocument()
    expect(screen.getByText(/AI Brain Active · 38 words · 2 sections/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+1 Metric' })).toBeInTheDocument()
    expect(screen.getByText('Vault Brain → Build Resume')).toBeInTheDocument()
    expect(screen.getByText(/Streams metrics from Acme Cloud, Backend Engineer, Infrastructure Migrations/)).toBeInTheDocument()

    const reportPod = screen.getByRole('link', { name: /Job Fit Report/ })
    fireEvent.mouseEnter(reportPod)
    expect(screen.getByText('Vault Brain → Job Fit Report')).toBeInTheDocument()
    expect(screen.getByText(/Scans all 2 Vault memories against job requirements/)).toBeInTheDocument()

    const coverPod = screen.getByRole('link', { name: /Cover Letter/ })
    fireEvent.focus(coverPod)
    expect(screen.getByText('Vault Brain → Cover Letter')).toBeInTheDocument()
    expect(coverPod).toHaveAttribute('href', '/cover-letter')
    expect(screen.getByText('Receives quantified stories')).toBeInTheDocument()

    const outreachPod = screen.getByRole('link', { name: /Recruiter Outreach/ })
    fireEvent.mouseEnter(outreachPod)
    expect(screen.getByText('Vault Brain → Recruiter Outreach')).toBeInTheDocument()
    expect(screen.getByText('Receives strongest hook')).toBeInTheDocument()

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

  it('shows navigating state when clicking Analyze a job for signed-in user', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    const analyzeLink = await screen.findByRole('link', { name: 'Analyze a job' })
    fireEvent.click(analyzeLink)

    expect(screen.getByText('Opening Analyzer...')).toBeInTheDocument()
    expect(analyzeLink).toHaveAttribute('aria-busy', 'true')
  })
})
