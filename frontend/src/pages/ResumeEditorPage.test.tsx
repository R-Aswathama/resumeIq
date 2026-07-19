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
  uploadResumeSource: vi.fn(),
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

function renderPage() {
  return render(
    <MemoryRouter
      initialEntries={['/report/report-1/resume']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/report/:id/resume" element={<ResumeEditorPage />} />
        <Route path="/report/:id" element={<div>Report page</div>} />
        <Route path="/reports" element={<div>Reports page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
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
})

describe('ResumeEditorPage', () => {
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
    expect(screen.getByRole('heading', { name: 'Upload the source resume again' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Could not open the resume editor' })).not.toBeInTheDocument()
  })
})