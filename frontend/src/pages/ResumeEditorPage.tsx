import { useEffect, useState } from 'react'
import axios from 'axios'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Briefcase,
  CheckCircle2,
  FileText,
  FolderKanban,
  GraduationCap,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  User,
} from 'lucide-react'
import { Link, useMatch, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import {
  downloadResumePdf,
  downloadManualResumePdf,
  generateCoverLetter,
  getManualResume,
  getManualResumeJobGuidance,
  getResumeDocument,
  previewManualResumePdf,
  previewResumePdf,
  reviewManualResume,
  saveCoverLetter,
  saveManualResume,
  saveResumeDocument,
  upgradeResumeToFlexible,
  uploadResumeSource,
} from '../api/client'
import JobTailoringModal from '../components/ResumeEditor/JobTailoringModal'
import ResumeReviewModal from '../components/ResumeEditor/ResumeReviewModal'
import CoverLetterModal from '../components/ResumeEditor/CoverLetterModal'
import FlexibleSectionsEditor from '../components/ResumeEditor/FlexibleSectionsEditor'
import ResumeDesignPanel from '../components/ResumeEditor/ResumeDesignPanel'
import ResumePreview from '../components/ResumeEditor/ResumePreview'
import ResumeSectionEditor from '../components/ResumeEditor/ResumeSectionEditor'
import { getResumeSectionGuidance } from '../components/ResumeEditor/resumeGuidance'
import type { BuiltInEditorTab, EditorTab } from '../components/ResumeEditor/types'
import { safeLocalFilename } from '../components/ResumeEditor/editorUtils'
import {
  prepareResumeForPreview,
  prepareResumeForSubmission,
  synchronizeResumeSectionOrder,
} from '../components/ResumeEditor/resumeDraft'
import type {
  AnalysisResult,
  CoverLetter,
  ResumeEditorDocument,
  ResumePresentation,
  ResumeProposalDecision,
  ResumeReview,
  ResumeSection,
  StructuredResume,
} from '../types'

const BASE_TABS: Array<{ id: BuiltInEditorTab; label: string }> = [
  { id: 'contact', label: 'Contact' },
  { id: 'education', label: 'Education' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'skills', label: 'Skills' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'summary', label: 'Summary' },
]

const TAB_ICONS: Record<EditorTab, typeof User> = {
  contact: User,
  education: GraduationCap,
  experience: Briefcase,
  projects: FolderKanban,
  skills: Sparkles,
  achievements: Award,
  summary: FileText,
  sections: LayoutGrid,
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'resume-editor-sidebar-collapsed'

const SECTION_GUIDANCE: Record<EditorTab, { description: string; example: string }> = {
  contact: {
    description: 'Add the details a recruiter can use to identify and contact you. A city or region is enough; do not include a full street address.',
    example: 'Use a professional email and include one or two relevant links, such as LinkedIn, GitHub, or a portfolio.',
  },
  education: {
    description: 'For students and recent graduates, education is often the strongest starting section. Add your current or most recent program first.',
    example: 'Include the institution, degree or credential, location, and expected or completed dates. Add GPA or coursework only when it strengthens the application.',
  },
  experience: {
    description: 'Include internships, part-time work, research, volunteering, and relevant campus roles. It is fine to skip this section if projects show your work better.',
    example: 'Write each bullet as action + work + result: "Automated weekly reports with Python, reducing preparation time by 4 hours."',
  },
  projects: {
    description: 'Use projects to prove what you can build, especially when professional experience is limited. Put the most relevant project first.',
    example: 'Explain the problem, what you built, the technologies used, and a real result. Add a live demo or repository link when available.',
  },
  skills: {
    description: 'Group concrete skills so they are easy to scan. Include only tools and technologies you can discuss or demonstrate.',
    example: 'Useful groups include Languages, Frameworks, Databases, Cloud, and Developer Tools. Avoid soft-skill lists such as "hard-working."',
  },
  achievements: {
    description: 'This optional section is for awards, certifications, competitions, publications, or other evidence that does not fit elsewhere.',
    example: 'Name the achievement, issuing organization, and year. Add an evidence link when one is publicly available.',
  },
  summary: {
    description: 'Write this last, after the evidence sections are complete. Keep it to two or three specific sentences, or skip it when it would only repeat the page.',
    example: 'State your current level, target area, and strongest relevant evidence. Avoid generic objectives and unsupported claims.',
  },
  sections: {
    description: 'Control the structure of the finished PDF without deleting hidden content. Add custom sections for certifications, leadership, volunteering, research, publications, coursework, languages, or other relevant evidence.',
    example: 'Use familiar, specific section names. Keep the strongest evidence near the top and hide sections that do not help this version of the resume.',
  },
}

export default function ResumeEditorPage() {
  const { id } = useParams<{ id: string }>()
  const standalone = useMatch('/resume/:id') !== null
  const { user, status, loading: authLoading } = useAuth()
  const [editor, setEditor] = useState<ResumeEditorDocument | null>(null)
  const [draft, setDraft] = useState<StructuredResume | null>(null)
  const [decisions, setDecisions] = useState<ResumeProposalDecision[]>([])
  const [savedSignature, setSavedSignature] = useState('')
  const [activeTab, setActiveTab] = useState<EditorTab>('contact')
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [upgradeStatus, setUpgradeStatus] = useState<'idle' | 'upgrading'>('idle')
  const [downloaded, setDownloaded] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1',
  )
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'updating' | 'current' | 'error'>('idle')
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [pageCount, setPageCount] = useState<1 | 2 | null>(null)
  const [previewWarning, setPreviewWarning] = useState<string | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourceLoading, setSourceLoading] = useState(false)
  const [sourceError, setSourceError] = useState<string | null>(null)
  const [tailoringOpen, setTailoringOpen] = useState(false)
  const [guidance, setGuidance] = useState<AnalysisResult | null>(null)
  const [guidanceLoading, setGuidanceLoading] = useState(false)
  const [guidanceError, setGuidanceError] = useState<string | null>(null)
  const [guidanceSignature, setGuidanceSignature] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [review, setReview] = useState<ResumeReview | null>(null)
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [coverLetterOpen, setCoverLetterOpen] = useState(false)
  const [coverLetter, setCoverLetter] = useState<CoverLetter | null>(null)
  const [coverLetterLoading, setCoverLetterLoading] = useState(false)
  const [coverLetterError, setCoverLetterError] = useState<string | null>(null)

  useEffect(() => {
    if (authLoading || !id || !user || !status?.resume_editor_available) {
      if (!authLoading) setLoading(false)
      return
    }
    setLoading(true)
    const loadDocument = standalone ? getManualResume : getResumeDocument
    loadDocument(id)
      .then((loaded) => {
        setEditor(loaded)
        if (loaded.cover_letter) setCoverLetter({ body: loaded.cover_letter })
        if (loaded.document) {
          const synchronized = synchronizeResumeSectionOrder(loaded.document)
          setDraft(synchronized)
          setDecisions(loaded.decisions)
          setSavedSignature(signature(synchronized, loaded.decisions, loaded.presentation))
        }
      })
      .catch((caught: Error) => setLoadError(caught.message))
      .finally(() => setLoading(false))
  }, [authLoading, id, standalone, status?.resume_editor_available, user])

  // Load the one-time guidance handoff from the current browser tab.
  useEffect(() => {
    if (!draft) return
    try {
      const stored = sessionStorage.getItem('resumeEditor_preloadedGuidance')
      if (stored) {
        const preloadedGuidance = JSON.parse(stored) as AnalysisResult
        setGuidance(preloadedGuidance)
        setGuidanceSignature(documentSignature(draft))
        // Don't auto-open modal - suggestions will be shown inline in sections
        sessionStorage.removeItem('resumeEditor_preloadedGuidance')
      }
    } catch (e) {
      // Silently fail if browser storage is corrupted or not available.
      console.warn('Could not load pre-loaded guidance:', e)
    }
  }, [draft])

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, sidebarCollapsed ? '1' : '0')
  }, [sidebarCollapsed])

  useEffect(() => {
    if (!id || !draft || !editor || editor.status !== 'ready') return
    const previewDocument = prepareResumeForPreview(draft)
    if (!previewDocument) {
      setPreviewStatus('idle')
      setPreviewError(null)
      return
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setPreviewStatus('updating')
      setPreviewError(null)
      const updatePreview = standalone ? previewManualResumePdf : previewResumePdf
      updatePreview(id, previewDocument, decisions, editor.presentation, controller.signal)
        .then((result) => {
          const nextUrl = URL.createObjectURL(result.blob)
          setPreviewUrl((current) => {
            if (current) URL.revokeObjectURL(current)
            return nextUrl
          })
          setPageCount(result.pageCount)
          setPreviewWarning(result.warning ?? null)
          setPreviewStatus('current')
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted || axios.isCancel(caught)) return
          setPreviewError(caught instanceof Error ? caught.message : 'Could not update the preview.')
          setPreviewStatus('error')
        })
    }, 900)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [decisions, draft, editor, id, previewNonce, standalone])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const currentSignature = draft ? signature(draft, decisions, editor?.presentation) : ''
  const dirty = Boolean(draft && currentSignature !== savedSignature)
  const flexibleControlsEnabled = Boolean(
    status?.flexible_resume_builder_available && draft?.schema_version === '2',
  )
  const templateGalleryEnabled = Boolean(
    status?.resume_template_gallery_available
    && draft?.schema_version === '2'
    && editor?.presentation,
  )
  const stylePanelEnabled = Boolean(
    status?.resume_style_panel_available
    && templateGalleryEnabled
    && editor?.presentation,
  )
  const tabs = flexibleControlsEnabled
    ? [...BASE_TABS, { id: 'sections' as const, label: 'Sections' }]
    : BASE_TABS
  const sectionSuggestionCounts = draft && (guidance || review)
    ? Object.fromEntries(
        BASE_TABS.map((tab) => [tab.id, getResumeSectionGuidance(guidance, draft, tab.id, review).count]),
      ) as Record<BuiltInEditorTab, number>
    : {} as Partial<Record<BuiltInEditorTab, number>>
  const guidanceSections = draft && guidance
    ? BASE_TABS.flatMap((tab) => {
        const count = getResumeSectionGuidance(guidance, draft, tab.id).count
        return count > 0 ? [{ ...tab, count }] : []
      })
    : []
  const activeTabIndex = tabs.findIndex((tab) => tab.id === activeTab)
  const previousTab = activeTabIndex > 0 ? tabs[activeTabIndex - 1] : null
  const nextTab = activeTabIndex < tabs.length - 1 ? tabs[activeTabIndex + 1] : null

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (authLoading || loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Loading resume editor...</div>
  }
  if (!user) {
    const editorPath = standalone ? `/resume/${id ?? ''}` : `/report/${id ?? ''}/resume`
    return <StatePanel title="Sign in to edit your resume" body="Resume editing and PDF generation are private account features."><Link className="btn-primary mt-6" to={`/login?next=${encodeURIComponent(editorPath)}`}>Sign in</Link></StatePanel>
  }
  if (!status?.resume_editor_available) {
    const backPath = standalone ? '/resume-editor' : `/report/${id ?? ''}`
    return <StatePanel title="Resume Builder is temporarily unavailable" body="Please try again later."><Link className="btn-primary mt-6" to={backPath}>Go back</Link></StatePanel>
  }
  if (loadError || !editor) {
    return <StatePanel title="Could not open the resume editor" body={loadError ?? 'This resume may not exist or may belong to another account.'}><Link className="btn-primary mt-6" to="/resume-editor">My resumes</Link></StatePanel>
  }
  if (editor.status === 'source_required' || !draft) {
    return (
      <StatePanel
        title="Upload the source resume again"
        body="To edit this resume, upload the original file again. We will use it to prefill the editor."
      >
        <form className="mx-auto mt-6 grid max-w-md gap-4 text-left" onSubmit={(event) => {
          event.preventDefault()
          if (!id || !sourceFile || sourceLoading) return
          setSourceLoading(true)
          setSourceError(null)
          uploadResumeSource(id, sourceFile)
            .then((loaded) => {
              setEditor(loaded)
              if (loaded.document) {
                const synchronized = synchronizeResumeSectionOrder(loaded.document)
                setDraft(synchronized)
                setDecisions(loaded.decisions)
                setSavedSignature(signature(synchronized, loaded.decisions, loaded.presentation))
              }
            })
            .catch((caught: Error) => setSourceError(caught.message))
            .finally(() => setSourceLoading(false))
        }}>
          <label>
            <span className="label">Original resume</span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="input"
              onChange={(event) => {
                setSourceFile(event.target.files?.[0] ?? null)
                setSourceError(null)
              }}
            />
          </label>
          {sourceError && (
            <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm" role="alert">
              <p className="text-rose-800">{sourceError}</p>
              <Link to="/resume-editor" className="mt-2 inline-flex font-semibold text-brand-700 hover:text-brand-800">
                Start a blank resume instead
              </Link>
            </div>
          )}
          <button type="submit" disabled={!sourceFile || sourceLoading} className="btn-primary">
            {sourceLoading ? 'Importing resume...' : 'Import resume'}
          </button>
        </form>
      </StatePanel>
    )
  }

  async function save() {
    if (!id || !draft || !editor || saveStatus === 'saving') return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    setSaveStatus('saving')
    setError(null)
    try {
      const saveDocument = standalone ? saveManualResume : saveResumeDocument
      const saved = await saveDocument(
        id,
        prepared.document,
        decisions,
        editor.version,
        editor.presentation,
      )
      setEditor(saved)
      if (saved.document) setDraft(saved.document)
      setDecisions(saved.decisions)
      if (saved.document) {
        setSavedSignature(signature(saved.document, saved.decisions, saved.presentation))
      }
      setSaveStatus('saved')
      setDownloaded(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the resume.')
      setSaveStatus('idle')
    }
  }

  async function download() {
    if (!id || !draft || downloading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    setError(null)
    setDownloading(true)
    try {
      const generatePdf = standalone ? downloadManualResumePdf : downloadResumePdf
      const result = await generatePdf(id, prepared.document, decisions, editor?.presentation)
      const url = URL.createObjectURL(result.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = result.filename ?? safeLocalFilename(prepared.document.contact.full_name)
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setDownloaded(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not download the PDF.')
    } finally {
      setDownloading(false)
    }
  }

  async function analyzeJob(source: { jdText?: string; jdUrl?: string }) {
    if (!editor?.resume_id || !draft || guidanceLoading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      setTailoringOpen(false)
      return
    }
    setGuidanceLoading(true)
    setGuidanceError(null)
    try {
      const result = await getManualResumeJobGuidance(editor.resume_id, prepared.document, source)
      setGuidance(result)
      setGuidanceSignature(documentSignature(prepared.document))
    } catch (caught) {
      setGuidanceError(caught instanceof Error ? caught.message : 'Could not analyze this job right now.')
    } finally {
      setGuidanceLoading(false)
    }
  }

  function editGuidanceSection(section: EditorTab) {
    setActiveTab(section)
    setMobileView('edit')
    setTailoringOpen(false)
  }

  async function reviewResume() {
    if (!editor?.resume_id || !draft || reviewLoading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      setReviewOpen(false)
      return
    }
    setReviewLoading(true)
    setReviewError(null)
    try {
      const result = await reviewManualResume(editor.resume_id, prepared.document)
      setReview(result)
    } catch (caught) {
      setReviewError(caught instanceof Error ? caught.message : 'Could not review this resume right now.')
    } finally {
      setReviewLoading(false)
    }
  }

  function editReviewSection(section: EditorTab) {
    setActiveTab(section)
    setMobileView('edit')
    setReviewOpen(false)
  }

  async function generateCoverLetterFor(options: { jdText?: string; jdUrl?: string; tone: 'formal' | 'conversational'; length: 'short' | 'medium' | 'long' }) {
    if (!editor?.resume_id || !draft || coverLetterLoading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      setCoverLetterOpen(false)
      return
    }
    setCoverLetterLoading(true)
    setCoverLetterError(null)
    try {
      const result = await generateCoverLetter(editor.resume_id, prepared.document, options)
      setCoverLetter(result)
    } catch (caught) {
      setCoverLetterError(caught instanceof Error ? caught.message : 'Could not generate a cover letter right now.')
    } finally {
      setCoverLetterLoading(false)
    }
  }

  async function saveCoverLetterFor(body: string) {
    if (!editor?.resume_id) return
    const stored = await saveCoverLetter(editor.resume_id, body)
    setCoverLetter(stored.body ? stored : null)
    setEditor((current) => (current ? { ...current, cover_letter: stored.body || null } : current))
  }

  function showDraftIssue(issue: { section: EditorTab; message: string }) {
    setActiveTab(issue.section)
    setMobileView('edit')
    setError(issue.message)
    setSaveStatus('idle')
  }

  function changeDraft(next: StructuredResume) {
    setDraft(synchronizeResumeSectionOrder(next))
    setError(null)
    setSaveStatus('idle')
    setDownloaded(false)
  }

  function changeTemplate(templateId: ResumePresentation['template_id']) {
    if (!editor?.presentation || editor.presentation.template_id === templateId) return
    changePresentation({ ...editor.presentation, template_id: templateId })
  }

  function changePresentation(presentation: ResumePresentation) {
    setEditor((current) => current ? { ...current, presentation } : current)
    setError(null)
    setSaveStatus('idle')
    setDownloaded(false)
  }

  async function enableFlexibleEditing() {
    if (!editor?.resume_id || upgradeStatus === 'upgrading') return
    setUpgradeStatus('upgrading')
    setError(null)
    try {
      const upgraded = await upgradeResumeToFlexible(editor.resume_id, editor.version)
      setEditor(upgraded)
      if (upgraded.document) {
        setDraft(upgraded.document)
        setSavedSignature(signature(upgraded.document, upgraded.decisions, upgraded.presentation))
      }
      setDecisions(upgraded.decisions)
      setSaveStatus('saved')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not enable flexible editing.')
    } finally {
      setUpgradeStatus('idle')
    }
  }

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <Link to={standalone ? '/resume-editor' : `/report/${id}`} className="text-sm font-medium text-brand-700">
            {standalone ? 'Back to my resumes' : 'Back to report'}
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{draft.contact.full_name}&apos;s resume</h1>
          <p className="mt-1 text-sm text-slate-500">
            {standalone
              ? 'Add your information, review the PDF, then save or download.'
              : 'Review every claim and the PDF before saving or downloading.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-500">{dirty ? 'Unsaved changes' : saveStatus === 'saved' ? 'Saved' : 'No unsaved changes'}</span>
          <button type="button" onClick={() => setTailoringOpen(true)} className="min-h-11 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100">
            {guidance ? 'View ATS guidance' : 'Tailor to a job'}
          </button>
          <button type="button" onClick={() => { setReviewOpen(true); if (!review) void reviewResume() }} className="min-h-11 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100">
            Review my resume
          </button>
          {status?.cover_letter_available && (
            <button type="button" onClick={() => setCoverLetterOpen(true)} className="min-h-11 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">
              Cover letter
            </button>
          )}
          {status?.cover_letter_available && editor?.cover_letter && (
            <button type="button" onClick={() => setCoverLetterOpen(true)} title="View your saved cover letter" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Saved cover letter
            </button>
          )}
          <button type="button" onClick={() => void save()} disabled={!dirty || saveStatus === 'saving'} className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
            {saveStatus === 'saving' ? 'Saving...' : 'Save to account'}
          </button>
          <button type="button" onClick={() => void download()} disabled={downloading} aria-busy={downloading} className="btn-primary min-h-11 px-4 py-2 text-sm">
            {downloading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                Downloading...
              </>
            ) : (
              'Download PDF'
            )}
          </button>
        </div>
      </header>

      {status?.flexible_resume_builder_available && draft.schema_version === '1' && (
        <section className="border-y border-brand-200 bg-brand-50 px-4 py-4 sm:flex sm:items-center sm:justify-between sm:gap-5">
          <div>
            <h2 className="font-semibold text-slate-900">Flexible resume editing</h2>
            <p className="mt-1 text-sm leading-6 text-slate-700">
              Enable custom sections, section visibility, and richer project and education fields. Your content is preserved and the resume moves to the Classic layout.
            </p>
          </div>
          <button
            type="button"
            className="mt-3 min-h-11 shrink-0 rounded-lg border border-brand-300 bg-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-60 sm:mt-0"
            disabled={upgradeStatus === 'upgrading'}
            onClick={() => void enableFlexibleEditing()}
          >
            {upgradeStatus === 'upgrading' ? 'Enabling...' : 'Enable flexible editing'}
          </button>
        </section>
      )}

      {error && <p className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {downloaded && dirty && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span>PDF downloaded. Save this version to your account?</span>
          <button type="button" onClick={() => void save()} className="font-semibold underline">Save this version</button>
        </div>
      )}
      {tailoringOpen && (
        <JobTailoringModal
          loading={guidanceLoading}
          guidance={guidance}
          sectionSuggestions={guidanceSections}
          onAnalyze={(source) => void analyzeJob(source)}
          onEditSection={editGuidanceSection}
          onClose={() => setTailoringOpen(false)}
        />
      )}
      {reviewOpen && (
        <ResumeReviewModal
          loading={reviewLoading}
          review={review}
          error={reviewError}
          onReview={() => void reviewResume()}
          onEditSection={editReviewSection}
          onClose={() => setReviewOpen(false)}
        />
      )}
      {coverLetterOpen && (
        <CoverLetterModal
          loading={coverLetterLoading}
          letter={coverLetter}
          error={coverLetterError}
          onGenerate={(options) => void generateCoverLetterFor(options)}
          onSave={saveCoverLetterFor}
          onClose={() => setCoverLetterOpen(false)}
        />
      )}

      <div className="flex gap-1 border-b border-slate-200 min-[1280px]:hidden" role="tablist" aria-label="Editor view">
        {(['edit', 'preview'] as const).map((view) => <button key={view} type="button" role="tab" aria-selected={mobileView === view} onClick={() => setMobileView(view)} className={`min-h-11 flex-1 px-4 py-2 text-sm font-semibold capitalize ${mobileView === view ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500'}`}>{view}</button>)}
      </div>

      <div data-testid="resume-editor-columns" className={`grid min-w-0 gap-5 ${sidebarCollapsed ? 'min-[1280px]:grid-cols-[4rem_minmax(26rem,1fr)_minmax(26rem,1fr)]' : 'min-[1280px]:grid-cols-[14rem_minmax(26rem,1fr)_minmax(26rem,1fr)]'}`}>
        <aside data-testid="resume-section-nav" className={`${mobileView === 'edit' ? 'grid' : 'hidden'} min-w-0 content-start gap-3 min-[1280px]:grid min-[1280px]:sticky min-[1280px]:top-20 min-[1280px]:self-start`}>
          <div className={`flex items-center justify-between gap-4 text-sm min-[1280px]:border min-[1280px]:border-slate-200 min-[1280px]:bg-white min-[1280px]:p-4 ${sidebarCollapsed ? 'min-[1280px]:flex min-[1280px]:justify-center' : 'min-[1280px]:block'}`}>
            <div className={sidebarCollapsed ? 'min-[1280px]:hidden' : ''}>
              <span className="font-semibold text-slate-900">Guided resume setup</span>
              <span className="text-slate-500 min-[1280px]:mt-1 min-[1280px]:block min-[1280px]:text-xs">Step {activeTabIndex + 1} of {tabs.length}</span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((value) => !value)}
              title={sidebarCollapsed ? 'Expand section navigation' : 'Collapse section navigation'}
              aria-label={sidebarCollapsed ? 'Expand section navigation' : 'Collapse section navigation'}
              className="hidden min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 min-[1280px]:inline-flex"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="h-5 w-5" aria-hidden="true" /> : <PanelLeftClose className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
          <nav className="flex overflow-x-auto border-b border-slate-200 bg-white min-[1280px]:flex-col min-[1280px]:divide-y min-[1280px]:divide-slate-200 min-[1280px]:overflow-visible min-[1280px]:border min-[1280px]:border-slate-200" aria-label="Resume sections">
            {tabs.map((tab) => {
              const suggestionCount = tab.id === 'sections' ? 0 : sectionSuggestionCounts[tab.id] ?? 0
              const Icon = TAB_ICONS[tab.id]
              return (
                <div key={tab.id} className="group relative min-[1280px]:w-full">
                  <button
                    type="button"
                    aria-label={suggestionCount > 0 ? `${tab.label}, ${suggestionCount} suggestion${suggestionCount === 1 ? '' : 's'}` : tab.label}
                    title={suggestionCount > 0 ? `${suggestionCount} suggestion${suggestionCount === 1 ? '' : 's'}` : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex min-h-11 w-full items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm font-medium min-[1280px]:whitespace-normal min-[1280px]:bg-white ${sidebarCollapsed ? 'min-[1280px]:justify-center' : 'min-[1280px]:justify-between'} ${activeTab === tab.id ? 'border-b-2 border-brand-600 text-brand-700 min-[1280px]:border-b-0 min-[1280px]:border-l-2 min-[1280px]:border-l-brand-600 min-[1280px]:bg-brand-50' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    <span className="relative inline-flex">
                      <Icon className="hidden h-5 w-5 shrink-0 min-[1280px]:block" aria-hidden="true" />
                      {sidebarCollapsed && suggestionCount > 0 && (
                        <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 hidden h-2 w-2 rounded-full bg-amber-500 min-[1280px]:block" />
                      )}
                    </span>
                    <span className={sidebarCollapsed ? 'min-[1280px]:hidden' : ''}>{tab.label}</span>
                    {!sidebarCollapsed && suggestionCount > 0 && (
                      <span aria-hidden="true" className="rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900 min-[1280px]:inline-block">{suggestionCount}</span>
                    )}
                  </button>
                  {sidebarCollapsed && (
                    <span
                      role="tooltip"
                      aria-hidden="true"
                      className="pointer-events-none absolute left-full top-1/2 z-10 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 min-[1280px]:block"
                    >
                      <span aria-hidden="true" className="absolute left-0 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-slate-900" />
                      {tab.label}
                    </span>
                  )}
                </div>
              )
            })}
          </nav>
        </aside>
        <section data-testid="resume-edit-pane" className={`${mobileView === 'edit' ? 'grid' : 'hidden'} min-w-0 content-start gap-5 min-[1280px]:grid`}>
          {templateGalleryEnabled && editor.presentation && (
            <ResumeDesignPanel
              presentation={editor.presentation}
              stylePanelEnabled={stylePanelEnabled}
              onSelectLayout={changeTemplate}
              onChange={changePresentation}
            />
          )}
          <div className="grid gap-6 border border-slate-200 bg-white p-5 sm:p-6">
            <div className="border-b border-slate-200 pb-5">
              <p className="text-sm leading-6 text-slate-700">{SECTION_GUIDANCE[activeTab].description}</p>
              <details className="mt-3 text-sm">
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-700">What should I include?</summary>
                <p className="mt-2 leading-6 text-slate-600">{SECTION_GUIDANCE[activeTab].example}</p>
              </details>
            </div>
            {activeTab === 'sections' ? (
              <FlexibleSectionsEditor document={draft} onChange={changeDraft} />
            ) : (
              <ResumeSectionEditor activeTab={activeTab} document={draft} onChange={changeDraft} guidance={guidance} review={review} flexible={flexibleControlsEnabled} />
            )}
            {activeTab === 'summary' && draft.schema_version === '1' && (
              <details className="border-t border-slate-200 pt-5">
                <summary className="cursor-pointer text-sm font-semibold text-brand-700">Arrange PDF sections</summary>
                <p className="mt-2 text-sm leading-6 text-slate-600">Optional. Keep the most relevant evidence near the top of the finished resume.</p>
                <ol className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
                  {draft.section_order.map((section, index) => (
                    <li key={section} className="flex min-h-12 items-center gap-3 py-2">
                      <span className="w-6 text-sm text-slate-400">{index + 1}</span>
                      <span className="min-w-0 flex-1 text-sm font-medium text-slate-800">{sectionLabel(section)}</span>
                      <button type="button" aria-label={`Move ${sectionLabel(section)} earlier`} title="Move earlier" className="grid h-11 w-11 place-items-center text-slate-600 disabled:opacity-30" disabled={index === 0} onClick={() => changeDraft(moveSection(draft, section, -1))}>
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Move ${sectionLabel(section)} later`} title="Move later" className="grid h-11 w-11 place-items-center text-slate-600 disabled:opacity-30" disabled={index === draft.section_order.length - 1} onClick={() => changeDraft(moveSection(draft, section, 1))}>
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ol>
              </details>
            )}
            <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5">
              {previousTab ? (
                <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900" onClick={() => setActiveTab(previousTab.id)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {previousTab.label}
                </button>
              ) : <span />}
              {nextTab ? (
                <button type="button" className="btn-primary inline-flex min-h-11 items-center gap-2 px-4 py-2 text-sm" onClick={() => setActiveTab(nextTab.id)}>
                  Next: {nextTab.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800" onClick={() => setMobileView('preview')}>
                  Review PDF <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>
        <div data-testid="resume-preview-pane" className={`${mobileView === 'preview' ? 'block' : 'hidden'} min-w-0 min-[1280px]:block`}>
          <ResumePreview url={previewUrl} status={previewStatus} pageCount={pageCount} warning={previewWarning} error={previewError} onRetry={() => setPreviewNonce((value) => value + 1)} />
        </div>
      </div>
    </div>
  )
}

function signature(
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation?: ResumePresentation | null,
): string {
  return JSON.stringify(canonicalize({ document, decisions, presentation: presentation ?? null }))
}

function documentSignature(document: StructuredResume): string {
  return JSON.stringify(canonicalize(document))
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    )
  }
  return value
}

function moveSection(document: StructuredResume, section: ResumeSection, offset: -1 | 1): StructuredResume {
  const next = structuredClone(document)
  const index = next.section_order.indexOf(section)
  const destination = index + offset
  if (index < 0 || destination < 0 || destination >= next.section_order.length) return document
  const [moved] = next.section_order.splice(index, 1)
  next.section_order.splice(destination, 0, moved)
  return next
}

function sectionLabel(section: ResumeSection): string {
  return BASE_TABS.find((tab) => tab.id === section)?.label ?? section
}

function StatePanel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-lg py-16 text-center"><h1 className="text-2xl font-semibold text-slate-900">{title}</h1><p className="mt-3 text-slate-600">{body}</p>{children}</section>
}