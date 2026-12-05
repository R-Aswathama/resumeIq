import { editorHandoffStorage } from '../analysisJdStorage'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import type { ResumeEditorDocument, ResumePdfResult, ResumePresentation, StructuredResume } from '../types'
import ResumeEditorPage, { type GuestEditorSnapshot } from './ResumeEditorPage'
import { DEFAULT_RESUME_STYLE_OPTIONS } from '../components/ResumeEditor/resumeStyleState'
import { prepareResumeForPreview } from '../components/ResumeEditor/resumeDraft'
import { readLocalDraftBackup, saveLocalDraftBackup } from '../components/ResumeEditor/draftRecovery'

const mocks = vi.hoisted(() => ({
  getResumeDocument: vi.fn(),
  saveResumeDocument: vi.fn(),
  previewResumePdf: vi.fn(),
  downloadResumePdf: vi.fn(),
  recordReportReviewEvent: vi.fn(),
  downloadManualResumePdf: vi.fn(),
  getManualResume: vi.fn(),
  getManualResumeJobGuidance: vi.fn(),
  uploadResumeSource: vi.fn(),
  previewManualResumePdf: vi.fn(),
  saveManualResume: vi.fn(),
  createManualResume: vi.fn(),
  createGuestResume: vi.fn(),
  importGuestResume: vi.fn(),
  previewGuestResumePdf: vi.fn(),
  downloadGuestResumePdf: vi.fn(),
  getManualResumes: vi.fn(),
  renameManualResume: vi.fn().mockResolvedValue({ id: 'resume-1', display_name: 'Your resume', updated_at: '2026-01-01' }),
  linkSavedResumeToReport: vi.fn(),
  reviewManualResume: vi.fn().mockResolvedValue({ overall_score: 85, summary: 'Solid resume', strengths: [], areas_for_improvement: [] }),
  getCareerVault: vi.fn().mockResolvedValue({ raw_content: '# Career Notes\n\nSome accomplishments', updated_at: '2026-01-01' }),
  updateCareerVault: vi.fn().mockResolvedValue({ raw_content: '# Career Notes\n\nSome accomplishments', updated_at: '2026-01-01' }),
  appendToCareerVault: vi.fn().mockResolvedValue({ raw_content: '# Career Notes\n\n- Saved bullet', added_count: 1, skipped_duplicates: 0 }),
  upgradeResumeWithVault: vi.fn(),
  rewriteBulletInline: vi.fn(),
  draftSummaryInline: vi.fn(),
  suggestSkillsInline: vi.fn(),
  trimLongBullets: vi.fn(),
  generateCoverLetter: vi.fn(),
  saveCoverLetter: vi.fn(),
  scanVaultWeakMetrics: vi.fn(),
  enrichVaultMetricBullet: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: { id: 'user-1', email: 'jane@example.com', display_name: 'Jane Doe' } as { id: string; email: string; display_name: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
    flexible_resume_builder_available: false,
    resume_template_gallery_available: false,
    resume_style_panel_available: false,
    cover_letter_available: false,
  },
  loading: false,
  signIn: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => auth,
}))

vi.mock('../api/client', () => mocks)

