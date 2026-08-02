import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResumeEditorDocument, StructuredResume } from '../types'
import ResumeEditorPage from './ResumeEditorPage'

const mocks = vi.hoisted(() => ({
  getResumeDocument: vi.fn(),
  saveResumeDocument: vi.fn(),
  previewResumePdf: vi.fn(),
  downloadResumePdf: vi.fn(),
  downloadManualResumePdf: vi.fn(),
  getManualResume: vi.fn(),
  getManualResumeJobGuidance: vi.fn(),
  uploadResumeSource: vi.fn(),
  previewManualResumePdf: vi.fn(),
  saveManualResume: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: { id: 'user-1', email: 'jane@example.com', display_name: 'Jane Doe' },
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
  },
  loading: false,
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => auth,
}))

vi.mock('../api/client', () => mocks)

function document(): StructuredResume {
  return {
    schema_version: '1',
    contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
    summary: 'Software engineer building secure systems.',
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [{ id: 'skills-1', label: 'Languages', skills: ['Python'] }],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
  }
}

function editor(overrides: Partial<ResumeEditorDocument> = {}): ResumeEditorDocument {
  const resume = document()
  return {
    status: 'ready',
    report_id: 'report-1',
    template_version: 'standard-v1',
    version: 1,
    source_data: resume,
    document: resume,
    proposals: [],
    decisions: [],
    ...overrides,
  }
}

function renderPage(path = '/report/report-1/resume') {
  return render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/report/:id/resume" element={<ResumeEditorPage />} />
        <Route path="/resume/:id" element={<ResumeEditorPage />} />
        <Route path="/resume-editor" element={<div>Resume list</div>} />
        <Route path="/report/:id" element={<div>Report page</div>} />
        <Route path="/reports" element={<div>Reports page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:preview'),
    revokeObjectURL: vi.fn(),
  })
  mocks.previewResumePdf.mockResolvedValue({
    blob: new Blob(['%PDF-test'], { type: 'application/pdf' }),
    pageCount: 1,
    warning: null,
  })
  mocks.downloadResumePdf.mockResolvedValue({
    blob: new Blob(['%PDF-test'], { type: 'application/pdf' }),
    pageCount: 1,
    warning: null,
    filename: 'Jane Doe.pdf',
  })
  mocks.previewManualResumePdf.mockResolvedValue({
    blob: new Blob(['%PDF-test'], { type: 'application/pdf' }),
    pageCount: 1,
    warning: null,
  })
  mocks.downloadManualResumePdf.mockResolvedValue({
    blob: new Blob(['%PDF-test'], { type: 'application/pdf' }),
    pageCount: 1,
    warning: null,
    filename: 'Jane Doe.pdf',
  })
})

