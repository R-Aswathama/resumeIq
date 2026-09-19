import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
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

function renderPage(path = '/resume-editor/new') {
  const router = createMemoryRouter(
    [
      { path: '/resume-editor/new', element: <ResumeEditorNewPage /> },
      { path: '/resume/:id', element: <div>Resume editor</div> },
    ],
    { initialEntries: [path] },
  )
  return { ...render(<RouterProvider router={router} />), router }
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = { id: 'user-1', display_name: 'Jane Candidate' }
  auth.status.resume_editor_available = true
  auth.loading = false
})

describe('ResumeEditorNewPage', () => {
  it('keeps the existing chooser for URLs without a start intent', () => {
    renderPage()

    expect(screen.getByRole('group', { name: 'Resume starting method' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Start from scratch/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /Use an existing resume/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Resume file')).not.toBeInTheDocument()
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
  })

  it.each(['scratch', 'upload'])('preselects direct %s intent without creating or importing a resume', (method) => {
    renderPage(`/resume-editor/new?start=${method}`)

    expect(screen.getByLabelText(method === 'scratch' ? 'Full name' : 'Resume file')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: method === 'scratch' ? /Start from scratch/ : /Use an existing resume/ })).toHaveAttribute('aria-pressed', 'true')
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
  })

  it.each(['?start=unknown', '?start=', '?start=scratch&start=upload'])('explains invalid intent and leaves the method up to the user: %s', (query) => {
    renderPage(`/resume-editor/new${query}`)

    expect(screen.getByRole('status')).toHaveTextContent("That starting option isn't supported. Choose how you want to start.")
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Resume file')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Start from scratch/ }))
    expect(screen.getByLabelText('Full name')).toHaveValue('Jane Candidate')
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
  })

  it.each(['scratch', 'upload'])('keeps the feature guard ahead of %s intent', (method) => {
    auth.status.resume_editor_available = false
    renderPage(`/resume-editor/new?start=${method}`)

    expect(screen.getByRole('heading', { name: 'Resume Builder is temporarily unavailable' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Resume starting method' })).not.toBeInTheDocument()
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
    expect(mocks.signIn).not.toHaveBeenCalled()
  })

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
    expect(screen.getByRole('link', { name: 'Try it without an account' })).toHaveAttribute('href', '/resume-editor/guest')
  })

  it.each(['scratch', 'upload'])('preserves validated %s intent through sign-in and the guest fallback', (method) => {
    auth.user = null
    const { unmount } = renderPage(`/resume-editor/new?campaign=home&start=${method}`)

    expect(screen.getByRole('link', { name: 'Try it without an account' })).toHaveAttribute('href', `/resume-editor/guest?start=${method}`)
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith(`/resume-editor/new?start=${method}`)

    const returnPath = mocks.signIn.mock.calls[0][0] as string
    unmount()
    auth.user = { id: 'user-1', display_name: 'Jane Candidate' }
    renderPage(returnPath)

    expect(screen.getByLabelText(method === 'scratch' ? 'Full name' : 'Resume file')).toBeInTheDocument()
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
  })

  it('does not forward invalid start intent through sign-in or the guest fallback', () => {
    auth.user = null
    renderPage('/resume-editor/new?start=unknown')

    expect(screen.getByRole('status')).toHaveTextContent("That starting option isn't supported.")
    expect(screen.getByRole('link', { name: 'Try it without an account' })).toHaveAttribute('href', '/resume-editor/guest')
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor/new')
  })

  it('handles query-only navigation without losing fields or overriding a choice for unchanged intent', async () => {
    mocks.importManualResume.mockResolvedValue({ resume_id: 'resume-query' })
    const { router, rerender } = renderPage('/resume-editor/new?start=scratch')
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'My chosen name' } })

    await act(async () => { await router.navigate('/resume-editor/new?start=upload') })
    const source = new File(['Existing resume'], 'resume.txt', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText('Resume file'), { target: { files: [source] } })

    await act(async () => { await router.navigate('/resume-editor/new?start=scratch') })
    expect(screen.getByLabelText('Full name')).toHaveValue('My chosen name')
    fireEvent.click(screen.getByRole('button', { name: /Use an existing resume/ }))
    auth.user = { id: 'user-1', display_name: 'Refreshed account name' }
    rerender(<RouterProvider router={router} />)
    await act(async () => { await router.navigate('/resume-editor/new?source=nav&start=scratch') })

    expect(screen.getByRole('button', { name: /Use an existing resume/ })).toHaveAttribute('aria-pressed', 'true')
    expect((screen.getByLabelText('Resume file') as HTMLInputElement).files?.[0]).toBe(source)
    expect(screen.getByRole('button', { name: 'Import and continue' })).toBeEnabled()
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Import and continue' }))
    await waitFor(() => expect(mocks.importManualResume).toHaveBeenCalledWith(source))
  })

  it('clears upload-specific errors when navigating to scratch', async () => {
    const { router } = renderPage('/resume-editor/new?start=upload')
    fireEvent.change(screen.getByLabelText('Resume file'), { target: { files: [new File([], 'empty.txt')] } })
    expect(screen.getByRole('alert')).toHaveTextContent('This resume file is empty.')

    await act(async () => { await router.navigate('/resume-editor/new?start=scratch') })
    expect(screen.getByLabelText('Full name')).toHaveValue('Jane Candidate')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
  })

  it('does not refill a name the user intentionally cleared on a route or account rerender', async () => {
    const { router, rerender } = renderPage('/resume-editor/new?start=scratch')
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: '' } })
    auth.user = { id: 'user-1', display_name: 'Updated account name' }
    rerender(<RouterProvider router={router} />)
    await act(async () => { await router.navigate('/resume-editor/new?start=scratch&source=nav') })

    expect(screen.getByLabelText('Full name')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Create resume and continue' })).toBeDisabled()
    expect(mocks.createManualResume).not.toHaveBeenCalled()
  })

  it('shows the chooser for changed invalid or missing intent without erasing entered fields', async () => {
    const { router } = renderPage('/resume-editor/new?start=scratch')
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Keep this name' } })

    await act(async () => { await router.navigate('/resume-editor/new?start=unknown') })
    expect(screen.getByRole('status')).toHaveTextContent("That starting option isn't supported.")
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Start from scratch/ }))
    expect(screen.getByLabelText('Full name')).toHaveValue('Keep this name')

    await act(async () => { await router.navigate('/resume-editor/new') })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Start from scratch/ }))
    expect(screen.getByLabelText('Full name')).toHaveValue('Keep this name')
    expect(mocks.createManualResume).not.toHaveBeenCalled()
    expect(mocks.importManualResume).not.toHaveBeenCalled()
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