function document(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
    summary: 'Software engineer building secure systems.',
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [{ id: 'skills-1', label: 'Languages', skills: ['Python'] }],
    custom_sections: [],
    section_layout: [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
      { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
      { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
      { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
    ],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
  }
}

function editor(overrides: Partial<ResumeEditorDocument> = {}): ResumeEditorDocument {
  const resume = document()
  return {
    status: 'ready',
    report_id: 'report-1',
    template_version: 'standard-v2',
    version: 1,
    source_data: resume,
    document: resume,
    proposals: [],
    decisions: [],
    ...overrides,
  }
}

function professionalPresentation(): ResumePresentation {
  return {
    template_id: 'professional',
    style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS },
  }
}

function flexibleDocument(): StructuredResume {
  const resume = document()
  resume.schema_version = '2'
  resume.custom_sections = []
  resume.section_layout = [
    { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
    { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
    { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
    { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
    { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
    { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
  ]
  resume.section_order = ['summary', 'education', 'experience', 'projects', 'achievements', 'skills']
  return resume
}

function renderPage(path = '/report/report-1/resume', strict = false) {
  const page = (
    <MemoryRouter
      initialEntries={[path]}
    >
      <Routes>
        <Route path="/report/:id/resume" element={<ResumeEditorPage />} />
        <Route path="/resume/:id" element={<ResumeEditorPage />} />
        <Route path="/resume-editor/guest" element={<ResumeEditorPage />} />
        <Route path="/resume-editor/new" element={<div>New resume</div>} />
        <Route path="/resume-editor" element={<div>Resume list</div>} />
        <Route path="/report/:id" element={<div>Report page</div>} />
        <Route path="/reports" element={<div>Reports page</div>} />
      </Routes>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{page}</StrictMode> : page)
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

afterEach(() => vi.useRealTimers())

const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
beforeAll(() => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: vi.fn() })
})
afterAll(() => {
  if (originalScrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView)
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = { id: 'user-1', email: 'jane@example.com', display_name: 'Jane Doe' }
  auth.status.flexible_resume_builder_available = false
  auth.status.resume_template_gallery_available = false
  auth.status.resume_style_panel_available = false
  auth.status.cover_letter_available = false
  window.localStorage.clear()
  window.sessionStorage.clear()
  Object.defineProperties(URL, {
    createObjectURL: { configurable: true, value: vi.fn(() => 'blob:preview') },
    revokeObjectURL: { configurable: true, value: vi.fn() },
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
  mocks.getManualResumes.mockResolvedValue([])
})

describe('ResumeEditorPage', () => {
  it('consumes report guidance from tab-scoped storage once', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    editorHandoffStorage('user-1', 'report', 'report-1').setItem('guidance', JSON.stringify({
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
    await waitFor(() => expect(editorHandoffStorage('user-1', 'report', 'report-1').getItem('guidance')).toBeNull())
    expect(window.localStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull()
  })

  describe('Editor state regressions', () => {
    it('keeps saving locked while the user continues editing', async () => {
      const pending = deferred<ResumeEditorDocument>()
      mocks.getResumeDocument.mockResolvedValue(editor())
      mocks.saveResumeDocument.mockReturnValue(pending.promise)
      renderPage()
      const name = await screen.findByLabelText('Full name')
      const saveButton = screen.getByRole('button', { name: 'Save to account' })
      fireEvent.change(name, { target: { value: 'First edit' } })
      fireEvent.click(saveButton)
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      fireEvent.change(name, { target: { value: 'Latest edit' } })

      expect(saveButton).toBeDisabled()
      expect(saveButton).toHaveTextContent('Saving...')
      fireEvent.click(saveButton)
      expect(mocks.saveResumeDocument).toHaveBeenCalledOnce()
      await act(async () => pending.resolve(editor({ version: 2 })))
    })

    it('does not replace newer edits with an older save response', async () => {
      const pending = deferred<ResumeEditorDocument>()
      const submitted = document()
      submitted.contact.full_name = 'First edit'
      mocks.getResumeDocument.mockResolvedValue(editor())
      mocks.saveResumeDocument.mockReturnValueOnce(pending.promise)
      renderPage()
      const name = await screen.findByLabelText('Full name')
      fireEvent.change(name, { target: { value: 'First edit' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      fireEvent.change(name, { target: { value: 'Latest edit' } })
      await act(async () => pending.resolve(editor({ version: 2, document: submitted })))

      expect(name).toHaveValue('Latest edit')
      expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
      mocks.saveResumeDocument.mockResolvedValueOnce(editor({ version: 3, document: { ...submitted, contact: { ...submitted.contact, full_name: 'Latest edit' } } }))
      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(mocks.saveResumeDocument).toHaveBeenLastCalledWith(
        'report-1',
        expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Latest edit' }) }),
        [],
        2,
        undefined,
      ))
    })

    it('marks a preview as updating as soon as the draft changes, before the debounce expires', async () => {
      vi.useFakeTimers()
      mocks.getResumeDocument.mockResolvedValue(editor())
      renderPage()
      await act(async () => {})
      await act(async () => { vi.advanceTimersByTime(900) })
      expect(screen.getByText('Preview current')).toBeInTheDocument()

      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Updated name' } })
      expect(screen.getByText('Updating preview...')).toBeInTheDocument()
      expect(screen.queryByText('Preview current')).not.toBeInTheDocument()
    })

    it('does not replace a newer preview when an aborted request resolves late', async () => {
      vi.useFakeTimers()
      const first = deferred<ResumePdfResult>()
      const second = deferred<ResumePdfResult>()
      const oldBlob = new Blob(['old'], { type: 'application/pdf' })
      const newBlob = new Blob(['new'], { type: 'application/pdf' })
      vi.mocked(URL.createObjectURL).mockImplementation((blob) => blob === newBlob ? 'blob:latest' : 'blob:older')
      mocks.getResumeDocument.mockResolvedValue(editor())
      mocks.previewResumePdf.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
      renderPage()
      await act(async () => {})
      await act(async () => { vi.advanceTimersByTime(900) })
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Latest name' } })
      await act(async () => { vi.advanceTimersByTime(900) })
      await act(async () => second.resolve({ blob: newBlob, pageCount: 1, warning: null }))
      await act(async () => first.resolve({ blob: oldBlob, pageCount: 2, warning: 'two_pages' }))

      fireEvent.click(screen.getByRole('button', { name: 'Exact PDF' }))
      expect(screen.getByTitle('Resume PDF preview')).toHaveAttribute('src', 'blob:latest#toolbar=0&navpanes=0')
      expect(URL.createObjectURL).toHaveBeenCalledOnce()
      expect(vi.mocked(URL.createObjectURL).mock.calls[0][0]).toBe(newBlob)
    })

    it('handles 304 Not Modified responses without creating a redundant Blob URL and passing ETag', async () => {
      vi.useFakeTimers()
      const initialBlob = new Blob(['pdf-initial'], { type: 'application/pdf' })
      vi.mocked(URL.createObjectURL).mockReturnValue('blob:initial-preview')
      mocks.getResumeDocument.mockResolvedValue(editor())
      mocks.previewResumePdf
        .mockResolvedValueOnce({
          blob: initialBlob,
          pageCount: 1,
          warning: null,
          etag: 'W/"hash-initial"',
          notModified: false,
        })
        .mockResolvedValueOnce({
          blob: null,
          pageCount: 1,
          warning: null,
          etag: 'W/"hash-initial"',
          notModified: true,
        })

      renderPage()
      await act(async () => {})
      await act(async () => { vi.advanceTimersByTime(900) })

      fireEvent.click(screen.getByRole('button', { name: 'Exact PDF' }))
      expect(screen.getByText('Preview current')).toBeInTheDocument()
      expect(screen.getByTitle('Resume PDF preview')).toHaveAttribute('src', 'blob:initial-preview#toolbar=0&navpanes=0')
      expect(URL.createObjectURL).toHaveBeenCalledOnce()

      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Edit' } })
      expect(screen.getByText('Updating preview...')).toBeInTheDocument()

      await act(async () => { vi.advanceTimersByTime(900) })

      expect(mocks.previewResumePdf).toHaveBeenLastCalledWith(
        'report-1',
        expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Edit' }) }),
        [],
        undefined,
        expect.any(AbortSignal),
        'W/"hash-initial"',
      )

      expect(screen.getByText('Preview current')).toBeInTheDocument()
      expect(screen.getByTitle('Resume PDF preview')).toHaveAttribute('src', 'blob:initial-preview#toolbar=0&navpanes=0')
      expect(URL.createObjectURL).toHaveBeenCalledOnce()
    })

    it('does not describe an earlier downloaded snapshot as the current draft', async () => {
      const pending = deferred<ResumePdfResult>()
      mocks.getResumeDocument.mockResolvedValue(editor())
      mocks.downloadResumePdf.mockReturnValueOnce(pending.promise)
      renderPage()
      const name = await screen.findByLabelText('Full name')
      fireEvent.change(name, { target: { value: 'Download snapshot' } })
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
      fireEvent.change(name, { target: { value: 'Newer draft' } })
      await act(async () => pending.resolve({ blob: new Blob(['pdf'], { type: 'application/pdf' }), pageCount: 1, warning: null, filename: 'Snapshot.pdf' }))

      expect(name).toHaveValue('Newer draft')
      expect(screen.queryByText('PDF downloaded. Save this version to your account?')).not.toBeInTheDocument()
      expect(screen.getByText(/earlier version/i)).toBeInTheDocument()
    })

    it('waits for the restored draft before continuing a save requested during sign-in', async () => {
      const restored = document()
      restored.contact.full_name = 'Restored after sign-in'
      sessionStorage.setItem('resumeEditor_pendingDraft', JSON.stringify(restored))
      sessionStorage.setItem('resumeEditor_pendingDecisions', '[]')
      sessionStorage.setItem('resumeEditor_pendingAction', 'save')
      mocks.getResumeDocument.mockResolvedValue(editor())
      mocks.saveResumeDocument.mockResolvedValueOnce(editor({ version: 2, document: restored }))
      renderPage()

      await waitFor(() => expect(mocks.saveResumeDocument).toHaveBeenCalledWith(
        'report-1',
        expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Restored after sign-in' }) }),
        [],
        1,
        undefined,
      ))
      expect(screen.getByLabelText('Full name')).toHaveValue('Restored after sign-in')
    })

    it('promotes a guest draft before consuming the pending sign-in action', async () => {
      const restored = document()
      restored.contact.full_name = 'Restored guest'
      sessionStorage.setItem('resumeEditor_pendingDraft', JSON.stringify(restored))
      sessionStorage.setItem('resumeEditor_pendingDecisions', '[]')
      sessionStorage.setItem('resumeEditor_pendingAction', 'save')
      mocks.createManualResume.mockResolvedValue(editor({ resume_id: 'restored-resume' }))
      mocks.saveManualResume.mockResolvedValue(editor({ resume_id: 'restored-resume', version: 2, document: restored }))
      mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'restored-resume', version: 2, document: restored }))
      renderPage('/resume-editor/guest')

      await waitFor(() => expect(mocks.createManualResume).toHaveBeenCalledOnce())
      await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalledOnce())
      expect(await screen.findByLabelText('Full name')).toHaveValue('Restored guest')
      expect(screen.queryByText('New resume')).not.toBeInTheDocument()
    })

    it('keeps a failed sign-in draft and retries without creating another account resume', async () => {
      const restored = document()
      restored.contact.full_name = 'Keep this draft'
      sessionStorage.setItem('resumeEditor_pendingDraft', JSON.stringify(restored))
      sessionStorage.setItem('resumeEditor_pendingDecisions', '[]')
      sessionStorage.setItem('resumeEditor_pendingAction', 'save')
      sessionStorage.setItem('resumeEditor_pendingPath', '/resume-editor/guest')
      mocks.createManualResume.mockResolvedValue(editor({ resume_id: 'retry-resume' }))
      mocks.saveManualResume
        .mockRejectedValueOnce(new Error('Saving is temporarily unavailable.'))
        .mockResolvedValueOnce(editor({ resume_id: 'retry-resume', version: 2, document: restored }))
      mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'retry-resume', version: 2, document: restored }))
      renderPage('/resume-editor/guest')

      expect(await screen.findByRole('alert')).toHaveTextContent('Saving is temporarily unavailable.')
      expect(JSON.parse(sessionStorage.getItem('resumeEditor_pendingDraft') ?? 'null').contact.full_name).toBe('Keep this draft')
      fireEvent.click(screen.getByRole('button', { name: 'Retry saving draft' }))
      expect(await screen.findByLabelText('Full name')).toHaveValue('Keep this draft')
      expect(mocks.createManualResume).toHaveBeenCalledOnce()
      expect(mocks.saveManualResume).toHaveBeenCalledTimes(2)
      expect(sessionStorage.getItem('resumeEditor_pendingDraft')).toBeNull()
    })

    it('does not restore or save a handoff intended for a different editor', async () => {
      const other = document()
      other.contact.full_name = 'Different resume'
      sessionStorage.setItem('resumeEditor_pendingDraft', JSON.stringify(other))
      sessionStorage.setItem('resumeEditor_pendingAction', 'save')
      sessionStorage.setItem('resumeEditor_pendingPath', '/resume/different-resume')
      mocks.getResumeDocument.mockResolvedValue(editor())
      renderPage()

      expect(await screen.findByLabelText('Full name')).toHaveValue('Jane Doe')
      expect(mocks.saveResumeDocument).not.toHaveBeenCalled()
      expect(sessionStorage.getItem('resumeEditor_pendingDraft')).not.toBeNull()
    })

    it('does not mistake an incomplete handoff write for a draft to restore', async () => {
      const other = document()
      other.contact.full_name = 'Incomplete handoff'
      sessionStorage.setItem('resumeEditor_pendingDraft', JSON.stringify(other))
      sessionStorage.setItem('resumeEditor_pendingPath', '/report/report-1/resume')
      mocks.getResumeDocument.mockResolvedValue(editor())
      renderPage()

      expect(await screen.findByLabelText('Full name')).toHaveValue('Jane Doe')
      expect(mocks.saveResumeDocument).not.toHaveBeenCalled()
    })

    it('reports a malformed handoff while keeping the saved server document intact', async () => {
      sessionStorage.setItem('resumeEditor_pendingDraft', '{broken')
      sessionStorage.setItem('resumeEditor_pendingAction', 'save')
      mocks.getResumeDocument.mockResolvedValue(editor())
      renderPage()

      expect(await screen.findByLabelText('Full name')).toHaveValue('Jane Doe')
      expect(screen.getByRole('alert')).toHaveTextContent('Your saved resume is unchanged.')
      expect(mocks.saveResumeDocument).not.toHaveBeenCalled()
    })

    it('promotes only once when effects are replayed in Strict Mode', async () => {
      const restored = document()
      restored.contact.full_name = 'Strict mode guest'
      sessionStorage.setItem('resumeEditor_pendingDraft', JSON.stringify(restored))
      sessionStorage.setItem('resumeEditor_pendingDecisions', '[]')
      sessionStorage.setItem('resumeEditor_pendingAction', 'save')
      mocks.createManualResume.mockResolvedValue(editor({ resume_id: 'strict-resume' }))
      mocks.saveManualResume.mockResolvedValue(editor({ resume_id: 'strict-resume', version: 2, document: restored }))
      mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'strict-resume', version: 2, document: restored }))
      renderPage('/resume-editor/guest', true)

      expect(await screen.findByLabelText('Full name')).toHaveValue('Strict mode guest')
      expect(mocks.createManualResume).toHaveBeenCalledOnce()
      expect(mocks.saveManualResume).toHaveBeenCalledOnce()
    })

    it('makes an unsuccessful save explicit without discarding edits', async () => {
      mocks.getResumeDocument.mockResolvedValue(editor())
      mocks.saveResumeDocument.mockRejectedValueOnce(new Error('Saving is temporarily unavailable.'))
      renderPage()
      const name = await screen.findByLabelText('Full name')
      fireEvent.change(name, { target: { value: 'Keep my edits' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Saving is temporarily unavailable.')
      expect(screen.getByRole('status', { name: 'Resume save status' })).toHaveTextContent('Save not confirmed')
      expect(name).toHaveValue('Keep my edits')
      expect(screen.getByRole('button', { name: 'Save to account' })).toBeEnabled()
    })

    it('saves an open guest draft if the user becomes signed in without leaving the editor', async () => {
      auth.user = null
      const guest = document()
      const saved = { ...guest, contact: { ...guest.contact, full_name: 'Guest after login' } }
      mocks.createGuestResume.mockResolvedValue({ document: guest, template_version: 'standard-v2' })
      mocks.createManualResume.mockResolvedValue(editor({ resume_id: 'login-resume' }))
      mocks.saveManualResume.mockResolvedValue(editor({ resume_id: 'login-resume', version: 2, document: saved }))
      mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'login-resume', version: 2, document: saved }))
      renderPage('/resume-editor/guest')
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Doe' } })
      fireEvent.click(screen.getByRole('button', { name: 'Create resume and continue' }))
      await screen.findByRole('heading', { name: "Jane Doe's resume" })

      auth.user = { id: 'user-1', email: 'jane@example.com', display_name: 'Jane Doe' }
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Guest after login' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))

      await waitFor(() => expect(mocks.createManualResume).toHaveBeenCalledWith('Guest after login'))
      expect(await screen.findByLabelText('Full name')).toHaveValue('Guest after login')
      expect(mocks.saveManualResume).toHaveBeenCalledOnce()
      expect(auth.signIn).not.toHaveBeenCalled()
    })
  })

  it('surfaces a saved cover letter badge that opens the modal', async () => {
    auth.status.cover_letter_available = true
    mocks.getResumeDocument.mockResolvedValue(editor({ cover_letter: 'Dear Hiring Manager,\n\nPlease consider me for this role.\n\nSincerely,\nJane' }))
    renderPage()

    const badge = await screen.findByRole('button', { name: /Saved cover letter/ })
    expect(screen.queryByRole('button', { name: 'Cover letter' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Resume tools' })).getByRole('button', { name: /Saved cover letter/ })).toBe(badge)
    fireEvent.click(badge)
    expect(await screen.findByRole('heading', { name: 'Your cover letter' })).toBeInTheDocument()
  })

  it('opens modals through the direct AI toolbar and compact AI Tools menu', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()

    const tools = await screen.findByRole('group', { name: 'Resume tools' })
    expect(within(tools).getByRole('button', { name: 'Tailor to job' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review suggestions' })).toBeInTheDocument()
    expect(within(tools).getByRole('button', { name: 'Cover letter' })).toBeInTheDocument()

    const aiToolsBtn = within(tools).getByRole('button', { name: /AI Tools/i })
    fireEvent.click(aiToolsBtn)

    const reviewItem = screen.getByRole('button', { name: 'Review suggestions' })
    fireEvent.click(reviewItem)
    expect(await screen.findByRole('heading', { name: 'Review & upgrade' })).toBeInTheDocument()
  })

  it('saves drafts and allows PDF download without confirmation', async () => {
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
    expect(screen.getByRole('button', { name: 'Career Vault' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /AI Tools/i })).toBeInTheDocument()
    const save = screen.getByRole('button', { name: 'Save to account' })
    const download = screen.getByRole('button', { name: 'Download PDF' })
    expect(save).toBeDisabled()
    expect(download).toBeEnabled()

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Q. Doe' } })
    expect(save).toBeEnabled()
    expect(download).toBeEnabled()
    fireEvent.click(save)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mocks.saveResumeDocument).toHaveBeenCalledOnce())
    expect(mocks.saveResumeDocument).toHaveBeenCalledWith(
      'report-1',
      expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Q. Doe' }) }),
      [],
      1,
      undefined,
    )

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane R. Doe' } })
    expect(download).toBeEnabled()
  })

  describe('Save to account naming flow', () => {
    it('prompts to name the resume when clicking Save to account, updates title, and saves', async () => {
      mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1' }))
      mocks.saveManualResume.mockResolvedValue(editor({ resume_id: 'resume-1', version: 2 }))
      renderPage('/resume/resume-1')

      expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Updated' } })

      // Click Save to account
      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))

      // Verify naming modal is visible and pre-filled
      expect(screen.getByRole('dialog', { name: 'Name your resume' })).toBeInTheDocument()
      const nameInput = screen.getByLabelText('Resume name')
      expect(nameInput).toHaveValue("Jane Updated's resume")

      // Enter a custom name and submit
      fireEvent.change(nameInput, { target: { value: 'Senior Backend Engineer 2026' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      // Modal closes
      expect(screen.queryByRole('dialog', { name: 'Name your resume' })).not.toBeInTheDocument()

      // Header title reflects the new custom name
      expect(screen.getByRole('heading', { name: 'Senior Backend Engineer 2026' })).toBeInTheDocument()

      // renameManualResume and saveManualResume were called
      await waitFor(() => {
        expect(mocks.renameManualResume).toHaveBeenCalledWith('resume-1', 'Senior Backend Engineer 2026')
        expect(mocks.saveManualResume).toHaveBeenCalled()
      })
    })

    it('allows canceling the save naming modal without saving', async () => {
      mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1' }))
      renderPage('/resume/resume-1')

      await screen.findByRole('heading', { name: "Jane Doe's resume" })
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Edit' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
      expect(screen.getByRole('dialog', { name: 'Name your resume' })).toBeInTheDocument()

      // Click Cancel
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('dialog', { name: 'Name your resume' })).not.toBeInTheDocument()

      expect(mocks.saveManualResume).not.toHaveBeenCalled()
      expect(mocks.renameManualResume).not.toHaveBeenCalled()
    })

    it('allows rewriting the resume name directly in the header using the rename button', async () => {
      mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1' }))
      mocks.renameManualResume.mockResolvedValue({ id: 'resume-1', display_name: 'Custom Header Title', updated_at: '2026-01-01' })
      renderPage('/resume/resume-1')

      expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()

      // Click inline Rename button
      fireEvent.click(screen.getByRole('button', { name: 'Rename resume' }))

      // Input field appears
      const input = screen.getByLabelText('Resume name')
      expect(input).toHaveValue("Jane Doe's resume")

      // Type new name and save
      fireEvent.change(input, { target: { value: 'Custom Header Title' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save name' }))

      // Heading updates
      expect(await screen.findByRole('heading', { name: 'Custom Header Title' })).toBeInTheDocument()
      expect(mocks.renameManualResume).toHaveBeenCalledWith('resume-1', 'Custom Header Title')
    })
  })

  it('shows a downloading state on the button while the PDF renders', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    let resolveDownload!: (value: { blob: Blob; pageCount: number; warning: null; filename: string }) => void
    mocks.downloadResumePdf.mockImplementation(
      () => new Promise((resolve) => {
        resolveDownload = resolve
      }),
    )
    renderPage()

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))

    const downloading = await screen.findByRole('button', { name: /Downloading/i })
    expect(downloading).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()

    resolveDownload({
      blob: new Blob(['%PDF-test'], { type: 'application/pdf' }),
      pageCount: 1,
      warning: null,
      filename: 'Jane Doe.pdf',
    })

    await waitFor(() => expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled())
  })

  it('normalizes a bare contact link when the field loses focus', async () => {
    const resume = document()
    resume.contact.links = [
      { id: 'linkedin', label: 'LinkedIn', url: 'www.linkedin.com/in/jane-doe' },
    ]
    mocks.getResumeDocument.mockResolvedValue(editor({
      source_data: resume,
      document: resume,
    }))
    renderPage()

    const url = await screen.findByLabelText('Link URL')
    expect(url).toHaveValue('www.linkedin.com/in/jane-doe')

    fireEvent.blur(url)

    expect(url).toHaveValue('https://www.linkedin.com/in/jane-doe')
    await waitFor(() => expect(mocks.previewResumePdf).toHaveBeenLastCalledWith(
      'report-1',
      expect.objectContaining({
        contact: expect.objectContaining({
          links: [expect.objectContaining({ url: 'https://www.linkedin.com/in/jane-doe' })],
        }),
      }),
      [],
      undefined,
      expect.any(AbortSignal),
    ), { timeout: 2000 })
  })

  it('keeps unfinished entries out of preview and blocks saving them', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    await waitFor(() => expect(mocks.previewResumePdf).toHaveBeenCalled())
    mocks.previewResumePdf.mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'Experience' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add experience' }))

    expect(screen.getByLabelText('Company or organization (optional)')).toHaveValue('')
    expect(screen.getByLabelText('Company or organization (optional)')).toHaveAttribute('placeholder', 'Example Corp')
    expect(screen.getByLabelText('Role or title')).toHaveValue('')
    expect(screen.getByLabelText('Role or title')).toHaveAttribute('placeholder', 'Software Engineering Intern')
    await waitFor(() => expect(mocks.previewResumePdf).toHaveBeenCalled(), { timeout: 2000 })
    const previewCalls = mocks.previewResumePdf.mock.calls
    expect(previewCalls[previewCalls.length - 1][1].experience).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a role for Experience 1')
    expect(mocks.saveResumeDocument).not.toHaveBeenCalled()
  })

  it('keeps the company field visible and previews an experience when it is cleared', async () => {
    const resume = document()
    resume.experience = [{
      id: 'experience-1',
      organization: 'Example Corp',
      title: 'Software Engineer',
      location: 'Seattle, WA',
      bullets: [],
    }]
    mocks.getResumeDocument.mockResolvedValue(editor({ source_data: resume, document: resume }))
    renderPage()

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    await waitFor(() => expect(mocks.previewResumePdf).toHaveBeenCalled())
    mocks.previewResumePdf.mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'Experience' }))
    const organization = screen.getByLabelText('Company or organization (optional)')
    const boldTitle = screen.getByRole('button', { name: 'Bold role title' })
    expect(organization).toHaveValue('Example Corp')
    expect(screen.getByLabelText('Location (optional)')).toHaveValue('Seattle, WA')
    expect(boldTitle).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(boldTitle)
    fireEvent.change(organization, { target: { value: '' } })

    expect(boldTitle).toHaveAttribute('aria-pressed', 'true')

    await waitFor(() => expect(mocks.previewResumePdf).toHaveBeenCalled(), { timeout: 2000 })
    const previewCalls = mocks.previewResumePdf.mock.calls
    expect(previewCalls[previewCalls.length - 1][1].experience).toEqual([
      expect.objectContaining({
        organization: null,
        title: 'Software Engineer',
        title_bold: true,
        location: 'Seattle, WA',
      }),
    ])
  })

  it('restores imported populated sections missing from the PDF order', async () => {
    const imported = document()
    imported.section_layout = undefined
    imported.section_order = ['summary', 'skills', 'projects', 'education']
    imported.achievements = [
      { id: 'achievement-1', text: 'Won a regional hackathon.' },
    ]
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      source_data: imported,
      document: imported,
    }))

    renderPage('/resume/resume-1')

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenCalled(), { timeout: 2000 })
    const previewCalls = mocks.previewManualResumePdf.mock.calls
    const previewDocument = previewCalls[previewCalls.length - 1][1]
    expect(previewDocument.achievements).toEqual([
      { ...imported.achievements[0], url: null },
    ])
    expect(previewDocument.section_order).toEqual([
      'summary',
      'skills',
      'projects',
      'education',
      'experience',
      'achievements',
    ])
  })

  it('guides the user through resume sections in a student-friendly order', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()

    expect(await screen.findByText('Section 1 of 8 · Contact')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Writing tip' }))
    expect(screen.getByText(/details a recruiter can use to identify and contact you/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next: Education' }))

    expect(screen.getByText('Section 2 of 8 · Education')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Writing tip' }))
    expect(screen.getByText(/education is often the strongest starting section/i)).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next: Experience' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Education details' })).toHaveFocus()
    expect(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Education' })).toHaveAttribute('aria-current', 'step')
  })

  it('shows the selected section when moving forward and back', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()

    expect(await screen.findByText('Section 1 of 8 · Contact')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar', { name: 'Resume completion progress' })).not.toBeInTheDocument()

    const prevFirst = screen.getByRole('button', { name: 'Previous' })
    expect(prevFirst).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Next: Education' }))

    expect(screen.getByText('Section 2 of 8 · Education')).toBeInTheDocument()

    const prevContact = screen.getByRole('button', { name: 'Previous: Contact' })
    expect(prevContact).toBeEnabled()

    fireEvent.click(prevContact)
    expect(screen.getByRole('region', { name: 'Contact details' })).toHaveFocus()
    expect(screen.getByText('Section 1 of 8 · Contact')).toBeInTheDocument()
  })

  it('displays section completion checkmarks dynamically when minimum valid data is entered', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()

    // Contact, Skills, and Summary are complete initially
    expect(await screen.findByTestId('section-complete-contact')).toBeInTheDocument()
    expect(screen.getByTestId('section-complete-skills')).toBeInTheDocument()
    expect(screen.getByTestId('section-complete-summary')).toBeInTheDocument()

    // Education and Experience are incomplete initially
    expect(screen.queryByTestId('section-complete-education')).not.toBeInTheDocument()
    expect(screen.queryByTestId('section-complete-experience')).not.toBeInTheDocument()

    // Clearing full name marks Contact incomplete
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: '' } })
    expect(screen.queryByTestId('section-complete-contact')).not.toBeInTheDocument()

    // Restoring full name completes Contact again
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Doe' } })
    expect(screen.getByTestId('section-complete-contact')).toBeInTheDocument()

    // Navigate to Education and add an entry
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Education' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add education' }))
    fireEvent.change(screen.getByLabelText('Institution'), { target: { value: 'MIT' } })

    // Education is now complete!
    expect(screen.getByTestId('section-complete-education')).toBeInTheDocument()
  })

  it('keeps the segmented editor layout until both desktop columns fit', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()

    const viewTabs = await screen.findByRole('group', { name: 'Editor view' })
    expect(viewTabs).toHaveClass('editor-view-switch')
    expect(within(viewTabs).getByRole('button', { name: 'Edit resume' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(viewTabs).getByRole('button', { name: 'PDF preview' })).toHaveAttribute('aria-controls', 'resume-preview-pane')

    const columns = screen.getByTestId('resume-editor-columns')
    expect(columns).toHaveClass('editor-layout')
    expect(screen.getByTestId('resume-preview-pane')).toHaveAttribute('data-active', 'false')
    expect(screen.getByTestId('resume-edit-pane')).toHaveAttribute('data-active', 'true')
    fireEvent.click(within(viewTabs).getByRole('button', { name: 'PDF preview' }))
    expect(screen.getByTestId('resume-preview-pane')).toHaveAttribute('data-active', 'true')
    expect(screen.getByTestId('resume-edit-pane')).toHaveAttribute('data-active', 'false')
    fireEvent.click(within(viewTabs).getByRole('button', { name: 'Edit resume' }))
    expect(screen.getByTestId('resume-edit-pane')).toHaveAttribute('data-active', 'true')
  })

  it('separates primary save/download actions from secondary tools', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()
    const primary = await screen.findByRole('group', { name: 'Save and download' })
    const tools = screen.getByRole('group', { name: 'Resume tools' })
    expect(within(primary).getByRole('button', { name: 'Save to account' })).toBeInTheDocument()
    expect(within(primary).getByRole('button', { name: 'Download PDF' })).toBeInTheDocument()
    expect(within(tools).getByRole('button', { name: 'Career Vault' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review suggestions' })).toBeInTheDocument()
    expect(within(tools).getByRole('button', { name: /AI Tools/i })).toBeInTheDocument()
    fireEvent.click(within(tools).getByRole('button', { name: /AI Tools/i }))
    expect(screen.queryByRole('menuitem', { name: /Review & upgrade/i })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Tailor to a job/i })).toBeInTheDocument()
  })

  it('moves keyboard focus to the PDF pane when reviewing the finished sections', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor())
    renderPage()
    await screen.findByLabelText('Full name')
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Sections' }))
    fireEvent.click(screen.getByRole('button', { name: 'Review PDF' }))
    expect(screen.getByTestId('resume-preview-pane')).toHaveFocus()
    expect(screen.getByTestId('resume-preview-pane')).toHaveAttribute('data-active', 'true')
  })

  it('edits and saves flexible project, custom section, and layout content together', async () => {
    auth.status.flexible_resume_builder_available = true
    const resume = flexibleDocument()
    resume.projects = [{
      id: 'project-1',
      name: 'ResumeIQ',
      summary: 'Resume builder.',
      links: [],
      technologies: ['React'],
      bullets: [{ id: 'project-bullet-1', text: 'Built exact PDF previews.' }],
    }]
    resume.education = [{
      id: 'education-1',
      institution: 'Example University',
      credential: 'B.S. Computer Science',
      details: [],
    }]
    const presentation = professionalPresentation()
    const loaded = editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation,
      source_data: resume,
      document: resume,
    })
    mocks.getManualResume.mockResolvedValue(loaded)
    mocks.saveManualResume.mockImplementation(
      async (_resumeId, savedDocument, decisions, _version, savedPresentation) => editor({
        resume_id: 'resume-1',
        report_id: null,
        version: 2,
        template_version: 'standard-v2',
        presentation: savedPresentation,
        source_data: resume,
        document: savedDocument,
        decisions,
      }),
    )
    renderPage('/resume/resume-1')

    expect(await screen.findByRole('button', { name: 'Sections' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Projects' }))
    fireEvent.change(screen.getByLabelText('Subtitle (optional)'), { target: { value: 'Independent project' } })
    fireEvent.change(screen.getByLabelText('Start date (optional)'), { target: { value: '2025' } })
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Project bullets 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate ResumeIQ' }))

    fireEvent.click(screen.getByRole('button', { name: 'Education' }))
    fireEvent.change(screen.getByLabelText('GPA (optional)'), { target: { value: '3.8/4.0' } })
    fireEvent.change(screen.getByLabelText('Relevant coursework (comma separated)'), {
      target: { value: 'Distributed Systems, Databases' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Sections' }))
    fireEvent.change(screen.getByLabelText('Section title 1'), { target: { value: 'Profile' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move Profile later' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add custom section' }))
    fireEvent.change(screen.getByLabelText('Section heading in PDF'), { target: { value: 'Certifications' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    fireEvent.change(screen.getByLabelText('Certifications entry 1 heading'), {
      target: { value: 'Cloud Developer Certification' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalled())
    const saveCall = mocks.saveManualResume.mock.calls[0]
    const savedDocument = saveCall[1] as StructuredResume
    expect(saveCall[0]).toBe('resume-1')
    expect(saveCall[3]).toBe(1)
    expect(saveCall[4]).toEqual(presentation)
    expect(savedDocument.projects).toHaveLength(2)
    expect(savedDocument.projects[0]).toMatchObject({
      subtitle: 'Independent project',
      start_date: '2025',
    })
    expect(savedDocument.projects[0].bullets).toHaveLength(2)
    expect(savedDocument.projects[0].bullets[1].id).not.toBe(savedDocument.projects[0].bullets[0].id)
    expect(savedDocument.projects[1].id).not.toBe(savedDocument.projects[0].id)
    expect(savedDocument.education[0]).toMatchObject({
      gpa: '3.8/4.0',
      coursework: ['Distributed Systems', 'Databases'],
    })
    expect(savedDocument.custom_sections?.[0].entries[0].heading).toBe('Cloud Developer Certification')
    expect(savedDocument.section_layout?.[0].section_id).toBe('education')
    expect(savedDocument.section_layout?.[1]).toMatchObject({ section_id: 'summary', title: 'Profile' })
    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenCalledWith(
      'resume-1',
      expect.objectContaining({ schema_version: '2' }),
      [],
      presentation,
      expect.any(AbortSignal),
    ))
  })

  it('previews and saves a template choice without changing resume content', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    const resume = flexibleDocument()
    const presentation = professionalPresentation()
    const loaded = editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation,
      source_data: resume,
      document: resume,
    })
    mocks.getManualResume.mockResolvedValue(loaded)
    mocks.saveManualResume.mockImplementation(
      async (_resumeId, savedDocument, decisions, _version, savedPresentation) => editor({
        resume_id: 'resume-1',
        report_id: null,
        version: 2,
        template_version: 'standard-v2',
        presentation: savedPresentation,
        source_data: resume,
        document: savedDocument,
        decisions,
      }),
    )
    renderPage('/resume/resume-1')

    expect(await screen.findByTestId('design-icon-rail')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change design settings' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Layout and recipes' }))
    const classic = await screen.findByRole('button', { name: 'Classic template' })
    const condensed = screen.getByRole('button', { name: 'Condensed template' })
    const openPreset = screen.getByRole('button', { name: 'Open template' })
    expect(classic).toHaveAttribute('aria-pressed', 'true')
    expect(condensed).toHaveAttribute('aria-pressed', 'false')
    expect(openPreset).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Professional template' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Student template' })).not.toBeInTheDocument()

    fireEvent.click(condensed)

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save to account' })).toBeEnabled()
    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenLastCalledWith(
      'resume-1',
      expect.objectContaining({ schema_version: '2' }),
      [],
      expect.objectContaining({ template_id: 'compact' }),
      expect.any(AbortSignal),
    ), { timeout: 2000 })
    const previewCalls = mocks.previewManualResumePdf.mock.calls
    expect(previewCalls[previewCalls.length - 1][1]).toMatchObject(resume)

    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalledOnce())
    expect(mocks.saveManualResume.mock.calls[0][1]).toMatchObject(resume)
    expect(mocks.saveManualResume.mock.calls[0][4]).toEqual(
      expect.objectContaining({ template_id: 'compact' }),
    )
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save to account' })).toBeDisabled()
  })

  it('opts into bounded styles and preserves them when switching templates', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    const presentation = professionalPresentation()
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation,
      source_data: resume,
      document: resume,
    }))
    mocks.saveManualResume.mockImplementation(
      async (_resumeId, savedDocument, decisions, _version, savedPresentation) => editor({
        version: 2,
        template_version: 'compact-style-v2',
        presentation: savedPresentation,
        source_data: resume,
        document: savedDocument,
        decisions,
      }),
    )
    renderPage('/resume/resume-1')

    expect(await screen.findByTestId('design-icon-rail')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset all style overrides' })).toHaveAttribute('aria-disabled', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Typography and text size' }))
    expect(screen.getByLabelText('Rail font family')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Rail font family'), { target: { value: 'source-sans' } })
    expect(screen.getByRole('button', { name: 'Reset all style overrides' })).toHaveAttribute('aria-disabled', 'false')
    fireEvent.change(screen.getByLabelText('Rail text size in pt'), { target: { value: '10.5' } })

    fireEvent.click(screen.getByRole('button', { name: 'Spacing and margins' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Rail spacing density' }), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Rail margin in inches'), { target: { value: '0.55' } })

    fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail Teal accent' }))

    fireEvent.click(screen.getByRole('button', { name: 'Header and line details' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail left header' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail section dividers' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail contact icons' }))

    fireEvent.click(screen.getByRole('button', { name: 'Layout and recipes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Condensed template' }))

    const expectedPresentation = {
      template_id: 'compact',
      style_options: {
        style_revision: 'style-v2',
        font_family: 'source-sans',
        density: 'spacious',
        margin: 0.55,
        header_alignment: 'left',
        font_size: 10.5,
        heading_style: 'clean',
        accent_color: 'teal',
        contact_icons: false,
      },
    }
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenLastCalledWith(
      'resume-1',
      expect.objectContaining({ schema_version: '2' }),
      [],
      expectedPresentation,
      expect.any(AbortSignal),
    ), { timeout: 2000 })

    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalledOnce())
    expect(mocks.saveManualResume.mock.calls[0][1]).toMatchObject(resume)
    expect(mocks.saveManualResume.mock.calls[0][4]).toEqual(expectedPresentation)
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save to account' })).toBeDisabled()
    expect(screen.getByTestId('interactive-resume-canvas')).toHaveAttribute('data-margin-in', '0.55')
  })

  it('previews, saves, and reloads a single accent override without changing content or other styles', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    const initial = editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    })
    const presentation: ResumePresentation = {
      template_id: 'compact',
      style_options: { style_revision: 'style-v2', accent_color: 'navy' },
    }
    const prepared = prepareResumeForPreview(resume)
    const saved = { ...initial, version: 2, template_version: 'compact-style-v2', presentation, document: prepared }
    mocks.getManualResume.mockResolvedValue(initial)
    mocks.saveManualResume.mockResolvedValueOnce(saved)
    const first = renderPage('/resume/resume-1')
    fireEvent.click(await screen.findByRole('button', { name: 'Accent color' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Layout and recipes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Condensed template' }))

    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenLastCalledWith(
      'resume-1', prepared, [], presentation, expect.any(AbortSignal),
    ), { timeout: 2000 })
    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalledWith(
      'resume-1', prepared, [], 1, presentation,
    ))
    await screen.findByText('Saved')
    first.unmount()

    mocks.getManualResume.mockResolvedValue(saved)
    renderPage('/resume/resume-1')
    fireEvent.click(await screen.findByRole('button', { name: 'Accent color' }))
    expect(screen.getByRole('button', { name: 'Rail Navy accent' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Typography and text size' }))
    expect(screen.getByLabelText('Rail font family')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Save to account' })).toBeDisabled()
  })

  describe('design undo', () => {
    let loaded: ResumeEditorDocument

    beforeEach(() => {
      auth.status.flexible_resume_builder_available = true
      auth.status.resume_template_gallery_available = true
      auth.status.resume_style_panel_available = true
      const resume = flexibleDocument()
      loaded = editor({
        resume_id: 'resume-1', report_id: null, template_version: 'standard-v2',
        presentation: professionalPresentation(), document: resume, source_data: resume,
      })
      mocks.getManualResume.mockResolvedValue(loaded)
    })

    async function openRail() {
      renderPage('/resume/resume-1')
      await screen.findByTestId('design-icon-rail')
    }

    it('undoes the last distinct design change once, including after closing the flyout', async () => {
      await openRail()
      expect(screen.getByRole('button', { name: 'Undo design change from rail' })).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
      fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
      fireEvent.click(screen.getByRole('button', { name: 'Rail Teal accent' }))
      fireEvent.click(screen.getByRole('button', { name: 'Close design options' }))
      fireEvent.click(screen.getByRole('button', { name: 'Undo design change from rail' }))

      fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
      expect(screen.getByRole('button', { name: 'Rail Navy accent' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('button', { name: 'Undo design change from rail' })).toHaveAttribute('aria-disabled', 'true')
      expect(mocks.saveManualResume).not.toHaveBeenCalled()
    })

    it('does not replace undo history when selecting an already active setting', async () => {
      await openRail()
      fireEvent.click(screen.getByRole('button', { name: 'Layout and recipes' }))
      fireEvent.click(screen.getByRole('button', { name: 'Classic template' }))
      expect(screen.getByRole('button', { name: 'Undo design change from rail' })).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
      fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
      fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
      fireEvent.click(screen.getByRole('button', { name: 'Undo design change from rail' }))

      expect(screen.getByRole('button', { name: 'Rail Navy accent' })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('button', { name: 'Save to account' })).toBeDisabled()
    })

    it('restores layout and preview without reverting newer resume text', async () => {
      await openRail()
      expect(screen.getByTestId('resume-preview-pane')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Layout and recipes' }))
      fireEvent.click(screen.getByRole('button', { name: 'Condensed template' }))
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Keep my new name' } })
      fireEvent.click(screen.getByRole('button', { name: 'Undo design change from rail' }))

      expect(screen.getByRole('button', { name: 'Classic template' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByLabelText('Full name')).toHaveValue('Keep my new name')
      await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenLastCalledWith(
        'resume-1', expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Keep my new name' }) }),
        [], professionalPresentation(), expect.any(AbortSignal),
      ), { timeout: 2000 })
    })

    it('can undo a reset of a customized style-v2 design', async () => {
      const styled: ResumePresentation = {
        template_id: 'compact',
        style_options: { style_revision: 'style-v2', font_family: 'source-sans', accent_color: 'navy' },
      }
      mocks.getManualResume.mockResolvedValue({ ...loaded, presentation: styled, template_version: 'compact-style-v2' })
      await openRail()
      fireEvent.click(screen.getByRole('button', { name: 'Reset all style overrides' }))
      fireEvent.click(screen.getByRole('button', { name: 'Typography and text size' }))
      expect(screen.getByLabelText('Rail font family')).toHaveValue('')
      fireEvent.click(screen.getByRole('button', { name: 'Undo design change from rail' }))

      expect(screen.getByLabelText('Rail font family')).toHaveValue('source-sans')
      fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
      expect(screen.getByRole('button', { name: 'Rail Navy accent' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('button', { name: 'Save to account' })).toBeDisabled()
    })

    it('keeps undo safe while saving and uses the latest server version on the next save', async () => {
      const pending = deferred<ResumeEditorDocument>()
      const navy: ResumePresentation = { template_id: 'professional', style_options: { style_revision: 'style-v2', accent_color: 'navy' } }
      mocks.saveManualResume.mockReturnValueOnce(pending.promise)
      await openRail()
      fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
      fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      fireEvent.click(screen.getByRole('button', { name: 'Undo design change from rail' }))
      await act(async () => pending.resolve({ ...loaded, presentation: navy, version: 2 }))

      expect(screen.getByRole('button', { name: 'Rail Navy accent' })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('status', { name: 'Resume save status' })).toHaveTextContent('Unsaved changes')
      mocks.saveManualResume.mockResolvedValueOnce({ ...loaded, version: 3 })
      fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(mocks.saveManualResume).toHaveBeenLastCalledWith(
        'resume-1', expect.any(Object), [], 2, professionalPresentation(),
      ))
    })

    it('does not carry undo history to another resume', async () => {
      mocks.getManualResume.mockImplementation(async (id: string) => ({ ...loaded, resume_id: id }))
      const router = createMemoryRouter(
        [{ path: '/resume/:id', element: <ResumeEditorPage /> }],
        { initialEntries: ['/resume/resume-1'] },
      )
      render(<RouterProvider router={router} />)
      fireEvent.click(await screen.findByRole('button', { name: 'Accent color' }))
      fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
      expect(screen.getByRole('button', { name: 'Undo design change from rail' })).toHaveAttribute('aria-disabled', 'false')
      await act(async () => { await router.navigate('/resume/resume-2') })
      await screen.findByTestId('design-icon-rail')

      expect(screen.getByRole('button', { name: 'Undo design change from rail' })).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
      expect(screen.getByRole('button', { name: 'Rail Navy accent' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('clears undo history when the active account changes', async () => {
      await openRail()
      fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
      fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
      auth.user = { id: 'user-2', email: 'other@example.com', display_name: 'Other user' }
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Trigger account refresh' } })
      await waitFor(() => expect(mocks.getManualResume).toHaveBeenCalledTimes(2))
      expect(screen.getByRole('button', { name: 'Undo design change from rail' })).toHaveAttribute('aria-disabled', 'true')
    })
  })

  it('resets a customized presentation to the immutable layout default', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    const presentation = professionalPresentation()
    presentation.style_options = {
      style_revision: 'style-v2',
      font_family: 'libertinus',
      accent_color: 'navy',
      contact_icons: false,
    }
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'professional-style-v2',
      presentation,
      source_data: resume,
      document: resume,
    }))
    renderPage('/resume/resume-1')

    expect(await screen.findByTestId('design-icon-rail')).toBeInTheDocument()
    const resetBtn = screen.getByRole('button', { name: 'Reset all style overrides' })
    expect(resetBtn).toHaveAttribute('aria-disabled', 'false')
    fireEvent.click(resetBtn)

    expect(resetBtn).toHaveAttribute('aria-disabled', 'true')
    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenLastCalledWith(
      'resume-1',
      expect.objectContaining({ schema_version: '2' }),
      [],
      professionalPresentation(),
      expect.any(AbortSignal),
    ), { timeout: 2000 })
  })

  it('keeps style controls hidden until the style rollout is enabled', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = false
    const resume = flexibleDocument()
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))
    renderPage('/resume/resume-1')

    expect(await screen.findByTestId('design-icon-rail')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Layout and recipes' }))
    expect(await screen.findByRole('button', { name: 'Classic template' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Typography and text size' })).not.toBeInTheDocument()
  })

  it('shows the live End of Page 1 cutoff guide and applies Fit to 1 page when multi-page', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))
    mocks.previewManualResumePdf.mockResolvedValue({
      blob: new Blob(['%PDF-2'], { type: 'application/pdf' }),
      filename: 'resume.pdf',
      pageCount: 2,
      templateVersion: 'standard-v2',
      warning: null,
    })

    renderPage('/resume/resume-1')
    await waitFor(() => expect(screen.getAllByText('2 pages').length).toBeGreaterThanOrEqual(1))
    expect(screen.queryByRole('group', { name: 'Editor workspace mode' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change design settings' })).not.toBeInTheDocument()

    const pageBreakGuide = screen.getByTestId('canvas-page-break-guide')
    expect(pageBreakGuide).toHaveTextContent('End of Page 1')
    fireEvent.click(within(pageBreakGuide).getByRole('button', { name: 'Fit to 1 page' }))

    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenLastCalledWith(
      'resume-1',
      expect.any(Object),
      [],
      {
        template_id: 'compact',
        style_options: {
          style_revision: 'style-v2',
          density: 'compact',
          font_size: 9.5,
          margin: 0.4,
        },
      },
      expect.any(AbortSignal),
    ), { timeout: 2000 })
  })

  it('updates the Interactive preview canvas immediately on content and design changes and switches to Exact PDF', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))
    mocks.previewManualResumePdf.mockResolvedValue({
      blob: new Blob(['%PDF-1'], { type: 'application/pdf' }),
      filename: 'resume.pdf',
      pageCount: 1,
      templateVersion: 'standard-v2',
      warning: null,
    })

    renderPage('/resume/resume-1')
    const nameInput = await screen.findByLabelText('Full name')

    const canvas = screen.getByTestId('interactive-resume-canvas')
    fireEvent.change(nameInput, { target: { value: 'Instant Live Name' } })
    expect(canvas.querySelector('[data-canvas-name="true"]')).toHaveTextContent('Instant Live Name')

    fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail Teal accent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Header and line details' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail left header' }))
    expect(canvas).toHaveAttribute('data-accent-color', 'teal')
    expect(canvas).toHaveAttribute('data-header-alignment', 'left')

    await waitFor(() => expect(screen.getByText('Preview current')).toBeInTheDocument(), { timeout: 2000 })
    fireEvent.click(screen.getByRole('button', { name: 'Exact PDF' }))
    expect(screen.getByTitle('Resume PDF preview')).toBeInTheDocument()
  })

  it('supports direct on-canvas header and section toolbars synced with Design Studio, Undo, and hidden section recovery', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    resume.education = [
      {
        id: 'edu-1',
        institution: 'State University',
        credential: 'B.S. Computer Science',
        location: 'Austin, TX',
        start_date: '2019',
        end_date: '2023',
        details: [],
      },
    ]
    resume.section_layout = [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: false },
      { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
    ]
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))
    mocks.previewManualResumePdf.mockResolvedValue({
      blob: new Blob(['%PDF-1'], { type: 'application/pdf' }),
      filename: 'resume.pdf',
      pageCount: 1,
      templateVersion: 'standard-v2',
      warning: null,
    })

    renderPage('/resume/resume-1')
    await screen.findByLabelText('Full name')

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const renderedIds = () => Array.from(canvas.querySelectorAll('[data-canvas-section]')).map((el) =>
      el.getAttribute('data-canvas-section'),
    )
    expect(renderedIds()).toEqual(['summary', 'education', 'skills'])

    // Direct header toolbar actions sync with Design Studio & Undo design change
    const headerToolbar = screen.getByRole('toolbar', { name: 'Header quick actions' })
    fireEvent.click(within(headerToolbar).getByRole('button', { name: 'Align header left' }))
    fireEvent.click(within(headerToolbar).getByRole('button', { name: 'Set accent color to Forest' }))
    expect(canvas).toHaveAttribute('data-header-alignment', 'left')
    expect(canvas).toHaveAttribute('data-accent-color', 'forest')

    fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
    expect(screen.getByRole('button', { name: 'Rail Forest accent' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Header and line details' }))
    expect(screen.getByRole('button', { name: 'Rail left header' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Undo design change from rail' }))
    expect(canvas).toHaveAttribute('data-accent-color', 'black')
    expect(canvas).toHaveAttribute('data-header-alignment', 'left')

    // Move Education up directly past the hidden Achievements section so it swaps visibly with Summary
    const educationToolbar = screen.getByRole('toolbar', { name: 'Education section actions' })
    fireEvent.click(within(educationToolbar).getByRole('button', { name: 'Move Education up' }))
    expect(renderedIds()).toEqual(['education', 'summary', 'skills'])

    // Hide Skills directly from canvas, then restore it from the hidden sections recovery tray
    const skillsToolbar = screen.getByRole('toolbar', { name: 'Skills section actions' })
    fireEvent.click(within(skillsToolbar).getByRole('button', { name: 'Hide Skills section' }))
    expect(renderedIds()).toEqual(['education', 'summary'])

    const hiddenTray = screen.getByRole('region', { name: 'Hidden resume sections' })
    fireEvent.click(within(hiddenTray).getByRole('button', { name: 'Show Skills section' }))
    expect(renderedIds()).toEqual(['education', 'summary', 'skills'])

    // Clicking Edit on Education while Customize design is open jumps back to Edit content -> Education
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Education section actions' })).getByRole('button', { name: 'Edit Education' }))
    expect(screen.getByRole('heading', { name: 'Education' })).toBeInTheDocument()
  })

  it('supports Phase 3 click-to-edit entries/bullets, inline heading rename, and keyboard/drag section reorder', async () => {
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    resume.experience = [
      {
        id: 'exp-1',
        organization: 'Acme Cloud',
        title: 'Backend Engineer',
        bullets: [
          { id: 'exp-b1', text: 'Built resilient APIs.' },
          { id: 'exp-b2', text: 'Cut p99 latency by 40%.' },
        ],
      },
    ]
    resume.education = [
      {
        id: 'edu-1',
        institution: 'State University',
        credential: 'B.S. Computer Science',
        details: [],
      },
    ]
    resume.section_layout = [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: false },
      { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
      { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
    ]
    resume.section_order = ['summary', 'achievements', 'experience', 'education', 'skills']
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))
    mocks.previewManualResumePdf.mockResolvedValue({
      blob: new Blob(['%PDF-1'], { type: 'application/pdf' }),
      filename: 'resume.pdf',
      pageCount: 1,
      templateVersion: 'standard-v2',
      warning: null,
    })

    renderPage('/resume/resume-1')
    await screen.findByLabelText('Full name')

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const renderedIds = () => Array.from(canvas.querySelectorAll('[data-canvas-section]')).map((el) =>
      el.getAttribute('data-canvas-section'),
    )
    expect(renderedIds()).toEqual(['summary', 'experience', 'education', 'skills'])

    // Double-click a specific Experience bullet on canvas -> opens Experience tab and focuses exact bullet textarea
    const targetBullet = canvas.querySelector('[data-canvas-bullet="exp-b2"]') as HTMLElement
    fireEvent.doubleClick(targetBullet)

    const bulletTextarea = screen.getByLabelText('Experience bullets 2')
    expect(bulletTextarea).toHaveValue('Cut p99 latency by 40%.')
    expect(bulletTextarea).toHaveFocus()

    // Click inline Edit pill on Education entry -> switches to Education and focuses Institution input
    fireEvent.click(within(canvas).getByRole('button', { name: 'Edit State University entry' }))
    const institutionInput = screen.getByLabelText('Institution')
    expect(institutionInput).toHaveValue('State University')
    expect(institutionInput).toHaveFocus()

    // Moving focus to another input inside the entry and typing must NOT steal focus back to Institution
    const credentialInput = screen.getByLabelText('Credential')
    credentialInput.focus()
    fireEvent.change(credentialInput, { target: { value: 'B.S. Computer Science (Honors)' } })
    expect(credentialInput).toHaveFocus()

    // Pinning a canvas section and pressing Escape unpins it cleanly
    const summaryCanvasBlock = canvas.querySelector('[data-canvas-section="summary"]') as HTMLElement
    fireEvent.click(summaryCanvasBlock)
    expect(summaryCanvasBlock).toHaveAttribute('data-pinned', 'true')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(summaryCanvasBlock).toHaveAttribute('data-pinned', 'false')

    // Inline rename Experience heading directly on the canvas -> syncs both canvas and editor tab nav
    const expSection = canvas.querySelector('[data-canvas-section="experience"]') as HTMLElement
    fireEvent.doubleClick(expSection.querySelector('[data-canvas-heading="true"]') as HTMLElement)
    const renameInput = screen.getByLabelText('Rename Experience heading')
    fireEvent.change(renameInput, { target: { value: 'Work History' } })
    fireEvent.keyDown(renameInput, { key: 'Enter' })

    expect(within(expSection).getByText('Work History')).toBeInTheDocument()
    expect(
      within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Work History' }),
    ).toBeInTheDocument()

    // Keyboard grab-move-drop on Work History moves it below Education while preserving hidden Achievements
    const dragHandle = within(canvas).getByRole('button', { name: 'Drag to reorder Work History' })
    dragHandle.focus()
    fireEvent.keyDown(dragHandle, { key: ' ' })
    fireEvent.keyDown(dragHandle, { key: 'ArrowDown' })
    fireEvent.keyDown(dragHandle, { key: ' ' })

    expect(renderedIds()).toEqual(['summary', 'education', 'experience', 'skills'])
    expect(
      within(screen.getByRole('region', { name: 'Hidden resume sections' })).getByRole('button', { name: 'Show Achievements section' }),
    ).toBeInTheDocument()

    // Live PDF preview receives the updated section order and custom heading
    await waitFor(() => {
      const calls = mocks.previewManualResumePdf.mock.calls
      const lastDoc = calls[calls.length - 1]?.[1]
      expect(lastDoc?.section_layout?.find((item: { section_id: string }) => item.section_id === 'experience')?.title).toBe('Work History')
      expect(lastDoc?.section_order).toEqual(['summary', 'achievements', 'education', 'experience', 'skills'])
    }, { timeout: 2000 })
  })

  it('supports Phase 4 inline AI bullet rewrites, undo, missing skill chips, and dismiss directly on canvas', async () => {
    const resume = flexibleDocument()
    resume.experience = [
      {
        id: 'exp-1',
        organization: 'Acme Cloud',
        title: 'Backend Engineer',
        bullets: [
          { id: 'exp-b1', text: 'Built backend APIs for analytics.' },
        ],
      },
    ]
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))
    mocks.previewManualResumePdf.mockResolvedValue({
      blob: new Blob(['%PDF-1'], { type: 'application/pdf' }),
      filename: 'resume.pdf',
      pageCount: 1,
      templateVersion: 'standard-v2',
      warning: null,
    })

    editorHandoffStorage('user-1', 'resume', 'resume-1').setItem('guidance', JSON.stringify({
      candidate_name: 'Jane Doe',
      target_role: 'Backend Engineer',
      resume_score: 72,
      ats_score: 70,
      experience_match: 71,
      overall_match: 70,
      interview_probability: 64,
      interview_risk: 'Medium',
      referral_ready: false,
      referral_recommendation: 'Not Yet',
      referral_reason: 'Quantify API throughput.',
      strengths: ['Python'],
      missing_skills: ['Kubernetes'],
      missing_projects: [],
      bullet_improvements: [
        {
          original: 'Built backend APIs for analytics.',
          improved: 'Architected analytics REST APIs handling 25k requests per minute with 99.95% uptime.',
          reason: 'Adds throughput and reliability metrics.',
        },
      ],
      resume_additions: [],
      roadmap: [],
      interview_questions: [],
      company_scoring: null,
      interview_prep: null,
      summary: 'Strong backend foundation.',
    }))

    renderPage('/resume/resume-1')
    await screen.findByLabelText('Full name')

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const aiToggle = screen.getByRole('button', { name: 'Toggle AI highlights' })
    expect(aiToggle).toHaveTextContent('AI tips (2)')

    // Open inline bullet suggestion and apply rewrite right on the canvas
    fireEvent.click(within(canvas).getByRole('button', { name: 'Review AI suggestion for bullet' }))
    expect(screen.getByRole('region', { name: 'AI bullet suggestion' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply rewrite' }))

    expect(within(canvas).getByText(/Architected analytics REST APIs handling 25k requests per minute/)).toBeInTheDocument()
    expect(aiToggle).toHaveTextContent('AI tips (1)')

    // Undo restores the original bullet and brings back the highlight
    fireEvent.click(screen.getByRole('button', { name: 'Undo last AI edit' }))
    expect(within(canvas).getByText('Built backend APIs for analytics.')).toBeInTheDocument()
    expect(aiToggle).toHaveTextContent('AI tips (2)')

    // Expand missing skills on canvas and add Kubernetes in 1 click
    fireEvent.click(within(canvas).getByRole('button', { name: /\+ 1 suggested skill/ }))
    fireEvent.click(within(canvas).getByRole('button', { name: 'Add Kubernetes to Skills' }))
    expect(within(canvas).getByText(/Python, Kubernetes\./)).toBeInTheDocument()
    expect(aiToggle).toHaveTextContent('AI tips (1)')

    // Dismiss the remaining bullet rewrite -> AI tips button disappears cleanly
    fireEvent.click(within(canvas).getByRole('button', { name: 'Review AI suggestion for bullet' }))
    const canvasSuggestionPopover = screen.getByRole('region', { name: 'AI bullet suggestion' })
    fireEvent.click(within(canvasSuggestionPopover).getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('button', { name: 'Toggle AI highlights' })).not.toBeInTheDocument()

    // Live PDF preview receives the newly added Kubernetes skill
    await waitFor(() => {
      const calls = mocks.previewManualResumePdf.mock.calls
      const lastDoc = calls[calls.length - 1]?.[1]
      expect(lastDoc?.skills?.[0]?.skills).toContain('Kubernetes')
    }, { timeout: 2000 })

    editorHandoffStorage('user-1', 'resume', 'resume-1').removeItem('guidance')
  })

  it('applies typography and accent updates from the right-edge design icon rail while keeping the content editor open', async () => {
    auth.status.flexible_resume_builder_available = true
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const resume = flexibleDocument()
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-rail-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))

    renderPage('/resume/resume-rail-1')
    const canvas = await screen.findByTestId('interactive-resume-canvas')
    expect(screen.getByTestId('design-icon-rail')).toBeInTheDocument()
    // Content editor remains open right beside the preview & icon rail
    expect(screen.getByLabelText('Full name')).toBeInTheDocument()

    // Open Type flyout from the rail and type a custom 9.5pt size
    fireEvent.click(screen.getByRole('button', { name: 'Typography and text size' }))
    fireEvent.change(screen.getByLabelText('Rail text size in pt'), { target: { value: '9.5' } })
    expect(canvas).toHaveAttribute('data-font-size', '9.5')
    expect(canvas).toHaveAttribute('data-font-size-pt', '9.5')

    // Open Color flyout and switch accent to Forest while editor stays visible
    fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail Forest accent' }))
    expect(canvas).toHaveAttribute('data-accent-color', 'forest')
    expect(screen.getByLabelText('Full name')).toBeInTheDocument()

    // Undo from the rail reverts the accent color back to layout default while preserving 9.5pt
    fireEvent.click(screen.getByRole('button', { name: 'Undo design change from rail' }))
    expect(canvas).toHaveAttribute('data-accent-color', 'black')
    expect(canvas).toHaveAttribute('data-font-size-pt', '9.5')
  })

  it('provides a compact Writing tip toggle, resizable split-pane divider, and streamlined top bar', async () => {
    localStorage.removeItem('resumeEditor_splitRatio')
    const resume = flexibleDocument()
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-ui-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    }))

    renderPage('/resume/resume-ui-1')
    await screen.findByLabelText('Full name')

    // #1 Compact Writing tip starts collapsed and toggles open on click, then closes on tab switch
    const tipButton = screen.getByRole('button', { name: 'Writing tip' })
    expect(tipButton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('note', { name: 'Section writing tip' })).not.toBeInTheDocument()
    fireEvent.click(tipButton)
    expect(tipButton).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('note', { name: 'Section writing tip' })).toHaveTextContent(/Add the details a recruiter/)
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Experience' }))
    expect(screen.getByRole('button', { name: 'Writing tip' })).toHaveAttribute('aria-expanded', 'false')

    // #3 Resizable split-pane divider adjusts width via keyboard and resets on double-click
    const splitter = screen.getByTestId('editor-split-handle')
    expect(splitter).toHaveAttribute('aria-valuenow', '45')
    fireEvent.keyDown(splitter, { key: 'ArrowRight' })
    expect(splitter).toHaveAttribute('aria-valuenow', '47')
    fireEvent.keyDown(splitter, { key: 'Home' })
    expect(splitter).toHaveAttribute('aria-valuenow', '32')
    fireEvent.doubleClick(splitter)
    expect(splitter).toHaveAttribute('aria-valuenow', '45')

    // #5 Clean header keeps accessible Back link and Resume tools group without noisy uppercase eyebrow
    expect(screen.getByRole('link', { name: 'Back to my resumes' })).toHaveAttribute('href', '/resume-editor')
    expect(screen.queryByText('Resume tools')).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Resume tools' })).toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('button', { name: 'Import resume' }))

    await waitFor(() => expect(mocks.uploadResumeSource).toHaveBeenCalledWith('report-1', file))
    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
  })

  it('keeps a failed source upload on the retry form', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor({
      status: 'source_required',
      source_data: null,
      document: null,
    }))
    mocks.uploadResumeSource.mockRejectedValue(new Error('We could not read enough content from this resume. Try another file or start from scratch.'))
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Upload the source resume again' })).toBeInTheDocument()
    const file = new File(['Synthetic resume content long enough to parse.'], 'resume.txt', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText('Original resume'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Import resume' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('could not read enough content')
    expect(screen.getByRole('link', { name: 'Start a blank resume instead' })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('heading', { name: 'Upload the source resume again' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Could not open the resume editor' })).not.toBeInTheDocument()
  })

  it('allows a report owner with saved resumes to select and link an existing saved resume', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor({
      status: 'source_required',
      source_data: null,
      document: null,
    }))
    mocks.getManualResumes.mockResolvedValue([
      {
        id: 'saved-1',
        display_name: 'Jane Doe - Senior Dev',
        updated_at: '2026-10-06T12:00:00Z',
        created_at: '2026-10-06T10:00:00Z',
        template_id: null,
        has_proposals: false,
      },
    ])
    mocks.linkSavedResumeToReport.mockResolvedValue(editor({
      status: 'ready',
      document: document(),
    }))

    renderPage()

    expect(await screen.findByRole('heading', { name: 'Select or upload a resume to edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Saved resumes (1)' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Select saved resume' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Use saved resume' }))

    await waitFor(() => expect(mocks.linkSavedResumeToReport).toHaveBeenCalledWith('report-1', 'saved-1'))
    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))

    await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalledWith(
      'resume-1',
      expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Q. Doe' }) }),
      [],
      1,
      undefined,
    ))
    expect(mocks.getResumeDocument).not.toHaveBeenCalled()
    await waitFor(() => expect(mocks.previewManualResumePdf).toHaveBeenCalled())
    await waitFor(() => expect(mocks.downloadManualResumePdf).toHaveBeenCalledWith(
      'resume-1',
      expect.objectContaining({ contact: expect.objectContaining({ full_name: 'Jane Q. Doe' }) }),
      [],
      undefined,
    ))
    expect(mocks.previewResumePdf).not.toHaveBeenCalled()
    expect(mocks.downloadResumePdf).not.toHaveBeenCalled()
  })

  it('analyzes a job link and routes guidance to the right manual editor section', async () => {
    const resume = document()
    resume.experience = [{
      id: 'experience-1',
      organization: 'Example Corp',
      title: 'Software Engineer',
      bullets: [{ id: 'experience-bullet-1', text: 'Built backend services.' }],
    }]
    mocks.getManualResume.mockResolvedValue(editor({
      resume_id: 'resume-1',
      report_id: null,
      source_data: resume,
      document: resume,
    }))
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
      bullet_improvements: [{
        original: 'Built backend services.',
        improved: 'Built backend services supporting 20,000 monthly requests.',
        reason: 'Add measurable scope only after verifying the number.',
      }],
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

    const tools = await screen.findByRole('group', { name: 'Resume tools' })
    fireEvent.click(within(tools).getByRole('button', { name: /AI Tools/i }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Tailor to a job/i }))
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

    const dialog = screen.getByRole('dialog', { name: 'Tailor resume to a job' })
    expect(within(dialog).getByRole('button', { name: 'Review Experience suggestions' })).toHaveTextContent('1')
    expect(within(dialog).getByRole('button', { name: 'Review Skills suggestions' })).toHaveTextContent('3')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Review Experience suggestions' }))

    expect(screen.getByText('Built backend services supporting 20,000 monthly requests.')).toBeInTheDocument()
    expect(screen.getByText('Add measurable scope only after verifying the number.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Experience, 1 suggestion' })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: 'Skills, 3 suggestions' })).toHaveTextContent('3')

    fireEvent.click(screen.getByRole('button', { name: 'Skills, 3 suggestions' }))
    expect(screen.getByText('Add Kubernetes only if you have used it.')).toBeInTheDocument()
    expect(screen.getByText('Skills to add if truthful:')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Tailor resume to a job' })).not.toBeInTheDocument()
  })

  it('displays the dynamic ATS score climb when improvements are applied', async () => {
    mocks.getManualResume.mockResolvedValue({
      status: 'ready',
      version: 1,
      template_version: 'standard-v2',
      document: document(),
      proposals: [],
      decisions: [{ proposal_id: 'prop-1', state: 'applied' }],
    })
    editorHandoffStorage('user-1', 'resume', 'resume-1').setItem('guidance', JSON.stringify({
      candidate_name: 'Jane Doe',
      target_role: 'Backend Engineer',
      resume_score: 70,
      ats_score: 69,
      experience_match: 70,
      overall_match: 69,
      interview_probability: 60,
      interview_risk: 'Low',
      referral_ready: true,
      referral_recommendation: 'Ready',
      referral_reason: 'Good fit',
      strengths: ['Python'],
      missing_skills: [],
      missing_projects: [],
      bullet_improvements: [],
      resume_additions: [],
      roadmap: [],
      interview_questions: [],
      company_scoring: null,
      interview_prep: null,
      summary: 'Matches role.',
    }))
    renderPage('/resume/resume-1')

    expect(await screen.findByText('ATS fit: 69%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Re-analyze' })).toBeInTheDocument()
    expect(screen.queryByText(/69% → 74%/)).not.toBeInTheDocument()
    editorHandoffStorage('user-1', 'resume', 'resume-1').removeItem('guidance')
  })
})

