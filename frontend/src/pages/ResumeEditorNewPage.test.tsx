import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeEditorNewPage from './ResumeEditorNewPage'

const mocks = vi.hoisted(() => ({
  createManualResume: vi.fn(),
  importManualResume: vi.fn(),
  signIn: vi.fn(),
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
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/resume-editor/new']}>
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

  it('preserves the creation destination through sign-in', () => {
    auth.user = null
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor/new')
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
})