describe('ResumeEditorPage', () => {
  it('consumes report guidance from tab-scoped storage once', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    window.sessionStorage.setItem('resumeEditor_preloadedGuidance', JSON.stringify({
      ats_score: 82,
      resume_additions: [],
      bullet_improvements: [],
      missing_skills: ['Kubernetes'],
      missing_projects: [],
      strengths: ['Python'],
      target_role: 'Backend Engineer',
      target_company: 'Example Corp',
    }))

    renderPage()

    await waitFor(() => expect(mocks.getResumeDocument).toHaveBeenCalledWith('report-1'))
    await waitFor(() => expect(window.sessionStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull())
    expect(window.localStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull()
  })

  it('requires truthfulness confirmation and saves only after an explicit click', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    mocks.saveResumeDocument.mockImplementation(
      async (_reportId, savedDocument, decisions) => editor({
        version: 2,
        document: savedDocument,
        decisions,
      }),
    )
    renderPage()

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tailor to a job' })).toBeInTheDocument()
    const save = screen.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Q. Doe' } })
    expect(save).toBeDisabled()
    fireEvent.click(screen.getByLabelText(/I confirm that the resume content/i))
    expect(save).toBeEnabled()
    fireEvent.click(save)

    await waitFor(() => expect(mocks.saveResumeDocument).toHaveBeenCalledOnce())
    expect(mocks.saveResumeDocument).toHaveBeenCalledWith(
      'report-1',
      expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Q. Doe' }) }),
      [],
      1,
    )
  })

  it('lets a legacy report owner upload the source once and enter the editor', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor({
      status: 'source_required',
      source_data: null,
      document: null,
    }))
    mocks.uploadResumeSource.mockResolvedValue(editor())
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Upload the source resume again' })).toBeInTheDocument()
    const file = new File(
      ['Jane Doe\nSoftware Engineer\nExperience: Built secure cloud services.'],
      'resume.txt',
      { type: 'text/plain' },
    )
    fireEvent.change(screen.getByLabelText('Original resume'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Prepare resume editor' }))

    await waitFor(() => expect(mocks.uploadResumeSource).toHaveBeenCalledWith('report-1', file))
    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
  })

  it('keeps a failed source upload on the retry form', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor({
      status: 'source_required',
      source_data: null,
      document: null,
    }))
    mocks.uploadResumeSource.mockRejectedValue(new Error('The resume could not be converted into editable sections.'))
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Upload the source resume again' })).toBeInTheDocument()
    const file = new File(['Synthetic resume content long enough to parse.'], 'resume.txt', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText('Original resume'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Prepare resume editor' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('could not be converted')
    expect(screen.getByRole('link', { name: 'Start a blank resume instead' })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('heading', { name: 'Upload the source resume again' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Could not open the resume editor' })).not.toBeInTheDocument()
  })

  it('loads and saves a standalone resume through manual resume endpoints', async () => {
    mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1', report_id: null }))
    mocks.saveManualResume.mockImplementation(
      async (_resumeId, savedDocument, decisions) => editor({
        resume_id: 'resume-1',
        report_id: null,
        version: 2,
        document: savedDocument,
        decisions,
      }),
    )
    renderPage('/resume/resume-1')

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to my resumes' })).toHaveAttribute('href', '/resume-editor')
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Q. Doe' } })
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }))
    expect(screen.queryByRole('heading', { name: 'Suggestions for this section' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText(/I confirm that this resume accurately reflects/i))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    fireEvent.click(screen.getByRole('button', { name: 'Generate PDF' }))

    await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalledWith(
      'resume-1',
      expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Q. Doe' }) }),
      [],
      1,
    ))
    expect(mocks.getResumeDocument).not.toHaveBeenCalled()
    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenCalled())
    await waitFor(() => expect(mocks.downloadManualResumePdf).toHaveBeenCalledWith(
      'resume-1',
      expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Q. Doe' }) }),
      [],
    ))
    expect(mocks.previewResumePdf).not.toHaveBeenCalled()
    expect(mocks.downloadResumePdf).not.toHaveBeenCalled()
  })

  it('analyzes a job link and routes guidance to the right manual editor section', async () => {
    mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1', report_id: null }))
    mocks.getManualResumeJobGuidance.mockResolvedValue({
      candidate_name: 'Jane Doe',
      target_company: 'Example Corp',
      target_role: 'Backend Engineer',
      resume_score: 70,
      ats_score: 62,
      experience_match: 64,
      overall_match: 65,
      interview_probability: 60,
      interview_risk: 'Medium',
      referral_ready: false,
      referral_recommendation: 'Not Yet',
      referral_reason: 'The draft needs more role-specific evidence.',
      strengths: ['Python'],
      missing_skills: ['Kubernetes', 'PostgreSQL'],
      missing_projects: [],
      bullet_improvements: [],
      resume_additions: [{
        section: 'Skills',
        add: 'Add Kubernetes only if you have used it.',
        reason: 'The job description explicitly requests Kubernetes.',
      }],
      roadmap: [],
      interview_questions: [],
      company_scoring: null,
      interview_prep: null,
      summary: 'The current draft partially matches the role.',
    })
    renderPage('/resume/resume-1')

    expect(await screen.findByRole('button', { name: 'Tailor to a job' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tailor to a job' }))
    fireEvent.change(screen.getByLabelText('Job description'), {
      target: { value: 'https://careers.example.com/backend-engineer' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }))

    await waitFor(() => expect(mocks.getManualResumeJobGuidance).toHaveBeenCalledWith(
      'resume-1',
      expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Doe' }) }),
      { jdUrl: 'https://careers.example.com/backend-engineer' },
    ))
    expect(await screen.findByText('62%')).toBeInTheDocument()
    expect(screen.getByText('Backend Engineer · Example Corp')).toBeInTheDocument()
    
    // Close the tailoring modal by clicking the Close button in the modal
    const closeButtons = screen.getAllByRole('button', { name: 'Close' })
    fireEvent.click(closeButtons[closeButtons.length - 1])

    // Navigate to Skills section and verify inline suggestions appear
    fireEvent.click(screen.getByRole('button', { name: 'Skills' }))
    expect(screen.getByText('Add Kubernetes only if you have used it.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Tailor this resume to a job' })).not.toBeInTheDocument()
  })
})