describe('ResumeEditorPage guest mode', () => {
  it.each(['/resume/example', '/report/example/resume'])('preserves private editor intent for %s', async path => {
    auth.user = null
    const destination = path + '?tab=preview#education'
    renderPage(destination)
    expect(await screen.findByRole('heading', { name: 'Sign in to open this resume' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(auth.signIn).toHaveBeenCalledWith(destination)
    expect(mocks.getManualResume).not.toHaveBeenCalled()
    expect(mocks.getResumeDocument).not.toHaveBeenCalled()
  })

  it('lets a guest build and download a resume through the same editor, without signing in', async () => {
    auth.user = null
    mocks.createGuestResume.mockResolvedValue({ template_version: 'standard-v2', document: document() })
    renderPage('/resume-editor/guest')

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Doe' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create resume and continue' }))

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Education' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Skills' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(mocks.downloadGuestResumePdf).toHaveBeenCalled())
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('recovers guest edits and section on Back, and allows a fresh start', async () => {
    auth.user = null
    mocks.createGuestResume.mockResolvedValue({ template_version: 'standard-v2', document: document() })
    const guestSession = { current: null as GuestEditorSnapshot | null }
    const router = createMemoryRouter([
      { path: '/resume-editor/guest', element: <ResumeEditorPage guestSession={guestSession} /> },
      { path: '/resume-editor', element: <div>Resume list</div> },
    ], { initialEntries: ['/resume-editor/guest'] })
    render(<RouterProvider router={router} />)
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Doe' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create resume and continue' }))
    await screen.findByRole('heading', { name: "Jane Doe's resume" })
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Edited draft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Next: Education' }))
    fireEvent.click(screen.getByRole('link', { name: 'Back to my resumes' }))
    await screen.findByText('Resume list')
    await act(() => router.navigate(-1))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue editing' }))
    expect(screen.getByText('Section 2 of 8 · Education')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Previous: Contact' }))
    expect(screen.getByLabelText('Full name')).toHaveValue('Edited draft')
    expect(mocks.createGuestResume).toHaveBeenCalledTimes(1)
    expect(mocks.saveManualResume).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Back to my resumes' }))
    await act(() => router.navigate(-1))
    fireEvent.click(await screen.findByRole('button', { name: 'Start a new resume' }))
    expect(screen.getByLabelText('Full name')).toHaveValue('')
  })

  it('sends a guest to sign in when choosing an account-only action and preserves the draft', async () => {
    auth.user = null
    window.history.pushState({}, '', '/resume-editor/guest')
    mocks.createGuestResume.mockResolvedValue({ template_version: 'standard-v2', document: document() })
    renderPage('/resume-editor/guest')

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jane Doe' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create resume and continue' }))
    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Save to account/ }))

    expect(auth.signIn).toHaveBeenCalledWith('/resume-editor/guest')
    expect(mocks.saveManualResume).not.toHaveBeenCalled()
    expect(JSON.parse(window.sessionStorage.getItem('resumeEditor_pendingDraft') ?? 'null')).toMatchObject({
      contact: { full_name: 'Jane Doe' },
    })
    expect(window.sessionStorage.getItem('resumeEditor_pendingAction')).toBe('save')
  })

  it('sends a signed-in visitor on the guest route straight to the account creation flow', async () => {
    renderPage('/resume-editor/guest')

    expect(await screen.findByText('New resume')).toBeInTheDocument()
    expect(mocks.createGuestResume).not.toHaveBeenCalled()
  })

  it.each([
    ['Import an existing resume', 'upload'],
    ['Start from Career Vault', 'vault'],
  ])('returns to the chosen method after selecting %s', (label, method) => {
    auth.user = null
    renderPage('/resume-editor/guest')
    const action = screen.getByRole('button', { name: label })
    expect(action).toHaveAccessibleDescription('Sign-in required for these options.')
    fireEvent.click(action)
    expect(auth.signIn).toHaveBeenCalledWith(`/resume-editor/new?start=${method}`)
    expect(mocks.createGuestResume).not.toHaveBeenCalled()
    expect(mocks.importGuestResume).not.toHaveBeenCalled()
  })

  it('keeps the name when a guest draft cannot be created and allows a retry', async () => {
    auth.user = null
    mocks.createGuestResume.mockRejectedValueOnce(new Error('Please try again.'))
    renderPage('/resume-editor/guest')
    const input = screen.getByRole('textbox', { name: 'Full name' })
    const create = screen.getByRole('button', { name: 'Create resume and continue' })
    expect(create).toBeDisabled()
    fireEvent.change(input, { target: { value: '  Jane Doe  ' } })
    fireEvent.click(create)
    expect(await screen.findByRole('alert')).toHaveTextContent('Please try again.')
    expect(input).toHaveValue('  Jane Doe  ')
    expect(create).toBeEnabled()
    expect(mocks.createGuestResume).toHaveBeenCalledWith('Jane Doe')
  })

})

