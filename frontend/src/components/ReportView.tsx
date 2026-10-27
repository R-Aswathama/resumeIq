import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Building2, Check, Lightbulb, Loader2, LoaderCircle, Lock, Mail, Send, Sparkles, Target, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { claimTransientReport, createReportShareLink, getReportShareLinks, getResumeDocument, revokeReportShareLink, submitSuggestionFeedback } from '../api/client'
import { clearTransientReview } from '../transientReview'
import { getAnalysisJdContext } from '../analysisJdStorage'
import type { AnalysisResponse, AnalysisResult, BulletImprovement, EvaluatedSuggestion, InterviewPrep, InterviewQuestion, ReportShareLink, ResumeAddition, StructuredResume } from '../types'
import { applyBulletImprovementToResume } from './ResumeEditor/resumeDraft'
import { Pill, ScoreRing, Section, Stat, dimensionTone, scoreTone } from './ui'
import { CompanyRadar, MatchClimb, ScoreRadar, SkillsCoverage } from './charts'
import ReportNavigator, { type ReportNavItem } from './ReportNavigator'
import SuggestionQualityNotice from './SuggestionQualityNotice'
import AtsScoreGuide from './AtsScoreGuide'
import VaultRemediationModal from './VaultRemediationModal'
import { getNextImprovements, getSourceEvidence } from './reportSuggestions'
import RecommendationEvidence, { RequirementEvidenceView } from './RecommendationEvidence'
import { buildShowcaseUrl } from '../showcaseUrl'

const RISK_TONE: Record<string, 'emerald' | 'amber' | 'rose'> = {
  low: 'emerald',
  medium: 'amber',
  high: 'rose',
}

const PRIORITY_TONE: Record<string, 'rose' | 'amber' | 'emerald'> = {
  high: 'rose',
  medium: 'amber',
  low: 'emerald',
}

const LEVEL_FIT_META: Record<string, { wrap: string; label: string; icon: string; title: string }> = {
  overqualified: {
    wrap: 'border-brand-200 bg-brand-50 dark:border-brand-800 dark:bg-brand-950/50',
    label: 'text-brand-700 dark:text-brand-300',
    icon: '⬆️',
    title: 'You exceed this role’s level',
  },
  underqualified: {
    wrap: 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/50',
    label: 'text-amber-700 dark:text-amber-300',
    icon: '⚠️',
    title: 'This role is a stretch',
  },
  'right-leveled': {
    wrap: 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/50',
    label: 'text-emerald-700 dark:text-emerald-300',
    icon: '✓',
    title: 'Well-matched to this level',
  },
}

const CATEGORY_ORDER = ['Coding', 'System Design', 'Behavioral', 'Project Deep-Dive']

function groupByCategory(questions: InterviewQuestion[]): [string, InterviewQuestion[]][] {
  const groups: Record<string, InterviewQuestion[]> = {}
  for (const question of questions) {
    ;(groups[question.category] ||= []).push(question)
  }
  return Object.entries(groups).sort(
    (a, b) => (CATEGORY_ORDER.indexOf(a[0]) + 100) - (CATEGORY_ORDER.indexOf(b[0]) + 100),
  )
}

