import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import GuestResumeEditorPage from './GuestResumeEditorPage'

const mocks = vi.hoisted(() => ({
  createGuestResume: vi.fn(),
  importGuestResume: vi.fn(),
  previewGuestResumePdf: vi.fn(),
  downloadGuestResumePdf: vi.fn(),
  signIn: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ signIn: mocks.signIn }) }))
vi.mock('../api/client', () => ({
  createGuestResume: mocks.createGuestResume,
  importGuestResume: mocks.importGuestResume,
  previewGuestResumePdf: mocks.previewGuestResumePdf,
  downloadGuestResumePdf: mocks.downloadGuestResumePdf,
}))

function document(fullName = 'Jane Doe') {
  return {
    schema_version: '1' as const,
    contact: { full_name: fullName, email: null, phone: null, location: null, links: [] },
    summary: null,
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [],
    section_order: [],
  }
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/resume-editor/guest']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/resume-editor/guest" element={<GuestResumeEditorPage />} />
        <Route path="/resume-editor" element={<div>My resumes</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:guest-preview'),
    revokeObjectURL: vi.fn(),
  })
  mocks.previewGuestResumePdf.mockResolvedValue({
    blob: new Blob(['%PDF-test'], { type: 'application/pdf' }),
    pageCount: 1,
    warning: null,
  })
  mocks.downloadGuestResumePdf.mockResolvedValue({
    blob: new Blob(['%PDF-test'], { type: 'application/pdf' }),
    pageCount: 1,
    warning: null,
    filename: 'Jane Doe.pdf',
  })
})

describe('GuestResumeEditorPage', () => {
  it('creates a scratch resume without an account and downloads it', async () => {
    mocks.createGuestResume.mockResolvedValue({ template_version: 'standard-v2', document: document() })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: /Start from scratch/ }))
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Doe' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create resume and continue' }))

    await waitFor(() => expect(mocks.createGuestResume).toHaveBeenCalledWith('Jane Doe'))
    expect(await screen.findByText("Jane Doe's resume")).toBeInTheDocument()
    expect(screen.getByText(/GUEST RESUME/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(mocks.downloadGuestResumePdf).toHaveBeenCalled())
  })

  it('imports an existing resume without an account', async () => {
    mocks.importGuestResume.mockResolvedValue({ template_version: 'standard-v2', document: document('Imported Guest') })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: /Use an existing resume/ }))
    const file = new File(['Resume content'], 'resume.txt', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText('Resume file'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Import and continue' }))

    await waitFor(() => expect(mocks.importGuestResume).toHaveBeenCalledWith(file))
    expect(await screen.findByText("Imported Guest's resume")).toBeInTheDocument()
  })

  it('offers a sign-in path to save and unlock AI features', async () => {
    mocks.createGuestResume.mockResolvedValue({ template_version: 'standard-v2', document: document() })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: /Start from scratch/ }))
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Doe' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create resume and continue' }))

    expect(await screen.findByText("Jane Doe's resume")).toBeInTheDocument()
    for (const label of ['Tailor to a job', 'Review my resume', 'Cover letter', 'Save to account']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor/new')
  })
})