describe('ResumeEditorPage 1-click applied suggestions from report', () => {
  it('adopts applied draft from sessionStorage, switches to target section, highlights bullet, and clears on save', async () => {
    const baseResume = document()
    baseResume.experience = [
      {
        id: 'exp-1',
        title: 'Software Engineer',
        organization: 'Microsoft',
        title_bold: false,
        bullets: [
          { id: 'bullet-1', text: 'Old bullet text' },
        ],
      },
    ]

    mocks.getResumeDocument.mockResolvedValue(editor({ document: baseResume, source_data: baseResume }))
    mocks.saveResumeDocument.mockResolvedValue(editor({ document: baseResume, source_data: baseResume, version: 2 }))

    const updatedResume = structuredClone(baseResume)
    updatedResume.experience[0].bullets[0].text = 'Owned end-to-end implementation of distributed caching.'

    editorHandoffStorage('user-1', 'report', 'report-1').setItem('appliedDraft', JSON.stringify({
      reportId: 'report-1',
      document: updatedResume,
      updatedAt: Date.now(),
    }))
    editorHandoffStorage('user-1', 'report', 'report-1').setItem('highlight', JSON.stringify({
      section: 'experience',
      bulletId: 'bullet-1',
      snippet: 'Owned end-to-end implementation of distributed caching.',
    }))

    renderPage('/report/report-1/resume')

    // Wait for document to load and section to be Experience
    expect(await screen.findByRole('button', { name: 'Add experience' })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Owned end-to-end implementation of distributed caching.')).toBeInTheDocument()

    // Bullet container should have data-bullet-id="bullet-1"
    const targetElement = window.document.querySelector('[data-bullet-id="bullet-1"]')
    expect(targetElement).toBeInTheDocument()

    // Wait for the highlight effect (150ms timeout in ResumeSectionEditor)
    await waitFor(() => {
      expect(targetElement).toHaveClass('ring-2')
      expect(targetElement).toHaveClass('ring-emerald-500')
    })

    // Click Save to account, confirm in modal
    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(mocks.saveResumeDocument).toHaveBeenCalled()
      expect(editorHandoffStorage('user-1', 'report', 'report-1').getItem('appliedDraft')).toBeNull()
    })
  })

  it('manages custom sections through top-level navigation tabs and supports jump from sections list', async () => {
    const resume = flexibleDocument()
    const loaded = editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    })
    mocks.getManualResume.mockResolvedValue(loaded)
    auth.status.flexible_resume_builder_available = true
    renderPage('/resume/resume-1')

    expect(await screen.findByRole('button', { name: 'Sections' })).toBeInTheDocument()

    // 1. Click "+ Add section" in top tabs navigation
    fireEvent.click(screen.getByRole('button', { name: 'Add section' }))

    // Active tab switches immediately to the new custom section
    expect(screen.getByLabelText('Section heading in PDF')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Custom section' })).toHaveAttribute('aria-current', 'step')

    // 2. Rename heading in PDF -> tab updates in real-time
    fireEvent.change(screen.getByLabelText('Section heading in PDF'), {
      target: { value: 'Speaking Engagements' },
    })
    expect(screen.getByRole('button', { name: 'Speaking Engagements' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speaking Engagements' })).toHaveAttribute('aria-current', 'step')

    // 3. Navigate to Sections tab
    fireEvent.click(screen.getByRole('button', { name: 'Sections' }))
    expect(screen.getByRole('button', { name: 'Sections' })).toHaveAttribute('aria-current', 'step')

    // Sections list shows Speaking Engagements with "Edit content →" button
    const editContentBtn = screen.getByRole('button', { name: 'Edit content →' })
    expect(editContentBtn).toBeInTheDocument()
    fireEvent.click(editContentBtn)

    // Jumps back to the custom section tab
    expect(screen.getByRole('button', { name: 'Speaking Engagements' })).toHaveAttribute('aria-current', 'step')
    expect(screen.getByLabelText('Section heading in PDF')).toHaveValue('Speaking Engagements')

    // 4. Delete section from within its editor tab
    fireEvent.click(screen.getByRole('button', { name: /Delete section/i }))

    // Tab is removed from top nav, navigated back to Sections
    expect(screen.queryByRole('button', { name: 'Speaking Engagements' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sections' })).toHaveAttribute('aria-current', 'step')
  })

  it('reflects customized built-in section titles in top navigation tabs and falls back to default when empty', async () => {
    const resume = flexibleDocument()
    const loaded = editor({
      resume_id: 'resume-1',
      report_id: null,
      template_version: 'standard-v2',
      presentation: professionalPresentation(),
      source_data: resume,
      document: resume,
    })
    mocks.getManualResume.mockResolvedValue(loaded)
    auth.status.flexible_resume_builder_available = true
    renderPage('/resume/resume-1')

    expect(await screen.findByRole('button', { name: 'Achievements' })).toBeInTheDocument()

    // 1. Navigate to Achievements tab
    fireEvent.click(screen.getByRole('button', { name: 'Achievements' }))
    expect(screen.getByRole('button', { name: 'Achievements' })).toHaveAttribute('aria-current', 'step')
    expect(screen.getByRole('heading', { name: 'Achievements' })).toBeInTheDocument()

    // 2. Rename heading in PDF to "Achiev"
    const headingInput = screen.getByLabelText('Section heading in PDF for Achievements')
    fireEvent.change(headingInput, { target: { value: 'Achiev' } })

    // Top tab immediately reflects "Achiev"
    expect(screen.getByRole('button', { name: 'Achiev' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Achiev' })).toHaveAttribute('aria-current', 'step')
    expect(screen.getByRole('heading', { name: 'Achiev' })).toBeInTheDocument()

    // 3. Clear heading -> top tab falls back to default "Achievements"
    fireEvent.change(headingInput, { target: { value: '' } })
    expect(screen.getByRole('button', { name: 'Achievements' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Achievements' })).toHaveAttribute('aria-current', 'step')
    expect(screen.getByRole('heading', { name: 'Achievements' })).toBeInTheDocument()

    // 4. Reset to default restores original heading value
    fireEvent.change(headingInput, { target: { value: 'Awards & Honors' } })
    expect(screen.getByRole('button', { name: 'Awards & Honors' })).toBeInTheDocument()
    const resetButton = screen.getByRole('button', { name: 'Reset to default ("Achievements")' })
    fireEvent.click(resetButton)
    expect(screen.getByRole('button', { name: 'Achievements' })).toBeInTheDocument()
  })

  it('displays the Career Vault gap banner with missing fields and syncs updates back to vault', async () => {
    mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1' }))
    mocks.previewManualResumePdf.mockResolvedValue({ blob: new Blob(['pdf']), notModified: false, pageCount: 1, warning: null })
    mocks.getCareerVault.mockResolvedValue({ revision: 'first', raw_content: 'Candidate: Jane Doe\nExisting notes', updated_at: '2026-01-01' })
    mocks.updateCareerVault.mockResolvedValue({ raw_content: 'Updated', updated_at: '2026-01-01' })

    sessionStorage.setItem(
      'resumeEditor_vaultGeneration_resume-1',
      JSON.stringify({
        missing_fields: ['phone', 'linkedin'],
        matched_competencies: ['Distributed Systems'],
        vault_bullets_used: 5,
      })
    )

    renderPage('/resume/resume-1')

    expect(await screen.findByRole('region', { name: 'Career Vault synthesis notice' })).toBeInTheDocument()
    expect(screen.getByText(/2 profile fields are missing/)).toBeInTheDocument()
    expect(screen.getByText(/phone, linkedin/)).toBeInTheDocument()

    // Click "Save updates to Career Vault"
    const syncBtn = screen.getByRole('button', { name: /Save updates to Career Vault/ })
    fireEvent.click(syncBtn)

    await waitFor(() => {
      expect(mocks.getCareerVault).toHaveBeenCalled()
      expect(mocks.updateCareerVault).toHaveBeenCalled()
      expect(mocks.updateCareerVault).toHaveBeenCalledWith(
        expect.not.stringContaining('### Updated Profile Details'), 'first'
      )
      expect(screen.getByText('Saved to Career Vault!')).toBeInTheDocument()
    })

    // Click dismiss
    const dismissBtn = screen.getByRole('button', { name: 'Dismiss Career Vault notice' })
    fireEvent.click(dismissBtn)

    expect(screen.queryByRole('region', { name: 'Career Vault synthesis notice' })).not.toBeInTheDocument()
    expect(sessionStorage.getItem('resumeEditor_vaultGeneration_resume-1')).toBeNull()
  })

  it('displays error notice when sync to vault fails', async () => {
    mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1' }))
    mocks.previewManualResumePdf.mockResolvedValue({ blob: new Blob(['pdf']), notModified: false, pageCount: 1, warning: null })
    mocks.getCareerVault.mockResolvedValue({ raw_content: 'Candidate: Jane Doe', updated_at: '2026-01-01' })
    mocks.updateCareerVault.mockRejectedValue(new Error('Network error saving to vault'))

    sessionStorage.setItem(
      'resumeEditor_vaultGeneration_resume-1',
      JSON.stringify({
        missing_fields: ['phone'],
        matched_competencies: ['Architecture'],
        vault_bullets_used: 3,
      })
    )

    renderPage('/resume/resume-1')

    expect(await screen.findByRole('region', { name: 'Career Vault synthesis notice' })).toBeInTheDocument()

    const syncBtn = screen.getByRole('button', { name: /Save updates to Career Vault/ })
    fireEvent.click(syncBtn)

    await waitFor(() => {
      expect(screen.getByText('Network error saving to vault')).toBeInTheDocument()
    })
  })

  it('re-checks Career Vault on refresh button click, syncs missing fields into draft, and clears pending missing banner', async () => {
    mocks.getManualResume.mockResolvedValue(editor({ resume_id: 'resume-1' }))
    mocks.previewManualResumePdf.mockResolvedValue({ blob: new Blob(['pdf']), notModified: false, pageCount: 1, warning: null })
    mocks.getCareerVault.mockResolvedValue({
      raw_content: '# Contact Information\nCandidate: Jane Doe\nEmail: jane@example.com\nPhone: +1 555-123-4567\nLocation: Seattle, WA\n\n# Experience\nSoftware Engineer',
      updated_at: '2026-01-01',
    })

    sessionStorage.setItem(
      'resumeEditor_vaultGeneration_resume-1',
      JSON.stringify({
        missing_fields: ['phone', 'location'],
        matched_competencies: ['Systems'],
        vault_bullets_used: 4,
      })
    )

    renderPage('/resume/resume-1')

    expect(await screen.findByRole('region', { name: 'Career Vault synthesis notice' })).toBeInTheDocument()
    expect(screen.getByText(/2 profile fields are missing/)).toBeInTheDocument()

    // Find and click the "Re-check Vault" button
    const refreshBtn = screen.getByRole('button', { name: /Re-check Vault/ })
    expect(refreshBtn).toBeInTheDocument()
    fireEvent.click(refreshBtn)

    await waitFor(() => {
      expect(mocks.getCareerVault).toHaveBeenCalled()
      expect(screen.getByText(/Synced phone, location from Career Vault/)).toBeInTheDocument()
    })

    // The missing fields banner now transitions to tailored accomplishments because all contact fields are present
    await waitFor(() => {
      expect(screen.getByText(/Tailored with 4 accomplishments/)).toBeInTheDocument()
    })
  })

  it('supports inline Career Vault drawer insert with Undo, per-bullet AI rewrite, and Summary drafter', async () => {
    const docWithExp: StructuredResume = {
      ...document(),
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Backend Engineer',
          bullets: [{ id: 'exp-b-1', text: 'Worked on database query performance.' }],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(editor({ document: docWithExp }))
    mocks.getCareerVault.mockResolvedValue({
      raw_content: '## Acme Cloud (2023-2025)\n- Scaled PostgreSQL indexing to 2M daily queries, cutting p99 latency by 45%.',
      updated_at: '2026-01-01T00:00:00Z',
    })
    mocks.rewriteBulletInline.mockResolvedValue({
      original: 'Worked on database query performance.',
      improved: 'Optimized PostgreSQL indexing across 2M daily queries, cutting p99 latency by 45%.',
      reason: 'Wove verified Career Vault metrics into this bullet.',
      vault_excerpt: 'Scaled PostgreSQL indexing to 2M daily queries, cutting p99 latency by 45%.',
      metrics_added: ['2M daily queries', '45% latency cut'],
      used_vault: true,
    })
    mocks.draftSummaryInline.mockResolvedValue({
      summary: 'Backend Engineer specializing in Python and PostgreSQL who scaled indexing to 2M daily queries and cut p99 latency by 45%.',
      reason: 'Grounded in your resume and Career Vault.',
      highlights_used: ['2M daily queries'],
      used_vault: true,
    })

    renderPage()
    await screen.findByLabelText('Full name')

    // 1. Switch to Experience and run inline per-bullet AI rewrite
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Experience' }))
    fireEvent.click(screen.getByRole('button', { name: 'AI rewrite Experience bullets 1' }))
    fireEvent.click(screen.getByRole('button', { name: /Add Vault metric/i }))

    expect(await screen.findByText(/Optimized PostgreSQL indexing across 2M daily queries/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply rewrite' }))
    expect(screen.getByLabelText('Experience bullets 1')).toHaveValue(
      'Optimized PostgreSQL indexing across 2M daily queries, cutting p99 latency by 45%.',
    )

    // 2. Open Career Vault drawer from header and 1-click Insert a Vault highlight, then Undo
    fireEvent.click(screen.getByRole('button', { name: 'Career Vault' }))
    expect(await screen.findByText(/Scaled PostgreSQL indexing to 2M daily queries/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Insert' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close Career Vault drawer' }))
    expect(screen.getByLabelText('Experience bullets 2')).toHaveValue(
      'Scaled PostgreSQL indexing to 2M daily queries, cutting p99 latency by 45%.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo AI' }))
    expect(screen.queryByLabelText('Experience bullets 2')).not.toBeInTheDocument()

    // 3. Switch to Summary and 1-click Draft from Vault & Resume
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Summary' }))
    fireEvent.click(screen.getByRole('button', { name: /Draft from Vault & Resume/i }))
    expect(await screen.findByRole('region', { name: 'AI summary draft preview' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply summary' }))
    expect(screen.getByLabelText('Professional summary')).toHaveValue(
      'Backend Engineer specializing in Python and PostgreSQL who scaled indexing to 2M daily queries and cut p99 latency by 45%.',
    )
  })

  it('persists unified Review & upgrade Vault results inline in the editor and header after closing the modal', async () => {
    const docWithExp: StructuredResume = {
      ...document(),
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Backend Engineer',
          bullets: [{ id: 'exp-b-1', text: 'Worked on backend services.' }],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(editor({ document: docWithExp }))
    mocks.upgradeResumeWithVault.mockResolvedValue({
      vault_word_count: 140,
      upgrades: [
        {
          bullet_id: 'exp-b-1',
          section: 'experience',
          entry_title: 'Acme Cloud',
          original: 'Worked on backend services.',
          improved: 'Architected Go backend services handling 2M daily requests at 99.98% uptime.',
          metrics_added: ['2M daily requests'],
          jd_alignment_reason: 'Proves production scale.',
          vault_source_excerpt: 'Handled 2M daily requests at 99.98% uptime.',
        },
      ],
      recommended_additions: [],
      metric_prompts: [],
    })

    renderPage()
    await screen.findByLabelText('Full name')

    fireEvent.click(screen.getByRole('button', { name: 'Review suggestions' }))

    await waitFor(() => expect(mocks.upgradeResumeWithVault).toHaveBeenCalled())
    fireEvent.keyDown(window, { key: 'Escape' })

    fireEvent.click(await screen.findByRole('button', { name: 'Review suggestions (1)' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Review suggestions' }))
    expect(dialog.getByText('Handled 2M daily requests at 99.98% uptime.')).toBeInTheDocument()
    fireEvent.click(dialog.getByRole('button', { name: 'Edit wording' }))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'Handled 3M daily requests.' } })
    expect(dialog.getByRole('note')).toHaveTextContent('Check 3M')
    fireEvent.click(dialog.getByRole('button', { name: 'Apply edit' }))
    expect(dialog.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }))
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: /^Experience/ }))
    expect(screen.getByLabelText('Experience bullets 1')).toHaveValue('Handled 3M daily requests.')
  })

  it('uses adaptive 2-click flow beside the 2 pages badge: Fit to 1 page first, then AI trim bullets if still 2 pages', async () => {
    auth.status.resume_template_gallery_available = true
    auth.status.resume_style_panel_available = true
    const longBullet =
      'Worked closely with multiple different backend teams in order to successfully design and implement a distributed caching layer utilizing Redis and PostgreSQL, cutting p99 latency by 45% across 2M daily queries.'
    const trimmedBullet =
      'Partnered with backend teams to build a Redis and PostgreSQL caching layer, cutting p99 latency by 45% across 2M daily queries.'

    const docWithLongBullet: StructuredResume = {
      ...document(),
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Backend Engineer',
          bullets: [{ id: 'exp-long-1', text: longBullet }],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(
      editor({
        document: docWithLongBullet,
        presentation: professionalPresentation(),
      }),
    )
    mocks.previewResumePdf.mockResolvedValue({
      url: 'blob:two-pages',
      pageCount: 2,
      warning: 'two_pages',
      etag: '"two-pages"',
    })
    mocks.trimLongBullets.mockResolvedValue({
      proposals: [
        {
          bullet_id: 'exp-long-1',
          section: 'experience',
          entry_title: 'Acme Cloud',
          original: longBullet,
          trimmed: trimmedBullet,
          chars_saved: 82,
          estimated_lines_saved: 1.0,
          preserved_metrics: ['45%', '2M'],
          reason: 'Removed filler phrasing while keeping all metrics.',
        },
      ],
      total_chars_saved: 82,
      estimated_lines_saved: 1.0,
      summary: 'Trimmed 1 long bullet, saving roughly 1.0 lines while keeping all metrics.',
    })

    renderPage()
    expect(await screen.findByText('2 pages')).toBeInTheDocument()

    // Click 1: before minimum layout is applied, shows Fit to 1 page (no AI trim call yet)
    expect(screen.queryByRole('button', { name: 'AI trim bullets' })).not.toBeInTheDocument()
    const fitButtons = screen.getAllByRole('button', { name: 'Fit to 1 page' })
    fireEvent.click(fitButtons[0])
    expect(mocks.trimLongBullets).not.toHaveBeenCalled()

    // Immediately shows Checking fit... while the new PDF page count is compiling
    expect(await screen.findAllByRole('button', { name: 'Checking fit...' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'AI trim bullets' })).not.toBeInTheDocument()

    // Click 2: once PDF confirms it is still 2 pages -> same button becomes AI trim bullets
    const trimButtons = await screen.findAllByRole('button', { name: 'AI trim bullets' }, { timeout: 2500 })
    expect(screen.queryByRole('button', { name: 'Fit to 1 page' })).not.toBeInTheDocument()
    fireEvent.click(trimButtons[0])

    const trimBar = await screen.findByRole('region', { name: 'AI trim summary' })
    expect(within(trimBar).getByText(/AI Trim ready for 1 long bullet/i)).toBeInTheDocument()

    // Apply all trims in 1 click and verify Experience bullet updated + Undo restores original
    fireEvent.click(within(trimBar).getByRole('button', { name: 'Apply all (1)' }))
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: 'Experience' }))
    expect(screen.getByLabelText('Experience bullets 1')).toHaveValue(trimmedBullet)

    fireEvent.click(screen.getByRole('button', { name: 'Undo AI' }))
    expect(screen.getByLabelText('Experience bullets 1')).toHaveValue(longBullet)
  })

  it('supports multi-step Undo / Redo via header buttons and Cmd/Ctrl+Z and prompts 2-way Vault sync on save', async () => {
    const docWithExp: StructuredResume = {
      ...document(),
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Backend Engineer',
          bullets: [
            { id: 'exp-b-1', text: 'Cut p99 API latency by 45% across 2M daily requests.' },
          ],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(editor({ document: docWithExp }))
    mocks.getCareerVault.mockResolvedValue({ raw_content: '# Existing notes\n- Older work.', updated_at: '2026-01-01' })
    mocks.saveResumeDocument.mockImplementation(
      async (_reportId, savedDocument, decisions) => editor({
        version: 2,
        document: savedDocument,
        decisions,
      }),
    )
    mocks.appendToCareerVault.mockResolvedValue({
      raw_content: '# Existing notes\n- Older work.\n\n## Acme Cloud [Added: 2026-11]\n- Cut p99 API latency by 45% across 2M daily requests.\n',
      added_count: 1,
      skipped_duplicates: 0,
    })

    renderPage()
    const nameInput = await screen.findByLabelText('Full name')

    // Make an edit, then undo and redo via header controls & keyboard shortcut
    fireEvent.change(nameInput, { target: { value: 'Jane Q. Doe' } })
    expect(nameInput).toHaveValue('Jane Q. Doe')

    const historyGroup = screen.getByRole('group', { name: 'Edit history' })
    fireEvent.click(within(historyGroup).getByRole('button', { name: /Undo/i }))
    expect(nameInput).toHaveValue('Jane Doe')

    fireEvent.click(within(historyGroup).getByRole('button', { name: 'Redo' }))
    expect(nameInput).toHaveValue('Jane Q. Doe')

    // Global Ctrl+Z when focus is outside input undoes cleanly
    nameInput.blur()
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(nameInput).toHaveValue('Jane Doe')
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true })
    expect(nameInput).toHaveValue('Jane Q. Doe')

    // Save resume -> triggers 2-way Career Vault sync banner for the unsynced quantified bullet
    fireEvent.click(screen.getByRole('button', { name: 'Save to account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const syncBanner = await screen.findByRole('region', { name: 'Sync new quantified bullets to Career Vault' })
    expect(within(syncBanner).getByText(/1 new quantified bullet/i)).toBeInTheDocument()

    fireEvent.click(within(syncBanner).getByRole('button', { name: 'Sync to Career Vault' }))
    await waitFor(() =>
      expect(mocks.appendToCareerVault).toHaveBeenCalledWith([
        {
          bullet: 'Cut p99 API latency by 45% across 2M daily requests.',
          section: 'experience',
          entry_title: 'Acme Cloud',
        },
      ]),
    )
    expect(await screen.findByText(/Synced 1 quantified bullet to your Career Vault/i)).toBeInTheDocument()
  })

  it('shares active JD across Cover letter, tracks JD keywords live, and saves as a tailored copy', async () => {
    const resume = document()
    const copiedResumeDoc = { ...resume }
    mocks.getManualResume.mockImplementation(async (resumeId: string) =>
      editor({
        resume_id: resumeId,
        report_id: null,
        display_name: resumeId === 'resume-copy-2' ? "Jane Doe's resume - Backend Engineer, Stripe" : "Jane Doe's resume",
        source_data: resume,
        document: resume,
      }),
    )
    mocks.getManualResumeJobGuidance.mockResolvedValue({
      candidate_name: 'Jane Doe',
      target_company: 'Stripe',
      target_role: 'Backend Engineer',
      resume_score: 76,
      ats_score: 74,
      experience_match: 75,
      overall_match: 75,
      interview_probability: 70,
      interview_risk: 'Low',
      referral_ready: true,
      referral_recommendation: 'Ready',
      referral_reason: 'Strong match.',
      strengths: ['Python'],
      missing_skills: ['Redis', 'Kubernetes'],
      missing_projects: [],
      bullet_improvements: [],
      resume_additions: [],
      roadmap: [],
      interview_questions: [],
      company_scoring: null,
      interview_prep: null,
      summary: 'Strong backend alignment.',
    })
    mocks.createManualResume.mockResolvedValue(
      editor({
        resume_id: 'resume-copy-2',
        report_id: null,
        version: 1,
        source_data: copiedResumeDoc,
        document: copiedResumeDoc,
      }),
    )
    mocks.saveManualResume.mockImplementation(async (resumeId, savedDoc, savedDecisions) =>
      editor({
        resume_id: resumeId,
        report_id: null,
        version: 2,
        source_data: savedDoc,
        document: savedDoc,
        decisions: savedDecisions,
      }),
    )

    renderPage('/resume/resume-1')
    await screen.findByLabelText('Full name')

    // 1. Tailor to a job using pasted JD text
    const tools = screen.getByRole('group', { name: 'Resume tools' })
    fireEvent.click(within(tools).getByRole('button', { name: /AI Tools/i }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Tailor to a job/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Paste text' }))
    const jdText = 'Stripe is hiring a Backend Engineer experienced with Python, Redis, and Kubernetes distributed systems.'
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: jdText } })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }))

    // Target job chip appears in header & live JD keyword bar renders
    const targetChip = await screen.findByTestId('active-target-job-chip')
    expect(targetChip).toHaveTextContent('Target: Backend Engineer · Stripe')
    const tailorDialog = screen.getByRole('dialog', { name: 'Tailor resume to a job' })
    fireEvent.click(within(tailorDialog).getAllByRole('button', { name: 'Close' })[0])

    const keywordBar = screen.getByRole('region', { name: 'Live JD keyword coverage' })
    expect(keywordBar).toHaveTextContent('1/3')
    expect(keywordBar).toHaveTextContent('(33%)')

    // 2. Click missing "+ Redis" chip -> keyword bar updates instantaneously to 2/3 (67%)
    fireEvent.click(within(keywordBar).getByRole('button', { name: 'Redis' }))
    expect(keywordBar).toHaveTextContent('2/3')
    expect(keywordBar).toHaveTextContent('(67%)')

    // 3. Open Cover letter modal -> active JD text is pre-filled automatically
    fireEvent.click(within(tools).getByRole('button', { name: /AI Tools/i }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Cover letter/i }))
    const clDialog = screen.getByRole('dialog', { name: 'Cover letter' })
    expect(within(clDialog).getByText(/Pre-filled from your active target job/i)).toBeInTheDocument()
    expect(within(clDialog).getByLabelText('Job description')).toHaveValue(jdText)
    fireEvent.click(within(clDialog).getAllByRole('button', { name: 'Close' })[0])

    // 4. Save as tailored copy leaves original resume untouched and clones into resume-copy-2
    fireEvent.click(within(keywordBar).getByRole('button', { name: 'Save tailored copy' }))
    const saveDialog = screen.getByRole('dialog', { name: 'Save tailored copy' })
    expect(within(saveDialog).getByLabelText('Resume name')).toHaveValue(
      "Jane Doe's resume - Backend Engineer, Stripe",
    )
    fireEvent.click(within(saveDialog).getByRole('button', { name: 'Save new copy' }))

    await waitFor(() => expect(mocks.createManualResume).toHaveBeenCalledWith('Jane Doe'))
    await waitFor(() => expect(mocks.saveManualResume).toHaveBeenCalledWith(
      'resume-copy-2',
      expect.objectContaining({
        skills: expect.arrayContaining([
          expect.objectContaining({ skills: expect.arrayContaining(['Python', 'Redis']) }),
        ]),
      }),
      expect.any(Array),
      1,
      undefined,
    ))
    expect(mocks.renameManualResume).toHaveBeenCalledWith(
      'resume-copy-2',
      "Jane Doe's resume - Backend Engineer, Stripe",
    )
    // Original resume-1 was never overwritten
    expect(mocks.saveManualResume).not.toHaveBeenCalledWith('resume-1', expect.anything(), expect.anything(), expect.anything(), expect.anything())
  })

  it('offers crash-safe local draft recovery on load and lets the user restore or undo it', async () => {
    const savedDoc = document()
    const unsavedDoc: StructuredResume = {
      ...savedDoc,
      contact: { ...savedDoc.contact, full_name: 'Jane Recovered Doe' },
    }
    saveLocalDraftBackup('report-1', {
      savedAt: Date.now() - 120_000,
      baseSignature: 'prev',
      document: unsavedDoc,
      presentation: null,
    })
    mocks.getResumeDocument.mockResolvedValue(editor({ document: savedDoc }))

    renderPage()
    const nameInput = await screen.findByLabelText('Full name')
    expect(nameInput).toHaveValue('Jane Doe')

    const recoveryBanner = await screen.findByRole('region', { name: 'Unsaved local draft recovery' })
    expect(recoveryBanner).toHaveTextContent(/Unsaved local draft found/i)

    fireEvent.click(within(recoveryBanner).getByRole('button', { name: 'Restore draft' }))
    expect(nameInput).toHaveValue('Jane Recovered Doe')
    expect(screen.queryByRole('region', { name: 'Unsaved local draft recovery' })).not.toBeInTheDocument()
    expect(readLocalDraftBackup('report-1')).toBeNull()

    // Undo reverts cleanly back to the saved version
    const historyGroup = screen.getByRole('group', { name: 'Edit history' })
    fireEvent.click(within(historyGroup).getByRole('button', { name: /Undo/i }))
    expect(nameInput).toHaveValue('Jane Doe')
  })

  it('applies all pending inline AI bullet fixes in 1 click as a single Undo AI checkpoint', async () => {
    const docWithTwoBullets: StructuredResume = {
      ...document(),
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Backend Engineer',
          bullets: [
            { id: 'b-1', text: 'Worked on payment APIs.' },
            { id: 'b-2', text: 'Helped migrate database tables.' },
          ],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(editor({ document: docWithTwoBullets }))
    editorHandoffStorage('user-1', 'report', 'report-1').setItem('guidance', JSON.stringify({
      candidate_name: 'Jane Doe',
      target_role: 'Backend Engineer',
      resume_score: 70,
      ats_score: 68,
      experience_match: 70,
      overall_match: 69,
      interview_probability: 65,
      interview_risk: 'Medium',
      referral_ready: false,
      referral_recommendation: 'Not Yet',
      referral_reason: 'Add scale.',
      strengths: ['Python'],
      missing_skills: [],
      missing_projects: [],
      bullet_improvements: [
        {
          original: 'Worked on payment APIs.',
          improved: 'Architected payment APIs handling 50k TPS at 99.99% uptime.',
          reason: 'Adds scale and ownership.',
        },
        {
          original: 'Helped migrate database tables.',
          improved: 'Migrated 12 PostgreSQL tables with zero downtime across 4M rows.',
          reason: 'Quantifies migration scope.',
        },
      ],
      resume_additions: [],
      roadmap: [],
      interview_questions: [],
      company_scoring: null,
      interview_prep: null,
      summary: 'Good start.',
    }))

    renderPage()
    await screen.findByLabelText('Full name')

    fireEvent.click(screen.getByRole('button', { name: 'Review suggestions (2)' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Review suggestions' }))
    fireEvent.click(dialog.getByText('Review all 2 edits'))
    fireEvent.click(dialog.getByRole('button', { name: 'Apply all (2)' }))
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }))

    // Switch to Experience tab and verify both bullets updated
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: /^Experience/ }))
    expect(screen.getByLabelText('Experience bullets 1')).toHaveValue('Architected payment APIs handling 50k TPS at 99.99% uptime.')
    expect(screen.getByLabelText('Experience bullets 2')).toHaveValue('Migrated 12 PostgreSQL tables with zero downtime across 4M rows.')

    // Single click on Undo AI reverts both bullets atomically
    fireEvent.click(screen.getByRole('button', { name: 'Undo AI' }))
    expect(screen.getByLabelText('Experience bullets 1')).toHaveValue('Worked on payment APIs.')
    expect(screen.getByLabelText('Experience bullets 2')).toHaveValue('Helped migrate database tables.')
    expect(screen.getByRole('button', { name: 'Review suggestions (2)' })).toBeInTheDocument()
  })

  it('ignores a Word export that finishes after leaving the document', async () => {
    const exporter = await import('../components/ResumeEditor/resumeDocx')
    const pending = deferred<Blob>()
    const pack = vi.spyOn(exporter, 'resumeDocxBlob').mockReturnValueOnce(pending.promise)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      mocks.getResumeDocument.mockResolvedValue(editor())
      const page = renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'More export formats' }))
      fireEvent.click(screen.getByRole('button', { name: 'Download Word (.docx)' }))
      await waitFor(() => expect(pack).toHaveBeenCalledOnce())
      page.unmount()
      await act(async () => pending.resolve(new Blob(['fixture'])))
      expect(click).not.toHaveBeenCalled()
    } finally {
      pack.mockRestore()
      click.mockRestore()
    }
  })

  it('exports the active resume draft as a formatted Word (.docx) file from the export formats disclosure', async () => {
    mocks.getResumeDocument.mockResolvedValue(editor({ display_name: 'Jane Doe Backend' }))
    const createObjectURL = vi.fn(() => 'blob:resume-docx')
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    renderPage()
    await screen.findByLabelText('Full name')

    const formats = screen.getByRole('button', { name: 'More export formats' })
    expect(screen.queryByRole('button', { name: 'Download Word (.docx)' })).not.toBeInTheDocument()
    fireEvent.click(formats)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Download Word (.docx)' }), { key: 'Escape' })
    expect(formats).toHaveFocus()
    expect(formats).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(formats)
    const docxBtn = screen.getByRole('button', { name: 'Download Word (.docx)' })
    fireEvent.click(docxBtn)

    await waitFor(() => expect(createObjectURL).toHaveBeenCalled())
    const exportedBlob = (createObjectURL.mock.calls[0] as unknown[])?.[0] as Blob
    expect(exportedBlob).toBeInstanceOf(Blob)
    expect(exportedBlob.type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    expect(exportedBlob.size).toBeGreaterThan(2000)
    expect(anchorClick).toHaveBeenCalled()

    anchorClick.mockRestore()
  })

  it('jumps to and highlights the edited section and bullet on Undo, shows 1-click Redo notice, and lets users peek and revert from the history menu', async () => {
    const docWithSections: StructuredResume = {
      ...document(),
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Backend Engineer',
          bullets: [{ id: 'exp-b-1', text: 'Built resilient Python APIs.' }],
        },
      ],
      projects: [
        {
          id: 'proj-1',
          name: 'Agent Memory',
          summary: null,
          links: [],
          technologies: ['Python'],
          bullets: [{ id: 'proj-b-1', text: 'Designed shared memory store.' }],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(editor({ document: docWithSections }))

    const scrollIntoViewSpy = vi.fn()
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = scrollIntoViewSpy

    try {
      renderPage()
      await screen.findByLabelText('Full name')

      const nav = screen.getByRole('navigation', { name: 'Resume sections' })

      // 1. Edit Experience bullet
      fireEvent.click(within(nav).getByRole('button', { name: /^Experience/ }))
      const expBullet = screen.getByLabelText('Experience bullets 1')
      fireEvent.change(expBullet, { target: { value: 'Built resilient Python APIs serving 50k RPS.' } })

      // 2. Switch to Projects tab and edit Project bullet
      fireEvent.click(within(nav).getByRole('button', { name: /^Projects/ }))
      const projBullet = screen.getByLabelText('Project bullets 1')
      fireEvent.change(projBullet, { target: { value: 'Designed distributed shared memory store.' } })

      // 3. Switch to Skills tab (off-tab from both edits) and click Undo
      fireEvent.click(within(nav).getByRole('button', { name: /^Skills/ }))
      const historyGroup = screen.getByRole('group', { name: 'Edit history' })
      scrollIntoViewSpy.mockClear()
      fireEvent.click(within(historyGroup).getByRole('button', { name: /^Undo$/ }))

      // Undo jumps straight to Projects, restores bullet, highlights it, and shows notice with 1-click Redo
      const restoredProjBullet = screen.getByLabelText('Project bullets 1')
      expect(restoredProjBullet).toHaveValue('Designed shared memory store.')
      expect(scrollIntoViewSpy).toHaveBeenCalled()
      const notice = screen.getByTestId('history-transition-notice')
      expect(notice).toHaveTextContent(/Undone:\s*Edited Project bullet/i)

      // 4. Click 1-click Redo on the notice -> restores project edit
      fireEvent.click(within(notice).getByRole('button', { name: 'Redo' }))
      expect(screen.getByLabelText('Project bullets 1')).toHaveValue('Designed distributed shared memory store.')

      // 5. Open Edit history steps menu -> inspect both checkpoints and jump back to Experience edit
      fireEvent.click(within(historyGroup).getByRole('button', { name: 'Edit history steps' }))
      const menu = screen.getByRole('menu', { name: 'Recent edit checkpoints' })
      const expCheckpoint = within(menu).getByRole('menuitem', { name: /Edited Experience bullet/i })
      fireEvent.click(expCheckpoint)

      // Jumps straight back to Experience tab and reverts both edits cleanly
      expect(screen.getByLabelText('Experience bullets 1')).toHaveValue('Built resilient Python APIs.')
      expect(screen.getByTestId('history-transition-notice')).toHaveTextContent(/Reverted 2 edits/i)
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView
    }
  })

  it('surfaces duplicate bullets first in AI trim, removes them in 1 click with Undo AI, and allows opting into LLM trim anyway', async () => {
    const repeated =
      'Owned end-to-end engineering of Pay-As-You-Go and Free Trial experiences across subscription eligibility, RBAC, backend APIs, and telemetry.'
    const docWithDuplicates: StructuredResume = {
      ...document(),
      projects: [
        {
          id: 'proj-dup-1',
          name: 'Billing Platform',
          summary: null,
          links: [],
          technologies: ['Python'],
          bullets: [
            { id: 'proj-b-keep', text: repeated },
            { id: 'proj-b-dup-1', text: repeated },
            { id: 'proj-b-dup-2', text: repeated },
          ],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(
      editor({
        document: docWithDuplicates,
        presentation: {
          template_id: 'professional',
          style_options: {
            font_family: 'lato',
            density: 'compact',
            margin: 0.4,
            heading_style: 'ruled',
            accent_color: 'navy',
            contact_icons: true,
            header_alignment: 'center',
            font_size: 9.5,
            style_revision: 'style-v2',
          },
        },
      }),
    )
    mocks.previewResumePdf.mockResolvedValue({
      url: 'blob:two-pages-dup',
      pageCount: 2,
      warning: 'two_pages',
      etag: '"two-pages-dup"',
    })
    mocks.trimLongBullets.mockResolvedValue({
      proposals: [],
      duplicates: [
        {
          bullet_id: 'proj-b-dup-1',
          section: 'projects',
          entry_id: 'proj-dup-1',
          entry_title: 'Billing Platform',
          text: repeated,
          duplicate_of_bullet_id: 'proj-b-keep',
          duplicate_of_section: 'projects',
          duplicate_of_entry_title: 'Billing Platform',
          match_type: 'exact',
          similarity: 1.0,
          estimated_lines_saved: 2.0,
          reason: 'Exact duplicate of another bullet in Billing Platform.',
        },
        {
          bullet_id: 'proj-b-dup-2',
          section: 'projects',
          entry_id: 'proj-dup-1',
          entry_title: 'Billing Platform',
          text: repeated,
          duplicate_of_bullet_id: 'proj-b-keep',
          duplicate_of_section: 'projects',
          duplicate_of_entry_title: 'Billing Platform',
          match_type: 'exact',
          similarity: 1.0,
          estimated_lines_saved: 2.0,
          reason: 'Exact duplicate of another bullet in Billing Platform.',
        },
      ],
      duplicate_lines_saved: 4.0,
      skipped_llm_for_duplicates: true,
      total_chars_saved: 270,
      estimated_lines_saved: 4.0,
      summary: 'Found 2 duplicate bullets (~4.0 lines saved). Remove repeats first.',
    })

    renderPage()
    const trimButtons = await screen.findAllByRole('button', { name: 'AI trim bullets' })
    fireEvent.click(trimButtons[0])

    const dupRegion = await screen.findByRole('region', { name: 'Duplicate bullets found' })
    expect(within(dupRegion).getByText(/Found 2 duplicate bullets \(~4 lines saved\)/i)).toBeInTheDocument()

    // Opting into LLM trim anyway passes include_llm_when_duplicates: true
    fireEvent.click(within(dupRegion).getByRole('button', { name: 'Trim long bullets anyway' }))
    await waitFor(() =>
      expect(mocks.trimLongBullets).toHaveBeenCalledWith(
        expect.objectContaining({ include_llm_when_duplicates: true }),
      ),
    )

    // Remove both duplicates in 1 click -> only 1 bullet stays in Billing Platform, and Undo AI restores all 3
    fireEvent.click(within(dupRegion).getByRole('button', { name: 'Remove 2 duplicates' }))
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Resume sections' })).getByRole('button', { name: /^Projects/ }))
    expect(screen.getByLabelText('Project bullets 1')).toHaveValue(repeated)
    expect(screen.queryByLabelText('Project bullets 2')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Undo AI' }))
    expect(screen.getByLabelText('Project bullets 3')).toHaveValue(repeated)
  })

  it('resolves ReportView snippet deep links to the exact bullet and tracks real JD keyword coverage without fake ATS score climbs', async () => {
    const docWithProject: StructuredResume = {
      ...document(),
      projects: [
        {
          id: 'proj-deep-1',
          name: 'Search Engine',
          summary: null,
          links: [],
          technologies: ['Python'],
          bullets: [{ id: 'proj-deep-b-1', text: 'Built internal search indexing pipeline.' }],
        },
      ],
    }
    mocks.getResumeDocument.mockResolvedValue(editor({ document: docWithProject }))
    editorHandoffStorage('user-1', 'report', 'report-1').setItem(
      'guidance',
      JSON.stringify({
        ats_score: 70,
        strengths: ['Python'],
        missing_skills: ['Kubernetes', 'Redis'],
        resume_additions: [],
        bullet_improvements: [],
        missing_projects: [],
        target_role: 'Backend Engineer',
      }),
    )
    editorHandoffStorage('user-1', 'report', 'report-1').setItem(
      'highlight',
      JSON.stringify({
        section: 'experience',
        snippet: 'Built internal search indexing pipeline.',
        tone: 'edit',
        nonce: 1,
      }),
    )

    renderPage()

    // Snippet deep link automatically switches to Projects (where the bullet actually lives)
    expect(await screen.findByLabelText('Project bullets 1')).toHaveValue(
      'Built internal search indexing pipeline.',
    )

    // Header badge shows real last-analyzed ATS score (70%) and real JD skill coverage (1/3)
    const atsBadge = screen.getByTestId('live-ats-score-badge')
    const kwBadge = screen.getByTestId('live-keyword-count-badge')
    expect(atsBadge).toHaveTextContent('ATS fit: 70%')
    expect(kwBadge).toHaveTextContent('JD skills: 1/3')
    expect(screen.queryByRole('button', { name: 'Re-analyze' })).not.toBeInTheDocument()

    // Clicking + Kubernetes updates real keyword coverage (2/3 (+1)) and prompts Re-analyze without faking ATS score
    const kwBar = screen.getByRole('region', { name: 'Live JD keyword coverage' })
    fireEvent.click(within(kwBar).getByRole('button', { name: 'Kubernetes' }))
    expect(atsBadge).toHaveTextContent('ATS fit: 70%')
    expect(kwBadge).toHaveTextContent('JD skills: 2/3 (+1)')
    expect(screen.getByRole('button', { name: 'Re-analyze' })).toBeInTheDocument()

    // Undo drops real keyword coverage back to 1/3 and clears the Re-analyze prompt
    fireEvent.click(screen.getByRole('button', { name: 'Undo AI' }))
    expect(atsBadge).toHaveTextContent('ATS fit: 70%')
    expect(kwBadge).toHaveTextContent('JD skills: 1/3')
    expect(screen.queryByRole('button', { name: 'Re-analyze' })).not.toBeInTheDocument()
  })
})