function InterviewPrepDetails({ interviewPrep }: { interviewPrep: InterviewPrep }) {
  return (
    <Section
      title="Prepare for this interview"
      subtitle="Research the role & company, then focus your practice where it counts"
    >
      <div className="grid gap-5">
        {(interviewPrep.company_overview || interviewPrep.role_overview) && (
          <div className="grid gap-3 md:grid-cols-2">
            {interviewPrep.company_overview && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
                  <Building2 className="h-3.5 w-3.5" />
                  About the company
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">{interviewPrep.company_overview}</p>
              </div>
            )}
            {interviewPrep.role_overview && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
                  <Target className="h-3.5 w-3.5" />
                  About the role
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">{interviewPrep.role_overview}</p>
              </div>
            )}
          </div>
        )}

        {interviewPrep.focus_topics.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">What to focus on most</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {interviewPrep.focus_topics.map((topic, index) => (
                <div key={index} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900 dark:text-white">{topic.topic}</span>
                    <Pill tone={PRIORITY_TONE[topic.priority.toLowerCase()] ?? 'slate'}>{topic.priority}</Pill>
                  </div>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{topic.why}</p>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">▸ Practice:</span> {topic.practice}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          {interviewPrep.practice_plan.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Your practice plan</h3>
              <ol className="grid gap-2">
                {interviewPrep.practice_plan.map((step, index) => (
                  <li key={index} className="flex gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-sm text-slate-600 dark:text-slate-400">
                    <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-brand-100 dark:bg-brand-900/60 text-xs font-bold text-brand-700 dark:text-brand-300">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {interviewPrep.company_talking_points.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Know this about the company</h3>
              <ul className="grid gap-2">
                {interviewPrep.company_talking_points.map((point, index) => (
                  <li key={index} className="flex gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-sm text-slate-600 dark:text-slate-400">
                    <Lightbulb className="h-4 w-4 flex-none text-amber-500 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}

const QUALITY_TONE: Record<EvaluatedSuggestion['verification_status'], 'emerald' | 'amber' | 'rose' | 'slate'> = {
  verified: 'emerald',
  needs_review: 'amber',
  rejected: 'rose',
  unverified: 'slate',
}

const QUALITY_LABEL: Record<EvaluatedSuggestion['verification_status'], string> = {
  verified: 'Evidence checked',
  needs_review: 'Review before using',
  rejected: 'Removed for safety',
  unverified: 'Unverified',
}

const IMPROVEMENT_META: Record<EvaluatedSuggestion['suggestion']['category'], { label: string; location: string; action: string }> = {
  missing_skill: { label: 'Build or demonstrate a skill', location: 'Skills or relevant experience', action: 'Review skill gap' },
  keyword: { label: 'Keyword coverage', location: 'Skills and experience', action: 'Review keyword guidance' },
  resume_bullet: { label: 'Experience wording', location: 'Experience or projects', action: 'Review suggested rewrite' },
  summary: { label: 'Summary wording', location: 'Professional summary', action: 'Review summary guidance' },
  cover_letter: { label: 'Application wording', location: 'Cover letter', action: 'Review cover-letter guidance' },
  job_fit: { label: 'Role fit', location: 'Skills and experience', action: 'Review job-fit guidance' },
}

function suggestionDetailId(id: string) {
  return `report-suggestion-${encodeURIComponent(id)}`
}

export function resolveImprovementTarget(
  suggestion: EvaluatedSuggestion['suggestion'],
  result: AnalysisResult,
  availableSections: Set<string>,
): { section: string; targetId?: string } {
  // 1. Bullet rewrites -> 'improve-resume' at specific bullet or bullet rewrites section
  if (suggestion.category === 'resume_bullet' && availableSections.has('improve-resume') && result.bullet_improvements.length > 0) {
    const cleanText = suggestion.text.trim().toLowerCase()
    let matchIdx = result.bullet_improvements.findIndex(
      (b) => b.improved.trim().toLowerCase() === cleanText
    )
    if (matchIdx < 0 && suggestion.id) {
      const match = suggestion.id.match(/^resume-bullet-(\d+)$/)
      if (match) {
        const parsed = parseInt(match[1], 10) - 1
        if (parsed >= 0 && parsed < result.bullet_improvements.length) {
          matchIdx = parsed
        }
      }
    }
    return {
      section: 'improve-resume',
      targetId: matchIdx >= 0 ? `report-bullet-${matchIdx}` : 'report-section-bullet-rewrites',
    }
  }

  // 2. Missing skill -> 'fit-and-gaps' (Missing skills section) or 'improve-resume' (Roadmap)
  if (suggestion.category === 'missing_skill') {
    if (suggestion.id.startsWith('roadmap') && availableSections.has('improve-resume') && result.roadmap.length > 0) {
      return { section: 'improve-resume', targetId: 'report-section-roadmap' }
    }
    if (availableSections.has('fit-and-gaps')) {
      const skillText = suggestion.text.toLowerCase()
      const skillIdx = result.missing_skills.findIndex((s) => skillText.includes(s.toLowerCase()))
      return {
        section: 'fit-and-gaps',
        targetId: skillIdx >= 0 ? `report-missing-skill-${skillIdx}` : 'report-section-missing-skills',
      }
    }
  }

  // 3. Keyword / Summary -> 'improve-resume' at specific addition or additions section
  if ((suggestion.category === 'keyword' || suggestion.category === 'summary') && availableSections.has('improve-resume') && (result.resume_additions?.length ?? 0) > 0) {
    const cleanText = suggestion.text.trim().toLowerCase()
    let matchIdx = (result.resume_additions ?? []).findIndex(
      (a) => a.add.trim().toLowerCase() === cleanText
    )
    if (matchIdx < 0 && suggestion.id) {
      const match = suggestion.id.match(/^resume-addition-(\d+)$/)
      if (match) {
        const parsed = parseInt(match[1], 10) - 1
        if (parsed >= 0 && parsed < (result.resume_additions?.length ?? 0)) {
          matchIdx = parsed
        }
      }
    }
    return {
      section: 'improve-resume',
      targetId: matchIdx >= 0 ? `report-addition-${matchIdx}` : 'report-section-resume-additions',
    }
  }

  // 4. Job fit / Missing projects -> 'improve-resume' (missing projects) or 'fit-and-gaps'
  if (suggestion.category === 'job_fit') {
    if (availableSections.has('improve-resume') && result.missing_projects.length > 0) {
      return { section: 'improve-resume', targetId: 'report-section-missing-projects' }
    }
    if (availableSections.has('fit-and-gaps')) {
      return { section: 'fit-and-gaps', targetId: 'report-panel-fit-and-gaps' }
    }
  }

  // Fallback to quality tab if available
  if (availableSections.has('quality')) {
    return { section: 'quality', targetId: suggestionDetailId(suggestion.id) }
  }
  return { section: 'overview' }
}

function NextImprovements({
  suggestions,
  onReview,
  onReviewEvidence,
  onExplore,
  exploreLabel,
}: {
  suggestions: EvaluatedSuggestion[]
  onReview: (suggestion: EvaluatedSuggestion['suggestion']) => void
  onReviewEvidence?: (id: string) => void
  onExplore: () => void
  exploreLabel: string
}) {
  const priorities = getNextImprovements(suggestions)

  return (
    <section aria-labelledby="next-improvements-heading" className="card overflow-hidden">
      <div className="journey-panel border-b border-slate-200 dark:border-slate-800">
        <h2 id="next-improvements-heading" className="journey-heading">Your next improvements</h2>
        <p className="journey-copy mt-1">
          {priorities.length > 0
            ? 'Start with these source-backed recommendations, ordered by priority. Review each one before changing your resume.'
            : 'No source-backed priorities are available for this report. Review the full guidance and check its evidence before making changes.'}
        </p>
      </div>
      {priorities.length > 0 && (
        <ol aria-label="Prioritized improvements" role="list" className="divide-y divide-slate-200 dark:divide-slate-800">
          {priorities.map((item, index) => {
            const { suggestion } = item
            const meta = IMPROVEMENT_META[suggestion.category]
            const sources = getSourceEvidence(suggestion)
            const personalSources = sources.filter((source) => source.source === 'resume' || source.source === 'user_input')
            const locations = [...new Set(personalSources.map((source) => source.locator.trim()).filter(Boolean))]
            const isSkillGap = suggestion.category === 'missing_skill'
              || (suggestion.category === 'keyword' && personalSources.length === 0)
            const headingId = `next-improvement-${index}-heading`

            return (
              <li key={suggestion.id} className={`journey-panel grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center ${index === 0 ? 'bg-brand-50/50 dark:bg-brand-950/20' : ''}`}>
                <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-900/60 dark:text-brand-300">
                      {index + 1}
                    </span>
                    <span className="font-medium text-brand-700 dark:text-brand-400">{isSkillGap ? 'Build or demonstrate a skill' : meta.label}</span>
                    <span className="text-slate-600 dark:text-slate-400">{suggestion.priority === 'high' ? 'High' : suggestion.priority === 'medium' ? 'Medium' : 'Low'} priority</span>
                    {onReviewEvidence ? (
                      <button
                        type="button"
                        onClick={() => onReviewEvidence(suggestion.id)}
                        title="Review evidence and quality checks"
                        className="rounded-full focus:outline-none focus:ring-2 focus:ring-brand-500 hover:opacity-80 transition-opacity"
                      >
                        <Pill tone={QUALITY_TONE[item.verification_status]}>{QUALITY_LABEL[item.verification_status]}</Pill>
                      </button>
                    ) : (
                      <Pill tone={QUALITY_TONE[item.verification_status]}>{QUALITY_LABEL[item.verification_status]}</Pill>
                    )}
                  </div>
                  <h3 id={headingId} className="journey-subheading">{suggestion.text}</h3>
                  <p className="journey-copy mt-2">
                    <span className="font-medium text-slate-700 dark:text-slate-200">Why it matters:</span> {suggestion.reason}
                  </p>
                  <p className="journey-copy mt-1">
                    <span className="font-medium text-slate-700 dark:text-slate-200">Where to look:</span> {locations.length > 0 ? locations.join('; ') : meta.location}
                  </p>
                  {isSkillGap && (
                    <p className="journey-copy mt-2">
                      If you already have this experience, describe it with evidence. Otherwise, build the skill before adding it to your resume.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-describedby={headingId}
                  onClick={() => onReview(suggestion)}
                  className={index === 0
                    ? 'journey-btn-primary w-fit'
                    : 'journey-btn-secondary w-fit'}
                >
                  {meta.action}
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <div className={`px-5 py-3 sm:px-6 ${priorities.length > 0 ? 'border-t border-slate-200 dark:border-slate-800' : ''}`}>
        {priorities.length > 0 && (
          <p className="journey-copy">Keep only wording that reflects your actual experience. No changes are applied automatically.</p>
        )}
        <button type="button" onClick={onExplore} className={priorities.length > 0 ? 'journey-btn-quiet -ml-2' : 'journey-btn-primary'}>
          {exploreLabel}
        </button>
      </div>
    </section>
  )
}

function SuggestionQualityPanel({
  report,
  canCollectFeedback,
}: {
  report: AnalysisResponse
  canCollectFeedback: boolean
}) {
  const suggestions = report.result.evaluated_suggestions ?? []
  const quality = report.result.suggestion_quality
  const visible = suggestions.filter((item) => item.verification_status !== 'rejected')
  const [feedbackState, setFeedbackState] = useState<Record<string, 'saving' | 'saved' | 'error'>>({})
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editedText, setEditedText] = useState('')

  async function recordFeedback(item: EvaluatedSuggestion, action: 'accepted' | 'rejected' | 'ignored' | 'incorrect' | 'edited', text?: string) {
    if (!report.id || !canCollectFeedback) return
    setFeedbackState((current) => ({ ...current, [item.suggestion.id]: 'saving' }))
    try {
      await submitSuggestionFeedback(report.id, {
        suggestion_id: item.suggestion.id,
        action,
        ...(action === 'edited' ? { edited_text: text?.trim() || item.suggestion.text } : {}),
      })
      setFeedbackState((current) => ({ ...current, [item.suggestion.id]: 'saved' }))
      setEditingId(null)
    } catch {
      setFeedbackState((current) => ({ ...current, [item.suggestion.id]: 'error' }))
    }
  }

  const statusCopy = quality?.status === 'unverified'
    ? 'The second evaluation could not finish. Treat these as ideas to verify yourself.'
    : quality?.status === 'partially_verified'
      ? 'Some recommendations need your judgment before you use them.'
      : 'Each recommendation below has source evidence and passed the available checks.'

  return (
    <Section title="Recommendation quality" subtitle={statusCopy}>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Pill tone={quality?.status === 'unverified' ? 'slate' : quality?.status === 'partially_verified' ? 'amber' : 'emerald'}>
          {quality?.status === 'unverified' ? 'Unverified' : quality?.status === 'partially_verified' ? 'Partially verified' : 'Evidence checked'}
        </Pill>
        {quality && <span className="text-slate-600 dark:text-slate-400">{quality.verified_count} checked · {quality.needs_review_count} need review</span>}
        {(quality?.rejected_count ?? 0) > 0 && <span className="text-slate-600 dark:text-slate-400">{quality?.rejected_count} unsafe or duplicate item{quality?.rejected_count === 1 ? '' : 's'} removed</span>}
      </div>
      {visible.length === 0 ? (
        <p className="journey-copy">No candidate-facing recommendations passed the quality gate for this report.</p>
      ) : (
        <div className="grid gap-4">
          {visible.map((item) => {
            const feedback = feedbackState[item.suggestion.id]
            const isEditing = editingId === item.suggestion.id
            return (
              <article
                key={item.suggestion.id}
                id={suggestionDetailId(item.suggestion.id)}
                aria-labelledby={`${suggestionDetailId(item.suggestion.id)}-heading`}
                tabIndex={-1}
                className="journey-focus-target min-w-0 scroll-mt-40 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 id={`${suggestionDetailId(item.suggestion.id)}-heading`} className="journey-subheading">{item.suggestion.text}</h3>
                    <p className="journey-copy mt-1">{item.suggestion.reason}</p>
                  </div>
                  <Pill tone={QUALITY_TONE[item.verification_status]}>{QUALITY_LABEL[item.verification_status]}</Pill>
                </div>
                <RecommendationEvidence suggestion={item.suggestion} mapping={report.result.requirement_evidence} />
                {item.verification_status === 'needs_review' && (
                  <p className="journey-copy mt-3 text-amber-800 dark:text-amber-300">{item.evaluation.explanation}</p>
                )}
                {canCollectFeedback && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button type="button" disabled={feedback === 'saving'} onClick={() => void recordFeedback(item, 'accepted')} className="journey-btn-secondary">Accept</button>
                    <button type="button" disabled={feedback === 'saving'} onClick={() => { setEditingId(item.suggestion.id); setEditedText(item.suggestion.text) }} className="journey-btn-secondary">I changed it</button>
                    <button type="button" disabled={feedback === 'saving'} onClick={() => void recordFeedback(item, 'rejected')} className="journey-btn-secondary">Reject</button>
                    <button type="button" disabled={feedback === 'saving'} onClick={() => void recordFeedback(item, 'ignored')} className="journey-btn-quiet">Skip for now</button>
                    <button type="button" disabled={feedback === 'saving'} onClick={() => void recordFeedback(item, 'incorrect')} className="journey-btn-danger">Report incorrect</button>
                    {feedback === 'saved' && <span role="status" className="text-xs text-emerald-700 dark:text-emerald-400">Thanks — saved.</span>}
                    {feedback === 'error' && <span role="alert" className="text-xs text-rose-700 dark:text-rose-400">Could not save feedback.</span>}
                  </div>
                )}
                {canCollectFeedback && isEditing && (
                  <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                    <label className="journey-label" htmlFor={`suggestion-edit-${item.suggestion.id}`}>How did you change this?</label>
                    <textarea id={`suggestion-edit-${item.suggestion.id}`} className="journey-input mt-1 min-h-20 resize-y" value={editedText} onChange={(event) => setEditedText(event.target.value)} maxLength={1600} />
                    <p className="journey-copy mt-1">We record only that you edited it and the character count, never this text.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => void recordFeedback(item, 'edited', editedText)} className="journey-btn-primary">Save edit signal</button>
                      <button type="button" onClick={() => setEditingId(null)} className="journey-btn-quiet">Cancel</button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </Section>
  )
}

export default function ReportView({
  report,
  readOnly = false,
  isSharedView = false,
}: {
  report: AnalysisResponse
  readOnly?: boolean
  isSharedView?: boolean
}) {
  const { result } = report
  const { status, user, signIn } = useAuth()
  const location = useLocation()
  const [copied, setCopied] = useState(false)
  const [shareLinks, setShareLinks] = useState<ReportShareLink[]>([])
  const [latestShareUrl, setLatestShareUrl] = useState<string | null>(null)
  const [shareLoading, setShareLoading] = useState(false)
  const [shareError, setShareError] = useState<string | null>(null)
  const [activeAction, setActiveAction] = useState<string | null>(null)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
  const pendingFocus = useRef<{ id: string; scroll: boolean } | null>(null)

  const [activeDraft, setActiveDraft] = useState<StructuredResume | null>(() => {
    if (report.structured_resume) return report.structured_resume
    try {
      const stored = sessionStorage.getItem('resumeEditor_appliedDraft')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed.document && (!parsed.reportId || parsed.reportId === report.id)) {
          return parsed.document
        }
      }
    } catch {}
    return null
  })
  const [appliedKeys, setAppliedKeys] = useState<Set<string>>(() => new Set())
  const [applyingIndex, setApplyingIndex] = useState<number | null>(null)
  const [toast, setToast] = useState<{
    message: string
    snippet: string
    section: string
    bulletId?: string
  } | null>(null)
  const toastTimeoutRef = useRef<number | null>(null)

  useEffect(() => {
    if (report.structured_resume) {
      setActiveDraft(report.structured_resume)
    }
  }, [report.structured_resume])

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current)
      }
    }
  }, [])

  function showApplyToast(data: { message: string; snippet: string; section: string; bulletId?: string }) {
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current)
    }
    setToast(data)
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast(null)
    }, 6000)
  }

  function getBaseDraft(): StructuredResume {
    return (
      activeDraft ?? {
        schema_version: '1' as const,
        contact: {
          full_name: result.candidate_name || 'My Resume',
          email: null,
          phone: null,
          location: null,
          links: [],
        },
        summary: null,
        education: [],
        experience: [],
        projects: [],
        achievements: [],
        skills: [],
        section_order: ['summary', 'education', 'experience', 'projects', 'skills', 'achievements'],
      }
    )
  }

  async function handleApplyBullet(bullet: BulletImprovement, index: number) {
    const key = `bullet-${index}`
    if (appliedKeys.has(key) || applyingIndex !== null) return

    let currentDraft = activeDraft
    if (!currentDraft && report.id && status?.resume_editor_available !== false && (!report.id || report.is_owner)) {
      setApplyingIndex(index)
      try {
        const loaded = await getResumeDocument(report.id)
        if (loaded.document) {
          currentDraft = loaded.document
          setActiveDraft(loaded.document)
        }
      } catch {
        // Fallback to base draft if extraction fails
      } finally {
        setApplyingIndex(null)
      }
    }

    const baseDraft = currentDraft ?? getBaseDraft()
    const appliedResult = applyBulletImprovementToResume(baseDraft, bullet)
    setActiveDraft(appliedResult.updated)
    setAppliedKeys((prev) => new Set(prev).add(key))

    try {
      sessionStorage.setItem(
        'resumeEditor_appliedDraft',
        JSON.stringify({
          reportId: report.id ?? null,
          document: appliedResult.updated,
          updatedAt: Date.now(),
        }),
      )
      sessionStorage.setItem(
        'resumeEditor_highlightTarget',
        JSON.stringify({
          section: appliedResult.section,
          bulletId: appliedResult.bulletId,
          snippet: appliedResult.snippet,
        }),
      )
    } catch {}

    showApplyToast({
      message: appliedResult.message,
      snippet: appliedResult.snippet,
      section: appliedResult.section,
      bulletId: appliedResult.bulletId,
    })
  }

  useEffect(() => {
    setActiveAction(null)
  }, [location.pathname])

  const isEditorAvailable = status?.resume_editor_available !== false
  const isReportAccessible = !report.id || report.is_owner
  const canManageSharing = !readOnly && Boolean(user && isReportAccessible && status?.enforcement_mode !== 'disabled')
  const canEditResume = !readOnly && Boolean(user && isEditorAvailable && isReportAccessible)
  const canWriteCoverLetter = !readOnly && Boolean(status?.cover_letter_available !== false)
  const storedJdContext = report.id ? getAnalysisJdContext(report.id) : getAnalysisJdContext()
  const coverLetterState = {
    reportId: report.id ?? null,
    targetCompany: result.target_company ?? null,
    targetRole: result.target_role ?? null,
    candidateName: result.candidate_name ?? null,
    jdText: storedJdContext?.jdText,
    jdUrl: storedJdContext?.jdUrl,
  }
  const coverLetterUrl = report.id ? `/cover-letter?reportId=${report.id}` : '/cover-letter'
  const outreachUrl = report.id ? `/outreach?reportId=${report.id}` : '/outreach'

  const riskTone = RISK_TONE[result.interview_risk.toLowerCase()] ?? 'amber'
  const referralTone = result.referral_ready ? 'emerald' : 'amber'
  const projected = Math.min(
    99,
    result.overall_match + result.roadmap.reduce((sum, item) => sum + item.match_gain, 0),
  )
  const hasResumeImprovements =
    !isSharedView &&
    ((result.resume_additions?.length ?? 0) > 0 ||
      result.bullet_improvements.length > 0 ||
      result.missing_projects.length > 0)
  const hasImprovementPlan = !isSharedView && (result.roadmap.length > 0 || hasResumeImprovements)
  const hasInterviewPrep = !isSharedView && (Boolean(result.interview_prep) || result.interview_questions.length > 0)
  const hasQualitySuggestions = !isSharedView && (result.evaluated_suggestions?.length ?? 0) > 0
  const improvementDetails = hasQualitySuggestions
    ? { section: 'quality', label: 'Review all recommendations' }
    : hasImprovementPlan
      ? { section: 'improve-resume', label: 'Review improvement guidance' }
      : { section: 'fit-and-gaps', label: 'Review fit and gaps' }
  const navigationItems: ReportNavItem[] = isSharedView
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'fit-and-gaps', label: 'Strengths & Role Fit' },
      ]
    : [
        { id: 'overview', label: 'Overview' },
        { id: 'fit-and-gaps', label: 'Fit & gaps' },
        ...(hasQualitySuggestions ? [{ id: 'quality', label: 'Quality checks' }] : []),
        ...(hasImprovementPlan ? [{ id: 'improve-resume', label: 'Improve resume' }] : []),
        ...(hasInterviewPrep ? [{ id: 'interview-prep', label: 'Interview prep' }] : []),
      ]
  const availableSectionIds = new Set(navigationItems.map((item) => item.id))
  const navigationItemIds = navigationItems.map((item) => item.id).join('|')
  const [activeSection, setActiveSection] = useState(() => {
    const hash = typeof window === 'undefined' ? '' : window.location.hash.slice(1)
    return navigationItems.some((item) => item.id === hash) ? hash : navigationItems[0].id
  })

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard unavailable */
    }
  }

  useEffect(() => {
    const reportId = report.id
    if (!canManageSharing || !reportId) return
    getReportShareLinks(reportId)
      .then(setShareLinks)
      .catch((err: Error) => setShareError(err.message))
  }, [canManageSharing, report.id])

  useEffect(() => {
    const requested = typeof window === 'undefined' ? '' : window.location.hash.slice(1)
    if (navigationItems.some((item) => item.id === requested)) {
      setActiveSection(requested)
      return
    }
    setActiveSection((current) => (
      navigationItems.some((item) => item.id === current) ? current : navigationItems[0].id
    ))
  }, [navigationItemIds])

  useEffect(() => {
    const requested = pendingFocus.current
    if (!requested) return
    const target = document.getElementById(requested.id)
    target?.focus({ preventScroll: requested.scroll })
    if (requested.scroll) target?.scrollIntoView({ block: 'start', behavior: 'auto' })
    pendingFocus.current = null
  }, [activeSection])

  function selectSection(id: string, focusTarget?: { id: string; scroll: boolean }) {
    pendingFocus.current = focusTarget ?? null
    setActiveSection(id)
    if (typeof window === 'undefined') return
    const nextUrl = `${window.location.pathname}${window.location.search}#${id}`
    window.history.replaceState(window.history.state, '', nextUrl)
  }

  async function createShareLink() {
    setShareLoading(true)
    setShareError(null)
    try {
      let activeReportId = report.id
      if (!activeReportId) {
        const claimed = await claimTransientReport(report)
        activeReportId = claimed.id
        report.id = claimed.id
        report.persisted = true
        report.is_owner = true
        clearTransientReview()
      }
      if (!activeReportId) {
        throw new Error('Report could not be saved.')
      }
      const created = await createReportShareLink(activeReportId)
      setShareLinks((current) => [created, ...current])
      const shareUrl = buildShowcaseUrl(created.token)
      setLatestShareUrl(shareUrl)
      await copyText(shareUrl)
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Could not create a share link.')
    } finally {
      setShareLoading(false)
    }
  }

  async function revokeShareLink(shareLinkId: string) {
    if (!report.id) return
    setShareLoading(true)
    setShareError(null)
    try {
      await revokeReportShareLink(report.id, shareLinkId)
      setShareLinks((current) => current.map((link) => (
        link.id === shareLinkId ? { ...link, revoked_at: new Date().toISOString() } : link
      )))
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Could not revoke the share link.')
    } finally {
      setShareLoading(false)
    }
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {isSharedView && (
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 px-2.5 py-0.5 text-xs font-semibold text-teal-700 dark:text-teal-300">
                <Sparkles className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                Candidate Fit Showcase
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Verified Candidate Profile
              </span>
            </div>
          )}
          <h1 className="journey-title">
            {result.candidate_name ? `${result.candidate_name}'s ` : ''}{isSharedView ? 'Candidate Fit Profile' : 'Readiness Report'}
          </h1>
          <p className="journey-copy mt-1">
            {result.target_role || 'Target role'}
            {result.target_company ? ` · ${result.target_company}` : ''}
          </p>
        </div>
        <div className="flex max-w-full flex-wrap gap-2">
          {isSharedView ? (
            <Link
              to="/"
              className="btn-outline px-4 py-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              Explore TryResumeIQ
            </Link>
          ) : (
            <>
          {user && canEditResume ? (
            <Link 
              to={report.id ? `/report/${report.id}/resume` : '/resume-editor/new'} 
              className={`journey-btn-secondary ${activeAction === 'edit' ? 'border-brand-500 bg-brand-50/70 text-brand-900 shadow-sm' : ''}`}
              onClick={() => {
                setActiveAction('edit')
                // Keep the one-time handoff in this browser tab only.
                const guidanceData = {
                  ats_score: result.ats_score,
                  potential_score: result.potential_score,
                  vault_score_delta: result.vault_score_delta,
                  vault_remediations: result.vault_remediations || [],
                  resume_additions: result.resume_additions || [],
                  bullet_improvements: result.bullet_improvements || [],
                  missing_skills: result.missing_skills || [],
                  missing_projects: result.missing_projects || [],
                  strengths: result.strengths || [],
                  target_role: result.target_role,
                  target_company: result.target_company,
                  suggestion_quality: result.suggestion_quality,
                  evaluated_suggestions: result.evaluated_suggestions ?? [],
                }
                sessionStorage.setItem('resumeEditor_preloadedGuidance', JSON.stringify(guidanceData))
              }}
            >
              {activeAction === 'edit' && <Loader2 className="h-4 w-4 animate-spin text-brand-600" aria-hidden="true" />}
              Edit and improve resume
            </Link>
          ) : !user && !readOnly && isEditorAvailable ? (
            <button
              type="button"
              onClick={() => {
                setActiveAction('edit-signin')
                const guidanceData = {
                  ats_score: result.ats_score,
                  potential_score: result.potential_score,
                  vault_score_delta: result.vault_score_delta,
                  vault_remediations: result.vault_remediations || [],
                  resume_additions: result.resume_additions || [],
                  bullet_improvements: result.bullet_improvements || [],
                  missing_skills: result.missing_skills || [],
                  missing_projects: result.missing_projects || [],
                  strengths: result.strengths || [],
                  target_role: result.target_role,
                  target_company: result.target_company,
                  suggestion_quality: result.suggestion_quality,
                  evaluated_suggestions: result.evaluated_suggestions ?? [],
                }
                sessionStorage.setItem('resumeEditor_preloadedGuidance', JSON.stringify(guidanceData))
                signIn(location.pathname + location.search)
              }}
              className={`journey-btn-secondary inline-flex items-center gap-1.5 ${activeAction === 'edit-signin' ? 'border-brand-500 bg-brand-50/70 text-brand-900 shadow-sm' : ''}`}
              title="Sign in to edit and improve your resume"
            >
              {activeAction === 'edit-signin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              Edit and improve resume
            </button>
          ) : null}

          {canWriteCoverLetter && user ? (
            <Link
              to={coverLetterUrl}
              state={coverLetterState}
              onClick={() => setActiveAction('cover-letter')}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all ${
                activeAction === 'cover-letter'
                  ? 'border-[#ff2d95]/50 bg-[#ff2d95]/20 text-[#ff2d95] shadow-inner dark:border-[#ff2d95]/60 dark:bg-[#ff2d95]/25 dark:text-rose-200'
                  : 'border-rose-200/80 bg-rose-50/60 text-rose-700 hover:bg-rose-100 hover:border-rose-300 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50 dark:hover:border-rose-800'
              }`}
            >
              {activeAction === 'cover-letter' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#ff2d95]" aria-hidden="true" />
              ) : (
                <Mail className="h-4 w-4 text-[#ff2d95]" aria-hidden="true" />
              )}
              Write tailored cover letter
            </Link>
          ) : !user && !readOnly && status?.cover_letter_available !== false ? (
            <button
              type="button"
              onClick={() => {
                setActiveAction('cover-signin')
                signIn(location.pathname + location.search)
              }}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all ${
                activeAction === 'cover-signin'
                  ? 'border-[#ff2d95]/50 bg-[#ff2d95]/20 text-[#ff2d95] shadow-inner dark:border-[#ff2d95]/60 dark:bg-[#ff2d95]/25 dark:text-rose-200'
                  : 'border-rose-200/80 bg-rose-50/60 text-rose-700 hover:bg-rose-100 hover:border-rose-300 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50 dark:hover:border-rose-800'
              }`}
              title="Sign in to generate a tailored cover letter"
            >
              {activeAction === 'cover-signin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ff2d95]" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-rose-400 dark:text-rose-500" aria-hidden="true" />
              )}
              <Mail className="h-4 w-4 text-[#ff2d95]" aria-hidden="true" />
              Write tailored cover letter
            </button>
          ) : null}

          {user ? (
            <Link
              to={outreachUrl}
              state={coverLetterState}
              onClick={() => setActiveAction('outreach')}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all ${
                activeAction === 'outreach'
                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-700 shadow-inner dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-emerald-200/80 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50 dark:hover:border-emerald-800'
              }`}
            >
              {activeAction === 'outreach' ? (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              )}
              Recruiter outreach kit
            </Link>
          ) : !readOnly ? (
            <button
              type="button"
              onClick={() => {
                setActiveAction('outreach-signin')
                signIn(location.pathname + location.search)
              }}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all ${
                activeAction === 'outreach-signin'
                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-700 shadow-inner dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-emerald-200/80 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50 dark:hover:border-emerald-800'
              }`}
              title="Sign in to create a recruiter outreach kit"
            >
              {activeAction === 'outreach-signin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" aria-hidden="true" />
              )}
              <Send className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Recruiter outreach kit
            </button>
          ) : null}

          {canManageSharing ? (
            <button
              type="button"
              onClick={() => void createShareLink()}
              disabled={shareLoading}
              className={`journey-btn-secondary ${
                shareLoading
                  ? 'border-brand-500 bg-brand-50/70 text-brand-900'
                  : copied
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : ''
              }`}
              title="Create a separate, expiring link that you can revoke"
            >
              {shareLoading && <Loader2 className="h-4 w-4 animate-spin text-brand-600" aria-hidden="true" />}
              {shareLoading ? 'Preparing link…' : copied ? '✓ Link copied' : 'Create share link'}
            </button>
          ) : !user && !readOnly && status?.enforcement_mode !== 'disabled' ? (
            <button
              type="button"
              onClick={() => {
                setActiveAction('share-signin')
                signIn(location.pathname + location.search)
              }}
              className={`journey-btn-secondary inline-flex items-center gap-1.5 ${
                activeAction === 'share-signin' ? 'border-slate-600 bg-slate-100 text-slate-900' : ''
              }`}
              title="Sign in to create a private share link"
            >
              {activeAction === 'share-signin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-600" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              Create share link
            </button>
          ) : null}

          {!readOnly && !canManageSharing && user && status?.enforcement_mode === 'disabled' && (
            <button type="button" onClick={() => void copyText(window.location.href)} className="journey-btn-secondary" title="Legacy shareable link works for 24 hours after the analysis">
              {copied ? '✓ Copied — expires in 24h' : 'Copy share link'}
            </button>
          )}

          <Link 
            to="/#analyze" 
            onClick={() => setActiveAction('new-analysis')}
            className={`journey-btn-secondary ${activeAction === 'new-analysis' ? 'border-slate-600 bg-slate-100 text-slate-900' : ''}`}
          >
            {activeAction === 'new-analysis' && <Loader2 className="h-4 w-4 animate-spin text-slate-600" aria-hidden="true" />}
            New analysis
          </Link>
            </>
          )}
        </div>
      </div>

      {canManageSharing && (
        <div className="border-y border-slate-200 dark:border-slate-800 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="journey-heading">Private sharing</h2>
              <p className="journey-copy mt-1">Share links are separate from this report ID and can be revoked at any time.</p>
              <p className="journey-copy mt-1 text-xs text-slate-500 dark:text-slate-400">
                Shared links display an executive candidate showcase of your match score and strengths. Private rewrites, missing skills, and interview prep are excluded.
              </p>
              {result.requirement_evidence && <p className="journey-copy mt-1">Anyone with an active share link can also read the cited resume and job-description excerpts in this report.</p>}
            </div>
            {latestShareUrl && (
              <button type="button" onClick={() => void copyText(latestShareUrl)} className="journey-btn-quiet">
                Copy newest link
              </button>
            )}
          </div>
          {shareError && <p className="mt-3 text-sm text-rose-700 dark:text-rose-400">{shareError}</p>}
          {shareLinks.length > 0 && (
            <div className="mt-4 grid gap-2">
              {shareLinks.map((link) => {
                const revoked = Boolean(link.revoked_at)
                const expired = new Date(link.expires_at).getTime() <= Date.now()
                return (
                  <div key={link.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 px-3 py-2 text-sm">
                    <span className="text-slate-600 dark:text-slate-400">
                      {revoked ? 'Revoked' : expired ? 'Expired' : `Active until ${new Date(link.expires_at).toLocaleString()}`}
                    </span>
                    {!revoked && !expired && (
                      <button type="button" onClick={() => void revokeShareLink(link.id)} disabled={shareLoading} className="journey-btn-danger">
                        Revoke
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <ReportNavigator items={navigationItems} activeId={activeSection} onSelect={selectSection} />

      <div className="grid min-w-0 gap-6">
        {!isSharedView && (
          <SuggestionQualityNotice
            quality={result.suggestion_quality}
            onReviewEvidence={hasQualitySuggestions && activeSection !== 'quality' ? () => selectSection('quality') : undefined}
            actionClassName="journey-btn-quiet -ml-2"
            className="leading-6"
          />
        )}
        {activeSection === 'overview' && (
        <div id="report-panel-overview" role="tabpanel" aria-labelledby="report-tab-overview" className="grid gap-6">
          {!isSharedView && (
            <NextImprovements
              suggestions={result.evaluated_suggestions ?? []}
              onReview={(suggestion) => {
                const target = resolveImprovementTarget(suggestion, result, availableSectionIds)
                selectSection(target.section, { id: target.targetId ?? `report-tab-${target.section}`, scroll: true })
              }}
              onReviewEvidence={(id) => selectSection('quality', { id: suggestionDetailId(id), scroll: true })}
              onExplore={() => selectSection(improvementDetails.section, { id: `report-tab-${improvementDetails.section}`, scroll: false })}
              exploreLabel={improvementDetails.label}
            />
          )}
          {result.level_fit && LEVEL_FIT_META[result.level_fit.toLowerCase()] && (
            <div className={`flex items-start gap-3 rounded-2xl border p-4 ${LEVEL_FIT_META[result.level_fit.toLowerCase()].wrap}`}>
              <span className="mt-0.5 text-lg">{LEVEL_FIT_META[result.level_fit.toLowerCase()].icon}</span>
              <div>
                <div className={`text-sm font-semibold ${LEVEL_FIT_META[result.level_fit.toLowerCase()].label}`}>
                  {LEVEL_FIT_META[result.level_fit.toLowerCase()].title} · {result.level_fit}
                </div>
                {result.level_fit_note && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{result.level_fit_note}</p>}
              </div>
            </div>
          )}

          <div className="card journey-panel grid items-center gap-6 md:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-center">
              <ScoreRing value={result.overall_match} size={148} label="Overall match" />
              <div className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-400">Overall match</div>
            </div>
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={referralTone}>{result.referral_ready ? '✓ Referral ready' : 'Not referral-ready yet'}</Pill>
                <Pill tone={referralTone}>{result.referral_recommendation}</Pill>
                <Pill tone={riskTone}>Interview risk: {result.interview_risk}</Pill>
              </div>
              <p className="journey-copy text-slate-700 dark:text-slate-300">{result.summary}</p>
              <p className="journey-copy">
                <span className="font-medium text-slate-700 dark:text-slate-200">Referral rationale:</span> {result.referral_reason}
              </p>
            </div>
          </div>

          <div className="journey-metrics">
            <div className="journey-metric-pair">
              <Stat label="Resume score" value={result.resume_score} />
              <AtsScoreGuide
                score={result.ats_score}
                potentialScore={result.potential_score}
                vaultScoreDelta={result.vault_score_delta}
                onOpenVaultRemediations={
                  result.vault_remediations && result.vault_remediations.length > 0 && !isSharedView
                    ? () => setVaultModalOpen(true)
                    : undefined
                }
              />
            </div>
            <div className="journey-metric-pair">
              <Stat label="Experience match" value={result.experience_match} />
              <Stat label="Interview readiness" value={result.interview_probability} />
            </div>
          </div>

          {result.vault_remediations && result.vault_remediations.length > 0 && !isSharedView && (
            <>
              <div className="rounded-2xl border border-brand-200 dark:border-brand-800/80 bg-gradient-to-r from-brand-50/80 via-white to-brand-50/50 dark:from-brand-950/40 dark:via-slate-900 dark:to-brand-950/20 p-4 sm:p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300">
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                          Potential ATS Score: {result.potential_score}%
                        </h3>
                        <span className="inline-flex items-center rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          +{result.vault_score_delta ?? (typeof result.potential_score === 'number' ? result.potential_score - result.ats_score : 0)} pts with Vault
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        {result.vault_remediations.length} missing {result.vault_remediations.length === 1 ? 'requirement matches' : 'requirements match'} accomplishments in your Career Vault.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVaultModalOpen(true)}
                    className="journey-btn-primary inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs sm:text-sm font-semibold shadow-xs"
                    aria-label={`Review ${result.vault_remediations.length} Vault wins`}
                  >
                    Review Vault Wins ({result.vault_remediations.length})
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <VaultRemediationModal
                open={vaultModalOpen}
                onClose={() => setVaultModalOpen(false)}
                remediations={result.vault_remediations}
                currentScore={result.ats_score}
                potentialScore={result.potential_score}
                vaultScoreDelta={result.vault_score_delta}
                editorUrl={report.id ? `/report/${report.id}/resume` : '/resume-editor/new'}
                onOpenEditor={() => {
                  const guidanceData = {
                    ats_score: result.ats_score,
                    potential_score: result.potential_score,
                    vault_score_delta: result.vault_score_delta,
                    vault_remediations: result.vault_remediations || [],
                    resume_additions: result.resume_additions || [],
                    bullet_improvements: result.bullet_improvements || [],
                    missing_skills: result.missing_skills || [],
                    missing_projects: result.missing_projects || [],
                    strengths: result.strengths || [],
                    target_role: result.target_role,
                    target_company: result.target_company,
                    suggestion_quality: result.suggestion_quality,
                    evaluated_suggestions: result.evaluated_suggestions ?? [],
                  }
                  sessionStorage.setItem('resumeEditor_preloadedGuidance', JSON.stringify(guidanceData))
                }}
              />
            </>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            <Section title="Profile at a glance" subtitle="Compare five readiness signals">
              <ScoreRadar result={result} />
            </Section>
            {isSharedView ? (
              <Section title="Demonstrated skills" subtitle="Verified matches against role requirements">
                <div className="flex flex-wrap gap-2">
                  {result.strengths.length ? (
                    result.strengths.map((skill) => (
                      <Pill key={skill} tone="emerald">✓ {skill}</Pill>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">Skills analyzed against role requirements.</p>
                  )}
                </div>
              </Section>
            ) : (
              <Section title="Skills coverage" subtitle="Matched vs missing">
                <SkillsCoverage matched={result.strengths.length} missing={result.missing_skills.length} />
              </Section>
            )}
          </div>
        </div>
        )}

        {activeSection === 'fit-and-gaps' && (
        <div id="report-panel-fit-and-gaps" role="tabpanel" aria-labelledby="report-tab-fit-and-gaps" className="grid gap-6">
          {result.requirement_evidence && <RequirementEvidenceView mapping={result.requirement_evidence} onlySupported={isSharedView} />}
          <div className={`grid gap-6 ${isSharedView ? 'grid-cols-1' : 'md:grid-cols-2'}`}>
            <Section title="Strengths" subtitle="Skills that match the job description">
              <div className="flex flex-wrap gap-2">
                {result.strengths.length ? (
                  result.strengths.map((skill) => <Pill key={skill} tone="emerald">✓ {skill}</Pill>)
                ) : (
                  <p className="text-sm text-slate-500">No strong matches detected yet.</p>
                )}
              </div>
            </Section>
            {!isSharedView && (
              <div id="report-section-missing-skills" tabIndex={-1} className="journey-focus-target scroll-mt-28">
                <Section title={result.requirement_evidence ? 'Skills to review' : 'Missing skills'} subtitle={result.requirement_evidence ? 'Model-identified gaps to compare with the source evidence' : 'Gaps to close before applying'}>
                  <div className="flex flex-wrap gap-2">
                    {result.missing_skills.length ? (
                      result.missing_skills.map((skill, index) => (
                        <span key={skill} id={`report-missing-skill-${index}`} tabIndex={-1} className="journey-focus-target inline-block rounded-full">
                          <Pill tone="rose">✕ {skill}</Pill>
                        </span>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">No critical gaps — nice work.</p>
                    )}
                  </div>
                </Section>
              </div>
            )}
          </div>

          {result.company_scoring && (
            <Section
              title={`${result.company_scoring.company} fit`}
              subtitle="Company-specific evaluation"
              right={<Pill tone={scoreTone(result.company_scoring.fit_score)}>{result.company_scoring.fit_score}% fit</Pill>}
            >
              <CompanyRadar dimensions={result.company_scoring.dimensions} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.company_scoring.dimensions.map((dimension) => (
                  <div key={dimension.name} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{dimension.name}</span>
                      <Pill tone={dimensionTone(dimension.score)}>{dimension.score}</Pill>
                    </div>
                    {dimension.note && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{dimension.note}</p>}
                  </div>
                ))}
              </div>
              {result.company_scoring.notes.length > 0 && (
                <ul className="mt-4 space-y-1 text-sm text-slate-500 dark:text-slate-400">
                  {result.company_scoring.notes.map((note, index) => <li key={index}>• {note}</li>)}
                </ul>
              )}
            </Section>
          )}
        </div>
        )}

        {activeSection === 'quality' && hasQualitySuggestions && (
          <div id="report-panel-quality" role="tabpanel" aria-labelledby="report-tab-quality" className="grid gap-6">
            <SuggestionQualityPanel
              report={report}
              canCollectFeedback={!readOnly && Boolean(report.id && user && report.is_owner && status?.enforcement_mode !== 'disabled')}
            />
          </div>
        )}

        {activeSection === 'improve-resume' && hasImprovementPlan && (
          <div id="report-panel-improve-resume" role="tabpanel" aria-labelledby="report-tab-improve-resume" className="grid gap-6">
            {result.roadmap.length > 0 && (
              <div id="report-section-roadmap" tabIndex={-1} className="journey-focus-target scroll-mt-28">
                <Section
                  title="Learning roadmap"
                  subtitle="Close these gaps to raise your match"
                  right={
                    <div className="text-right">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Projected match</div>
                      <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{projected}%</div>
                    </div>
                  }
                >
                  <div className="mb-4">
                    <MatchClimb current={result.overall_match} roadmap={result.roadmap} projected={projected} />
                  </div>
                  <div className="grid gap-3">
                    {result.roadmap.map((item) => (
                      <div key={item.skill} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900 dark:text-slate-100">{item.skill}</span>
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">+{item.match_gain}%</span>
                          </div>
                          <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {item.resource_url ? (
                              <a href={item.resource_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline dark:text-brand-400">{item.resource}</a>
                            ) : (
                              item.resource
                            )}
                            {item.provider ? ` · ${item.provider}` : ''}
                          </div>
                        </div>
                        <span className="whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">~{item.hours}h</span>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>
            )}

            {result.resume_additions && result.resume_additions.length > 0 && (
              <div id="report-section-resume-additions" tabIndex={-1} className="journey-focus-target scroll-mt-28">
                <Section title="What to add to your resume" subtitle="Concrete, job-specific additions to raise your fit">
                  <div className="grid gap-3">
                    {result.resume_additions.map((addition, index) => (
                      <div
                        key={index}
                        id={`report-addition-${index}`}
                        tabIndex={-1}
                        className="journey-focus-target scroll-mt-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <Pill tone="brand">{addition.section}</Pill>
                          <div className="min-w-0">
                            <p className="text-slate-800 dark:text-slate-200"><span className="mr-1 font-bold text-emerald-600 dark:text-emerald-400">+</span>{addition.add}</p>
                            {addition.reason && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{addition.reason}</p>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>
            )}

            {result.bullet_improvements.length > 0 && (
              <div id="report-section-bullet-rewrites" tabIndex={-1} className="journey-focus-target scroll-mt-28">
                <Section title="Bullet rewrites" subtitle="Stronger, quantified phrasing">
                  <div className="grid gap-4">
                    {result.bullet_improvements.map((bullet, index) => {
                      const isApplied = appliedKeys.has(`bullet-${index}`)
                      return (
                        <div
                          key={index}
                          id={`report-bullet-${index}`}
                          tabIndex={-1}
                          className="journey-focus-target scroll-mt-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4"
                        >
                          <div className="text-sm text-slate-500 line-through decoration-rose-400 dark:text-slate-400">{bullet.original}</div>
                          <div className="mt-2 text-slate-900 dark:text-slate-100"><span className="mr-1 text-emerald-600 dark:text-emerald-400">→</span>{bullet.improved}</div>
                          <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/60">
                            {bullet.reason ? <div className="text-xs text-slate-500 dark:text-slate-400">{bullet.reason}</div> : <div />}
                            {!readOnly && (
                              <div className="shrink-0 self-end sm:self-auto">
                                {isApplied ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    Applied
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={applyingIndex !== null}
                                    onClick={() => handleApplyBullet(bullet, index)}
                                    className="journey-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:text-brand-800 disabled:opacity-60 disabled:cursor-not-allowed"
                                  >
                                    {applyingIndex === index ? (
                                      <>
                                        <LoaderCircle className="h-3.5 w-3.5 animate-spin text-brand-600 dark:text-brand-400 motion-reduce:animate-none" aria-hidden="true" />
                                        Applying...
                                      </>
                                    ) : (
                                      <>
                                        <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                                        Apply to Resume
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Section>
              </div>
            )}

            {result.missing_projects.length > 0 && (
              <div id="report-section-missing-projects" tabIndex={-1} className="journey-focus-target scroll-mt-28">
                <Section title="Projects that would strengthen your profile">
                  <ul className="grid gap-2">
                    {result.missing_projects.map((project, index) => (
                      <li key={index} className="flex gap-2 text-slate-700 dark:text-slate-300"><span className="text-brand-600 dark:text-brand-400">▹</span><span>{project}</span></li>
                    ))}
                  </ul>
                </Section>
              </div>
            )}
          </div>
        )}

        {activeSection === 'interview-prep' && hasInterviewPrep && (
          <div id="report-panel-interview-prep" role="tabpanel" aria-labelledby="report-tab-interview-prep" className="grid gap-6">
            {result.interview_prep && <InterviewPrepDetails interviewPrep={result.interview_prep} />}

            {result.interview_questions.length > 0 && (
              <Section
                title="Interview questions from your resume"
                subtitle={`${result.interview_questions.length} tailored questions · click to expand`}
                collapsible
                defaultOpen={false}
              >
                <div className="grid gap-5">
                  {groupByCategory(result.interview_questions).map(([category, questions]) => (
                    <div key={category}>
                      <div className="mb-2"><Pill tone="brand">{category}</Pill></div>
                      <ul className="grid gap-2">
                        {questions.map((question, index) => (
                          <li key={index} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
                            <div className="text-slate-900 dark:text-slate-100">{question.question}</div>
                            <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-slate-400">
                              {question.based_on && <span>Based on: {question.based_on}</span>}
                              {question.hint && (
                                <span className="inline-flex items-center gap-1">
                                  <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
                                  {question.hint}
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </div>
        )}
      </div>

      {isSharedView ? (
        <section aria-labelledby="showcase-footer-heading" className="card mt-2 overflow-hidden border-brand-100 bg-gradient-to-br from-brand-50/70 via-white to-sky-50/50 p-6 sm:p-8 shadow-sm dark:border-brand-900/40 dark:from-brand-950/40 dark:via-slate-900 dark:to-sky-950/30">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300 mb-2">
                <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" /> Candidate Qualification Showcase
              </div>
              <h2 id="showcase-footer-heading" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                Evaluating {result.candidate_name || 'this candidate'} for {result.target_role ? `${result.target_role}${result.target_company ? ` at ${result.target_company}` : ''}` : 'this role'}?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                This shared profile highlights verified qualifications, demonstrated strengths, and overall role match. Resume editing coaching, bullet rewrites, and interview preparation remain private to the candidate.
              </p>
            </div>
            <Link
              to="/"
              className="btn-primary px-5 py-3 text-sm font-bold shadow-lg shadow-brand-500/20 shrink-0"
            >
              Explore TryResumeIQ
            </Link>
          </div>
        </section>
      ) : (
        !readOnly && status?.cover_letter_available !== false && (
          <section aria-labelledby="report-cover-letter-callout-heading" className="card mt-2 overflow-hidden border-rose-200/70 bg-gradient-to-br from-rose-50/60 via-white to-pink-50/40 p-6 sm:p-8 shadow-sm dark:border-rose-900/40 dark:from-rose-950/40 dark:via-slate-900 dark:to-pink-950/20">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#ff2d95]" /> Next Step for your Application
                </div>
                <h2 id="report-cover-letter-callout-heading" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                  Ready to apply for {result.target_role ? `${result.target_role}${result.target_company ? ` at ${result.target_company}` : ''}` : 'this role'}?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Generate a job-tailored cover letter highlighting your matched strengths and directly addressing the key requirements identified in this report.
                </p>
              </div>
              {user ? (
                <Link
                  to={coverLetterUrl}
                  state={coverLetterState}
                  onClick={() => setActiveAction('callout-cover')}
                  className={`inline-flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-[#ff2d95] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/25 transition-all ${
                    activeAction === 'callout-cover'
                      ? 'bg-pink-700 shadow-inner'
                      : 'hover:bg-pink-600 hover:shadow-xl hover:shadow-pink-500/35 active:scale-[0.98]'
                  }`}
                >
                  {activeAction === 'callout-cover' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
                  ) : (
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  )}
                  Generate Cover Letter
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveAction('callout-signin')
                    signIn(location.pathname + location.search)
                  }}
                  className={`inline-flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-[#ff2d95] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/25 transition-all ${
                    activeAction === 'callout-signin'
                      ? 'bg-pink-700 shadow-inner'
                      : 'hover:bg-pink-600 hover:shadow-xl hover:shadow-pink-500/35 active:scale-[0.98]'
                  }`}
                >
                  {activeAction === 'callout-signin' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
                  ) : (
                    <>
                      <Lock className="h-4 w-4 text-pink-200" aria-hidden="true" />
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                  Sign in to Generate Cover Letter
                </button>
              )}
            </div>
          </section>
        )
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 max-w-md animate-in fade-in slide-in-from-bottom-5 duration-300 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 p-4 shadow-xl shadow-emerald-950/10 dark:shadow-black/60"
        >
          <div className="flex items-start gap-3">
            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
              <Check className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {toast.message}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 italic">
                &ldquo;{toast.snippet}&rdquo;
              </p>
              <div className="mt-2.5 flex items-center gap-3">
                <Link
                  to={report.id ? `/report/${report.id}/resume` : '/resume-editor/new'}
                  onClick={() => {
                    const guidanceData = {
                      ats_score: result.ats_score,
                      potential_score: result.potential_score,
                      vault_score_delta: result.vault_score_delta,
                      vault_remediations: result.vault_remediations || [],
                      resume_additions: result.resume_additions || [],
                      bullet_improvements: result.bullet_improvements || [],
                      missing_skills: result.missing_skills || [],
                      missing_projects: result.missing_projects || [],
                      strengths: result.strengths || [],
                      target_role: result.target_role,
                      target_company: result.target_company,
                      suggestion_quality: result.suggestion_quality,
                      evaluated_suggestions: result.evaluated_suggestions ?? [],
                    }
                    sessionStorage.setItem('resumeEditor_preloadedGuidance', JSON.stringify(guidanceData))
                    sessionStorage.setItem(
                      'resumeEditor_highlightTarget',
                      JSON.stringify({ section: toast.section, bulletId: toast.bulletId, snippet: toast.snippet }),
                    )
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Open in Editor <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
