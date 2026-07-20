import { useEffect, useState } from 'react'
import axios from 'axios'
import { Link, useMatch, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import {
  downloadResumePdf,
  downloadManualResumePdf,
  getManualResume,
  getManualResumeJobGuidance,
  getResumeDocument,
  previewManualResumePdf,
  previewResumePdf,
  saveManualResume,
  saveResumeDocument,
  uploadResumeSource,
} from '../api/client'
import ProposalCard from '../components/ResumeEditor/ProposalCard'
import JobGuidancePanel from '../components/ResumeEditor/JobGuidancePanel'
import ResumePreview from '../components/ResumeEditor/ResumePreview'
import ResumeSectionEditor from '../components/ResumeEditor/ResumeSectionEditor'
import type { EditorTab } from '../components/ResumeEditor/types'
import { applyProposal, revertProposal, safeLocalFilename } from '../components/ResumeEditor/editorUtils'
import type {
  AnalysisResult,
  ResumeEditorDocument,
  ResumeProposal,
  ResumeProposalDecision,
  StructuredResume,
} from '../types'

const TABS: Array<{ id: EditorTab; label: string }> = [
  { id: 'contact', label: 'Contact' },
  { id: 'summary', label: 'Summary' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'education', label: 'Education' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'skills', label: 'Skills' },
]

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
  const [error, setError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [attested, setAttested] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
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
        if (loaded.document) {
          setDraft(loaded.document)
          setDecisions(loaded.decisions)
          setSavedSignature(signature(loaded.document, loaded.decisions))
        }
      })
      .catch((caught: Error) => setError(caught.message))
      .finally(() => setLoading(false))
  }, [authLoading, id, standalone, status?.resume_editor_available, user])

  // Load pre-loaded guidance from localStorage (when user clicks "Improve resume" from report)
  useEffect(() => {
    if (!draft) return
    try {
      const stored = localStorage.getItem('resumeEditor_preloadedGuidance')
      if (stored) {
        const preloadedGuidance = JSON.parse(stored) as AnalysisResult
        setGuidance(preloadedGuidance)
        setGuidanceSignature(documentSignature(draft))
        setTailoringOpen(true) // Auto-open the guidance panel
        localStorage.removeItem('resumeEditor_preloadedGuidance') // Clean up
      }
    } catch (e) {
      // Silently fail if localStorage is corrupted or not available
      console.warn('Could not load pre-loaded guidance:', e)
    }
  }, [draft])

  useEffect(() => {
    if (!id || !draft || !editor || editor.status !== 'ready') return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setPreviewStatus('updating')
      setPreviewError(null)
      const updatePreview = standalone ? previewManualResumePdf : previewResumePdf
      updatePreview(id, draft, decisions, controller.signal)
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

  const currentSignature = draft ? signature(draft, decisions) : ''
  const dirty = Boolean(draft && currentSignature !== savedSignature)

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
    return <StatePanel title="Resume editor is not available yet" body="The editor is still being prepared for this environment."><Link className="btn-primary mt-6" to={backPath}>Go back</Link></StatePanel>
  }
  if (error || !editor) {
    return <StatePanel title="Could not open the resume editor" body={error ?? 'This resume may not exist or may belong to another account.'}><Link className="btn-primary mt-6" to="/resume-editor">My resumes</Link></StatePanel>
  }
  if (editor.status === 'source_required' || !draft) {
    return (
      <StatePanel
        title="Upload the source resume again"
        body="This report was created before structured editing was available. Re-upload the original file once to create private editable sections."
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
                setDraft(loaded.document)
                setDecisions(loaded.decisions)
                setSavedSignature(signature(loaded.document, loaded.decisions))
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
            {sourceLoading ? 'Preparing editable sections...' : 'Prepare resume editor'}
          </button>
        </form>
      </StatePanel>
    )
  }

  const visibleProposals = editor.proposals.filter((proposal) => proposal.target.section === activeTab)

  function decide(
    proposal: ResumeProposal,
    text: string,
    evidenceNote: string | null,
    evidenceUrl: string | null,
    edited: boolean,
  ) {
    if (!draft) return
    setDraft(applyProposal(draft, proposal, text))
    setDecisions((current) => upsertDecision(current, {
      proposal_id: proposal.id,
      state: edited ? 'edited' : 'applied',
      edited_text: edited ? text : null,
      evidence_note: evidenceNote,
      evidence_url: evidenceUrl,
    }))
    setSaveStatus('idle')
    setDownloaded(false)
  }

  function reject(proposal: ResumeProposal) {
    if (!draft) return
    const currentDecision = decisions.find((decision) => decision.proposal_id === proposal.id)
    if (currentDecision && ['applied', 'edited'].includes(currentDecision.state)) {
      setDraft(revertProposal(draft, proposal))
    }
    setDecisions((current) => upsertDecision(current, { proposal_id: proposal.id, state: 'rejected' }))
    setSaveStatus('idle')
  }

  async function save() {
    if (!id || !draft || !editor || !attested || saveStatus === 'saving') return
    setSaveStatus('saving')
    setError(null)
    try {
      const saveDocument = standalone ? saveManualResume : saveResumeDocument
      const saved = await saveDocument(id, draft, decisions, editor.version)
      setEditor(saved)
      if (saved.document) setDraft(saved.document)
      setDecisions(saved.decisions)
      if (saved.document) setSavedSignature(signature(saved.document, saved.decisions))
      setSaveStatus('saved')
      setDownloaded(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the resume.')
      setSaveStatus('idle')
    }
  }

  async function download() {
    if (!id || !draft || !attested) return
    setError(null)
    try {
      const generatePdf = standalone ? downloadManualResumePdf : downloadResumePdf
      const result = await generatePdf(id, draft, decisions)
      const url = URL.createObjectURL(result.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = result.filename ?? safeLocalFilename(draft.contact.full_name)
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setDownloaded(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not download the PDF.')
    }
  }

  async function analyzeJob(source: { jdText?: string; jdUrl?: string }) {
    if (!id || !draft || guidanceLoading) return
    setGuidanceLoading(true)
    setGuidanceError(null)
    try {
      const result = await getManualResumeJobGuidance(id, draft, source)
      setGuidance(result)
      setGuidanceSignature(documentSignature(draft))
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
              ? 'Add your information, preview the exact template, then save or download.'
              : 'Review every claim, preview the exact template, then save or download.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-500">{dirty ? 'Unsaved changes' : saveStatus === 'saved' ? 'Saved' : 'No unsaved changes'}</span>
          <button type="button" onClick={() => setTailoringOpen(true)} className="rounded-lg border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100">
            {guidance ? 'View ATS guidance' : 'Tailor to a job'}
          </button>
          <button type="button" onClick={() => void save()} disabled={!dirty || !attested || saveStatus === 'saving'} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
            {saveStatus === 'saving' ? 'Saving...' : 'Save'}
          </button>
          <button type="button" onClick={() => void download()} disabled={!attested} className="btn-primary px-4 py-2 text-sm">
            Generate PDF
          </button>
        </div>
      </header>

      {error && <p className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {downloaded && dirty && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span>PDF downloaded. Save this version to your account?</span>
          <button type="button" onClick={() => void save()} className="font-semibold underline">Save this version</button>
        </div>
      )}
      {tailoringOpen && (
        <JobGuidancePanel
          guidance={guidance}
          loading={guidanceLoading}
          error={guidanceError}
          stale={Boolean(guidance && guidanceSignature !== documentSignature(draft))}
          onAnalyze={(source) => void analyzeJob(source)}
          onEditSection={editGuidanceSection}
          onClose={() => setTailoringOpen(false)}
        />
      )}

      <div className="flex gap-1 border-b border-slate-200 lg:hidden" role="tablist" aria-label="Editor view">
        {(['edit', 'preview'] as const).map((view) => <button key={view} type="button" role="tab" aria-selected={mobileView === view} onClick={() => setMobileView(view)} className={`flex-1 px-4 py-2 text-sm font-semibold capitalize ${mobileView === view ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500'}`}>{view}</button>)}
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(30rem,0.9fr)_minmax(34rem,1.1fr)]">
        <div className={`${mobileView === 'preview' ? 'block' : 'hidden'} min-w-0 lg:block`}>
          <ResumePreview url={previewUrl} status={previewStatus} pageCount={pageCount} warning={previewWarning} error={previewError} onRetry={() => setPreviewNonce((value) => value + 1)} />
        </div>
        <section className={`${mobileView === 'edit' ? 'grid' : 'hidden'} min-w-0 content-start gap-5 lg:grid`}>
          <nav className="flex overflow-x-auto border-b border-slate-200 bg-white" aria-label="Resume sections">
            {TABS.map((tab) => (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`whitespace-nowrap px-3 py-3 text-sm font-medium ${activeTab === tab.id ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-800'}`}>{tab.label}</button>
            ))}
          </nav>
          {activeTab !== 'contact' && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <span className="mr-auto text-slate-500">Section order controls</span>
              <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 disabled:opacity-40" disabled={draft.section_order.indexOf(activeTab) <= 0} onClick={() => setDraft(moveSection(draft, activeTab, -1))}>Move earlier</button>
              <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 disabled:opacity-40" disabled={draft.section_order.indexOf(activeTab) < 0 || draft.section_order.indexOf(activeTab) === draft.section_order.length - 1} onClick={() => setDraft(moveSection(draft, activeTab, 1))}>Move later</button>
            </div>
          )}
          <div className="grid gap-6 border border-slate-200 bg-white p-5 sm:p-6">
            <ResumeSectionEditor activeTab={activeTab} document={draft} onChange={(next) => { setDraft(next); setSaveStatus('idle'); setDownloaded(false) }} />
            {!standalone && activeTab !== 'contact' && (
              <section className="grid gap-3 border-t border-slate-200 pt-5">
                <div>
                  <h2 className="font-semibold text-slate-900">Suggestions for this section</h2>
                  <p className="mt-1 text-sm text-slate-500">AI suggestions are proposals. Verify them before applying.</p>
                </div>
                {visibleProposals.length === 0 ? <p className="text-sm text-slate-500">No suggestions for this section.</p> : visibleProposals.map((proposal) => (
                  <ProposalCard key={proposal.id} document={draft} proposal={proposal} decision={decisions.find((item) => item.proposal_id === proposal.id)} onApply={(text, evidence, evidenceUrl, edited) => decide(proposal, text, evidence, evidenceUrl, edited)} onReject={() => reject(proposal)} />
                ))}
              </section>
            )}
          </div>
          <label className="flex items-start gap-3 border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={attested} onChange={(event) => setAttested(event.target.checked)} />
            <span>
              {standalone
                ? 'I confirm that this resume accurately reflects my real experience.'
                : 'I confirm that the resume content and every applied claim are accurate and based on my real experience.'}
            </span>
          </label>
        </section>
      </div>
    </div>
  )
}

function upsertDecision(current: ResumeProposalDecision[], next: ResumeProposalDecision): ResumeProposalDecision[] {
  const index = current.findIndex((item) => item.proposal_id === next.proposal_id)
  if (index < 0) return [...current, next]
  return current.map((item, itemIndex) => itemIndex === index ? next : item)
}

function signature(document: StructuredResume, decisions: ResumeProposalDecision[]): string {
  return JSON.stringify(canonicalize({ document, decisions }))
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

function moveSection(document: StructuredResume, section: Exclude<EditorTab, 'contact'>, offset: -1 | 1): StructuredResume {
  const next = structuredClone(document)
  const index = next.section_order.indexOf(section)
  const destination = index + offset
  if (index < 0 || destination < 0 || destination >= next.section_order.length) return document
  const [moved] = next.section_order.splice(index, 1)
  next.section_order.splice(destination, 0, moved)
  return next
}

function StatePanel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-lg py-16 text-center"><h1 className="text-2xl font-semibold text-slate-900">{title}</h1><p className="mt-3 text-slate-600">{body}</p>{children}</section>
}