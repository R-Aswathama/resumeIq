import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, Archive, ArrowRight, Check, CheckCircle2, Loader2, LoaderCircle, Lock, Mail, Send, Sparkles, Target, TrendingUp, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { claimTransientReport, createReportShareLink, getReportShareLinks, getResumeDocument, revokeReportShareLink } from '../api/client'
import { clearTransientReview } from '../transientReview'
import { getAnalysisJdContext } from '../analysisJdStorage'
import type { AnalysisResponse, AnalysisResult, ApplicationReadinessStatus, BulletImprovement, EvaluatedSuggestion, ReportShareLink, ResumeAddition, StructuredResume, VaultRemediation } from '../types'
import { applyAdditionToResume, applyBulletImprovementToResume } from './ResumeEditor/resumeDraft'
import { applyVaultAdditionToResume } from './ResumeEditor/vaultUpgradeApply'
import { Pill, ScoreRing, Section, scoreTone } from './ui'
import { SkillsCoverage } from './charts'
import ReportNavigator, { type ReportNavItem } from './ReportNavigator'
import AtsScoreGuide from './AtsScoreGuide'
import { getNextImprovements, getSourceEvidence, isBogusEvaluatedSuggestion } from './reportSuggestions'
import RecommendationEvidence, { RequirementEvidenceView, isMeaningfulRequirement } from './RecommendationEvidence'
import { buildShowcaseUrl } from '../showcaseUrl'

const LEVEL_FIT_META: Record<string, { wrap: string; label: string; icon: ReactNode; title: string }> = {
  overqualified: {
    wrap: 'border-brand-200 bg-brand-50/80 dark:border-brand-800/80 dark:bg-brand-950/40',
    label: 'text-brand-700 dark:text-brand-300',
    icon: <TrendingUp className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />,
    title: 'You exceed this role’s level',
  },
  underqualified: {
    wrap: 'border-amber-200 bg-amber-50/80 dark:border-amber-800/80 dark:bg-amber-950/40',
    label: 'text-amber-700 dark:text-amber-300',
    icon: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
    title: 'This role is a stretch',
  },
  'right-leveled': {
    wrap: 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-800/80 dark:bg-emerald-950/40',
    label: 'text-emerald-700 dark:text-emerald-300',
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />,
    title: 'Well-matched to this level',
  },
}

const READINESS_META: Record<
  ApplicationReadinessStatus,
  {
    label: string
    tone: 'emerald' | 'amber' | 'rose'
    wrap: string
    icon: ReactNode
    title: string
  }
> = {
  ready: {
    label: 'Ready to Apply',
    tone: 'emerald',
    wrap: 'border-emerald-200/90 bg-emerald-50/75 dark:border-emerald-800/70 dark:bg-emerald-950/35',
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />,
    title: 'High readiness: you meet the core requirements',
  },
  strategic_apply: {
    label: 'Strategic Apply',
    tone: 'amber',
    wrap: 'border-amber-200/90 bg-amber-50/75 dark:border-amber-800/70 dark:bg-amber-950/35',
    icon: <Sparkles className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
    title: 'Strategic apply: must-haves met, optional bonus skills missing',
  },
  blocked: {
    label: 'Critical Blocker Detected',
    tone: 'rose',
    wrap: 'border-rose-200/90 bg-rose-50/75 dark:border-rose-800/70 dark:bg-rose-950/35',
    icon: <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />,
    title: 'Blocker detected: one or more must-have requirements are missing',
  },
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

function cleanSuggestionText(text: string): string {
  const match = text.match(/^Verify whether (.+?) is relevant to the role before changing your resume\.$/i)
  if (match && (match[1].split(/\s+/).length > 6 || /[.;,]/.test(match[1]))) {
    const cleaned = match[1].trim().replace(/[,;]\s*$/, '')
    return cleaned.endsWith('.') ? cleaned : `${cleaned}.`
  }
  return text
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

  // 2. Missing skill -> 'fit-and-gaps' (Missing skills section)
  if (suggestion.category === 'missing_skill') {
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

  // 4. Job fit -> 'fit-and-gaps'
  if (suggestion.category === 'job_fit') {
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

const REPORT_CARD_CLASS = 'rounded-xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900'
const REPORT_PRIMARY_BTN = 'inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-600 px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50'
const REPORT_SECONDARY_BTN = 'inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-[13px] font-medium text-slate-700 shadow-xs transition-colors duration-150 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-white'

function effectiveVerificationStatus(
  status: EvaluatedSuggestion['verification_status'],
  evaluator?: string | null,
): EvaluatedSuggestion['verification_status'] {
  if (status === 'verified' && evaluator !== 'azure_openai') {
    return evaluator === 'unavailable' || !evaluator ? 'unverified' : 'needs_review'
  }
  return status
}

function NextImprovements({
  suggestions,
  evaluator,
  onReview,
  onReviewEvidence,
  onExplore,
  exploreLabel,
}: {
  suggestions: EvaluatedSuggestion[]
  evaluator?: string | null
  onReview: (suggestion: EvaluatedSuggestion['suggestion']) => void
  onReviewEvidence?: (id: string) => void
  onExplore: () => void
  exploreLabel: string
}) {
  const priorities = getNextImprovements(suggestions)

  return (
    <section aria-labelledby="next-improvements-heading" className={`${REPORT_CARD_CLASS} overflow-hidden`}>
      <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-zinc-800">
        <h2 id="next-improvements-heading" className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">Your next improvements</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
          {priorities.length > 0
            ? 'Start with these source-backed recommendations, ordered by priority. Review each one before changing your resume.'
            : 'No source-backed priorities are available for this report. Review the full guidance and check its evidence before making changes.'}
        </p>
      </div>
      {priorities.length > 0 && (
        <ol aria-label="Prioritized improvements" role="list" className="divide-y divide-slate-100 dark:divide-zinc-800">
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
              <li
                key={suggestion.id}
                className={`p-5 sm:p-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center ${
                  index === 0 ? 'bg-slate-50/70 dark:bg-zinc-800/35' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="mb-2.5 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      aria-hidden="true"
                      className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${
                        index === 0
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-zinc-950'
                          : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {index + 1}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-zinc-100">{isSkillGap ? 'Build or demonstrate a skill' : meta.label}</span>
                    <span className="text-slate-400 dark:text-zinc-500" aria-hidden="true">·</span>
                    <span className="font-medium text-slate-500 dark:text-zinc-400">{suggestion.priority === 'high' ? 'High' : suggestion.priority === 'medium' ? 'Medium' : 'Low'} priority</span>
                    {onReviewEvidence ? (
                      <button
                        type="button"
                        onClick={() => onReviewEvidence(suggestion.id)}
                        title="Review evidence and quality checks"
                        className="rounded-full focus:outline-none focus:ring-2 focus:ring-brand-500 hover:opacity-80 transition-opacity"
                      >
                        <Pill tone={QUALITY_TONE[effectiveVerificationStatus(item.verification_status, evaluator)]}>
                          {QUALITY_LABEL[effectiveVerificationStatus(item.verification_status, evaluator)]}
                        </Pill>
                      </button>
                    ) : (
                      <Pill tone={QUALITY_TONE[effectiveVerificationStatus(item.verification_status, evaluator)]}>
                        {QUALITY_LABEL[effectiveVerificationStatus(item.verification_status, evaluator)]}
                      </Pill>
                    )}
                  </div>
                  <h3 id={headingId} className="text-base font-semibold leading-snug text-slate-900 dark:text-zinc-100">{cleanSuggestionText(suggestion.text)}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
                    <span className="font-semibold text-slate-800 dark:text-zinc-100">Why it matters:</span> {suggestion.reason}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-medium text-slate-500 dark:text-zinc-400">Where to look:</span>
                    <span className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {locations.length > 0 ? locations.join('; ') : meta.location}
                    </span>
                  </div>
                  {isSkillGap && (
                    <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-zinc-400">
                      If you already have this experience, describe it with evidence. Otherwise, build the skill before adding it to your resume.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-describedby={headingId}
                  onClick={() => onReview(suggestion)}
                  className={index === 0 ? `${REPORT_PRIMARY_BTN} w-fit` : `${REPORT_SECONDARY_BTN} w-fit`}
                >
                  {meta.action}
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <div className={`px-5 py-3.5 sm:px-6 ${priorities.length > 0 ? 'border-t border-slate-100 bg-slate-50/40 dark:border-zinc-800 dark:bg-zinc-900/60' : ''}`}>
        {priorities.length > 0 && (
          <p className="text-xs text-slate-500 dark:text-zinc-400">Keep only wording that reflects your actual experience. No changes are applied automatically.</p>
        )}
        <button type="button" onClick={onExplore} className={priorities.length > 0 ? 'mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 dark:text-sky-300 dark:hover:text-sky-200' : REPORT_PRIMARY_BTN}>
          {exploreLabel}
        </button>
      </div>
    </section>
  )
}

function SuggestionQualityPanel({
  report,
}: {
  report: AnalysisResponse
}) {
  const suggestions = report.result.evaluated_suggestions ?? []
  const quality = report.result.suggestion_quality
  const visible = suggestions.filter((item) => item.verification_status !== 'rejected' && !isBogusEvaluatedSuggestion(item))

  const isLlmVerified = quality?.status === 'verified' && quality?.evaluator === 'azure_openai'
  const isUnverified = !quality || quality.status === 'unverified' || quality.evaluator === 'unavailable'
  const summaryTone: 'emerald' | 'amber' | 'slate' = isUnverified
    ? 'slate'
    : isLlmVerified
      ? 'emerald'
      : 'amber'
  const summaryLabel = isUnverified
    ? 'Unverified'
    : isLlmVerified
      ? 'Evidence checked'
      : 'Partially verified'
  const statusCopy = isUnverified
    ? 'The second AI evaluation could not finish. Treat these as ideas to verify yourself.'
    : isLlmVerified
      ? 'Each recommendation below has source evidence and passed AI verification.'
      : 'Some recommendations were only checked locally or need your judgment before you use them.'

  return (
    <Section title="Recommendation quality" subtitle={statusCopy}>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Pill tone={summaryTone}>
          {summaryLabel}
        </Pill>
        {quality && (
          <span className="text-slate-600 dark:text-slate-300">
            {quality.evaluator === 'azure_openai'
              ? `${quality.verified_count} AI-checked · ${quality.needs_review_count} need review`
              : `${quality.evaluated_count} evaluated locally · review before using`}
          </span>
        )}
        {(quality?.rejected_count ?? 0) > 0 && <span className="text-slate-600 dark:text-slate-300">{quality?.rejected_count} unsafe or duplicate item{quality?.rejected_count === 1 ? '' : 's'} removed</span>}
      </div>
      {visible.length === 0 ? (
        <p className="journey-copy">No candidate-facing recommendations passed the quality gate for this report.</p>
      ) : (
        <div className="grid gap-4">
          {visible.map((item) => {
            const displayStatus = effectiveVerificationStatus(item.verification_status, quality?.evaluator)
            return (
              <article
                key={item.suggestion.id}
                id={suggestionDetailId(item.suggestion.id)}
                aria-labelledby={`${suggestionDetailId(item.suggestion.id)}-heading`}
                tabIndex={-1}
                className="journey-focus-target min-w-0 scroll-mt-40 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 id={`${suggestionDetailId(item.suggestion.id)}-heading`} className="journey-subheading">{cleanSuggestionText(item.suggestion.text)}</h3>
                    <p className="journey-copy mt-1">{item.suggestion.reason}</p>
                  </div>
                  <Pill tone={QUALITY_TONE[displayStatus]}>{QUALITY_LABEL[displayStatus]}</Pill>
                </div>
                <RecommendationEvidence suggestion={item.suggestion} mapping={report.result.requirement_evidence} />
                {displayStatus === 'needs_review' && (
                  <p className="mt-3 text-xs leading-5 text-amber-800 dark:text-amber-300">{item.evaluation.explanation}</p>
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
  const [applyingVaultKey, setApplyingVaultKey] = useState<string | null>(null)
  const [dismissedFixKeys, setDismissedFixKeys] = useState<Set<string>>(new Set())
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
        schema_version: '2' as const,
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
        custom_sections: [],
        section_layout: [
          { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
          { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
          { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
          { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
          { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
          { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
        ],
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

  async function handleApplyVaultRemediation(remediation: VaultRemediation, index: number) {
    const key = `vault-rem-${index}`
    if (appliedKeys.has(key) || applyingVaultKey !== null) return

    let currentDraft = activeDraft
    if (!currentDraft && report.id && status?.resume_editor_available !== false && (!report.id || report.is_owner)) {
      setApplyingVaultKey(key)
      try {
        const loaded = await getResumeDocument(report.id)
        if (loaded.document) {
          currentDraft = loaded.document
          setActiveDraft(loaded.document)
        }
      } catch {
        // Fallback to base draft if extraction fails
      } finally {
        setApplyingVaultKey(null)
      }
    }

    const baseDraft = currentDraft ?? getBaseDraft()
    let updatedDraft = applyVaultAdditionToResume(baseDraft, {
      section: remediation.section === 'projects' ? 'projects' : 'experience',
      entry_title: remediation.entry_title,
      bullet: remediation.bullet,
      reason: remediation.reason,
      matched_jd_requirement: remediation.missing_skill,
    })
    const skillAdd = applyAdditionToResume(updatedDraft, {
      section: 'skills',
      add: remediation.missing_skill,
      reason: remediation.reason,
    })
    if (skillAdd.applied) {
      updatedDraft = skillAdd.updated
    }

    setActiveDraft(updatedDraft)
    setAppliedKeys((prev) => new Set(prev).add(key))

    const targetSection = remediation.section === 'projects' ? 'projects' : 'experience'
    try {
      sessionStorage.setItem(
        'resumeEditor_appliedDraft',
        JSON.stringify({
          reportId: report.id ?? null,
          document: updatedDraft,
          updatedAt: Date.now(),
        }),
      )
      sessionStorage.setItem(
        'resumeEditor_highlightTarget',
        JSON.stringify({
          section: targetSection,
          snippet: remediation.bullet,
        }),
      )
    } catch {}

    showApplyToast({
      message: `Added ${remediation.missing_skill} win from Career Vault to ${remediation.entry_title}`,
      snippet: remediation.bullet,
      section: targetSection,
    })
  }

  async function handleApplyAdditionFix(addition: ResumeAddition, index: number) {
    const key = `addition-${index}`
    if (appliedKeys.has(key) || applyingVaultKey !== null) return

    let currentDraft = activeDraft
    if (!currentDraft && report.id && status?.resume_editor_available !== false && (!report.id || report.is_owner)) {
      setApplyingVaultKey(key)
      try {
        const loaded = await getResumeDocument(report.id)
        if (loaded.document) {
          currentDraft = loaded.document
          setActiveDraft(loaded.document)
        }
      } catch {
        // Fallback to base draft if extraction fails
      } finally {
        setApplyingVaultKey(null)
      }
    }

    const baseDraft = currentDraft ?? getBaseDraft()
    const appliedResult = applyAdditionToResume(baseDraft, addition)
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
          snippet: appliedResult.snippet,
        }),
      )
    } catch {}

    showApplyToast({
      message: appliedResult.message,
      snippet: appliedResult.snippet,
      section: appliedResult.section,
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

  const vaultRemediations = !isSharedView ? (result.vault_remediations ?? []) : []
  const vaultCoveredSkillKeys = new Set(vaultRemediations.map((r) => r.missing_skill.trim().toLowerCase()))
  const atsMatchScore = result.ats_score ?? result.overall_match

  interface HighImpactFixCard {
    key: string
    kind: 'vault' | 'bullet' | 'addition'
    title: string
    sourceLabel: string
    jdQuote: string
    before: string
    after: string
    fromVault: boolean
    onAccept: () => void
    isApplying: boolean
  }

  const findJdQuote = (needle: string): string | null => {
    const reqs = result.requirement_evidence?.requirements ?? []
    const lowerNeedle = needle.trim().toLowerCase()
    if (!lowerNeedle) return null
    const match = reqs.find(
      (req) =>
        req.topic.toLowerCase().includes(lowerNeedle) ||
        req.requirement.text.toLowerCase().includes(lowerNeedle),
    )
    return match?.requirement.text ?? null
  }

  const topHighImpactFixes: HighImpactFixCard[] = []
  if (!isSharedView) {
    vaultRemediations.forEach((item, idx) => {
      if (topHighImpactFixes.length >= 3) return
      const key = `vault-rem-${idx}`
      topHighImpactFixes.push({
        key,
        kind: 'vault',
        title: `Surface verified ${item.missing_skill} proof from Career Vault`,
        sourceLabel: `Career Vault · ${item.entry_title}`,
        jdQuote: findJdQuote(item.missing_skill) || item.reason || `Job description requests ${item.missing_skill}.`,
        before: '(Missing from current resume)',
        after: item.bullet,
        fromVault: true,
        onAccept: () => void handleApplyVaultRemediation(item, idx),
        isApplying: applyingVaultKey === key,
      })
    })
    result.bullet_improvements.forEach((bullet, idx) => {
      if (topHighImpactFixes.length >= 3) return
      const key = `bullet-${idx}`
      topHighImpactFixes.push({
        key,
        kind: 'bullet',
        title: 'Upgrade bullet with stronger role alignment and measurable scope',
        sourceLabel: 'Resume Bullet Rewrite',
        jdQuote: bullet.reason || 'Strengthens alignment with target job requirements and ATS phrasing.',
        before: bullet.original,
        after: bullet.improved,
        fromVault: false,
        onAccept: () => void handleApplyBullet(bullet, idx),
        isApplying: applyingIndex === idx,
      })
    })
    ;(result.resume_additions ?? []).forEach((addition, idx) => {
      if (topHighImpactFixes.length >= 3) return
      const key = `addition-${idx}`
      topHighImpactFixes.push({
        key,
        kind: 'addition',
        title: `Add missing requirement to ${addition.section}`,
        sourceLabel: `Resume Addition · ${addition.section}`,
        jdQuote: addition.reason || 'Requested in the target job description.',
        before: '(Missing from current resume)',
        after: addition.add,
        fromVault: false,
        onAccept: () => void handleApplyAdditionFix(addition, idx),
        isApplying: applyingVaultKey === key,
      })
    })
  }
  const acceptedTopFixCount = topHighImpactFixes.filter((fix) => appliedKeys.has(fix.key)).length
  const hasResumeImprovements =
    !isSharedView &&
    ((result.resume_additions?.length ?? 0) > 0 ||
      result.bullet_improvements.length > 0)
  const hasImprovementPlan = !isSharedView && hasResumeImprovements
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

  const editorPath = report.id ? `/report/${report.id}/resume` : '/resume-editor/new'

  function prepareEditorHandoff(target?: { section: string; snippet?: string; bulletId?: string }) {
    const guidanceData = {
      ats_score: result.ats_score,
      vault_remediations: result.vault_remediations ?? [],
      resume_additions: result.resume_additions || [],
      bullet_improvements: result.bullet_improvements || [],
      missing_skills: result.missing_skills || [],
      missing_projects: result.missing_projects || [],
      strengths: result.strengths || [],
      target_role: result.target_role,
      target_company: result.target_company,
      suggestion_quality: result.suggestion_quality,
      evaluated_suggestions: result.evaluated_suggestions ?? [],
      requirement_evidence: result.requirement_evidence ?? null,
      application_readiness: result.application_readiness ?? null,
    }
    sessionStorage.setItem('resumeEditor_preloadedGuidance', JSON.stringify(guidanceData))
    if (target) {
      sessionStorage.setItem(
        'resumeEditor_highlightTarget',
        JSON.stringify({
          section: target.section,
          bulletId: target.bulletId,
          snippet: target.snippet,
          tone: 'edit',
          nonce: Date.now(),
        }),
      )
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[92rem] min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div className={`${REPORT_CARD_CLASS} flex flex-col gap-4 p-5 sm:p-6 xl:flex-row xl:items-center xl:justify-between`}>
        <div className="min-w-0">
          {isSharedView && (
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 px-2.5 py-0.5 text-xs font-semibold text-teal-700 dark:text-teal-300">
                <Sparkles className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                Candidate Fit Showcase
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Shared Fit Summary
              </span>
            </div>
          )}
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {result.candidate_name ? `${result.candidate_name}'s ` : ''}{isSharedView ? 'Candidate Fit Profile' : 'Readiness Report'}
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">
            {result.target_role || 'Target role'}
            {result.target_company ? ` · ${result.target_company}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSharedView ? (
            <Link
              to="/"
              className={REPORT_SECONDARY_BTN}
            >
              Explore TryResumeIQ
            </Link>
          ) : (
            <>
          {user && canEditResume ? (
            <Link
              to={report.id ? `/report/${report.id}/resume` : '/resume-editor/new'}
              className={`${REPORT_PRIMARY_BTN} ${activeAction === 'edit' ? 'bg-brand-700 ring-2 ring-brand-400/50' : ''}`}
              onClick={() => {
                setActiveAction('edit')
                // Keep the one-time handoff in this browser tab only.
                const guidanceData = {
                  ats_score: result.ats_score,
                  vault_remediations: result.vault_remediations ?? [],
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
              {activeAction === 'edit' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Edit and improve resume
            </Link>
          ) : !user && !readOnly && isEditorAvailable ? (
            <button
              type="button"
              onClick={() => {
                setActiveAction('edit-signin')
                const guidanceData = {
                  ats_score: result.ats_score,
                  vault_remediations: result.vault_remediations ?? [],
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
              className={`${REPORT_PRIMARY_BTN} ${activeAction === 'edit-signin' ? 'bg-brand-700 ring-2 ring-brand-400/50' : ''}`}
              title="Sign in to edit and improve your resume"
            >
              {activeAction === 'edit-signin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
              )}
              Edit and improve resume
            </button>
          ) : null}

          {canWriteCoverLetter && user ? (
            <Link
              to={coverLetterUrl}
              state={coverLetterState}
              onClick={() => setActiveAction('cover-letter')}
              className={`${REPORT_SECONDARY_BTN} ${
                activeAction === 'cover-letter'
                  ? 'border-rose-300 bg-rose-50/80 text-rose-800 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200'
                  : ''
              }`}
            >
              {activeAction === 'cover-letter' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" aria-hidden="true" />
              ) : (
                <Mail className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" aria-hidden="true" />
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
              className={REPORT_SECONDARY_BTN}
              title="Sign in to generate a tailored cover letter"
            >
              {activeAction === 'cover-signin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              Write tailored cover letter
            </button>
          ) : null}

          {user ? (
            <Link
              to={outreachUrl}
              state={coverLetterState}
              onClick={() => setActiveAction('outreach')}
              className={`${REPORT_SECONDARY_BTN} ${
                activeAction === 'outreach'
                  ? 'border-emerald-300 bg-emerald-50/80 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : ''
              }`}
            >
              {activeAction === 'outreach' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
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
              className={REPORT_SECONDARY_BTN}
              title="Sign in to create a recruiter outreach kit"
            >
              {activeAction === 'outreach-signin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              Recruiter outreach kit
            </button>
          ) : null}

          {canManageSharing ? (
            <button
              type="button"
              onClick={() => void createShareLink()}
              disabled={shareLoading}
              className={`${REPORT_SECONDARY_BTN} ${
                shareLoading
                  ? 'border-brand-500 bg-brand-50/70 text-brand-900'
                  : copied
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : ''
              }`}
              title="Create a separate, expiring link that you can revoke"
            >
              {shareLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" aria-hidden="true" />}
              {shareLoading ? 'Preparing link…' : copied ? '✓ Link copied' : 'Create share link'}
            </button>
          ) : !user && !readOnly && status?.enforcement_mode !== 'disabled' ? (
            <button
              type="button"
              onClick={() => {
                setActiveAction('share-signin')
                signIn(location.pathname + location.search)
              }}
              className={REPORT_SECONDARY_BTN}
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
            <button type="button" onClick={() => void copyText(window.location.href)} className={REPORT_SECONDARY_BTN} title="Legacy shareable link works for 24 hours after the analysis">
              {copied ? '✓ Copied — expires in 24h' : 'Copy share link'}
            </button>
          )}

          <Link
            to="/#analyze"
            onClick={() => setActiveAction('new-analysis')}
            className={REPORT_SECONDARY_BTN}
          >
            {activeAction === 'new-analysis' && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-600" aria-hidden="true" />}
            New analysis
          </Link>
            </>
          )}
        </div>
      </div>

      {report.provider === 'mock' && (
        <div
          role="alert"
          data-testid="mock-provider-warning"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/90 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <p className="leading-snug">
              <strong className="font-semibold">Offline demo report:</strong>{' '}
              Generated in offline demo mode without AI. Re-run with AI for accurate results.
            </p>
          </div>
          {!isSharedView && !readOnly && (
            <Link
              to="/#analyze"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/80 bg-white/90 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-zinc-900 dark:text-amber-200 dark:hover:bg-amber-950/70 transition-colors"
            >
              <span>Re-run with AI</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {canManageSharing && (
        <details
          open={shareLinks.length > 0 || Boolean(latestShareUrl) || Boolean(shareError)}
          className="group rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-sm transition-colors dark:border-slate-800/80 dark:bg-slate-900/60"
        >
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 font-medium text-slate-700 dark:text-slate-300 [&::-webkit-details-marker]:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Private sharing</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {shareLinks.length > 0
                  ? `${shareLinks.length} link${shareLinks.length === 1 ? '' : 's'} created`
                  : 'Create an expiring showcase link without exposing private coaching'}
              </span>
            </div>
            <span className="text-xs font-semibold text-brand-600 group-open:hidden dark:text-brand-400">Details</span>
          </summary>
          <div className="mt-3 border-t border-slate-200/70 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="journey-copy">Share links are separate from this report ID and can be revoked at any time.</p>
                <p className="journey-copy mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Shared links display an executive candidate showcase of your match score and strengths. Private rewrites and missing skills are excluded.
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
        </details>
      )}

      <ReportNavigator items={navigationItems} activeId={activeSection} onSelect={selectSection} />

      <div className="grid min-w-0 gap-6">
        {activeSection === 'overview' && (
        <div
          id="report-panel-overview"
          role="tabpanel"
          aria-labelledby="report-tab-overview"
          className="grid gap-6 animate-in fade-in duration-150"
        >
          {!isSharedView && result.application_readiness?.status === 'blocked' && result.application_readiness.blockers.length > 0 && (() => {
            const readiness = result.application_readiness
            const meta = READINESS_META[readiness.status]
            return (
              <section
                aria-labelledby="application-readiness-heading"
                data-readiness-status={readiness.status}
                className={`rounded-2xl border p-4 sm:p-5 shadow-xs ${meta.wrap}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="mt-0.5 shrink-0">{meta.icon}</span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          Should I apply?
                        </span>
                        <Pill tone={meta.tone}>{meta.label}</Pill>
                      </div>
                      <h2 id="application-readiness-heading" className="text-base font-bold text-slate-900 dark:text-white">
                        {meta.title}
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                        {readiness.guidance}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-semibold">
                    {readiness.must_haves_total > 0 && (
                      <span className="rounded-lg border border-slate-200/90 dark:border-zinc-700 bg-white/90 dark:bg-zinc-900/90 px-2.5 py-1 text-slate-800 dark:text-zinc-200 tabular-nums">
                        Must-haves: {readiness.must_haves_matched}/{readiness.must_haves_total}
                      </span>
                    )}
                    {readiness.preferred_total > 0 && (
                      <span className="rounded-lg border border-slate-200/90 dark:border-zinc-700 bg-white/90 dark:bg-zinc-900/90 px-2.5 py-1 text-slate-700 dark:text-zinc-300 tabular-nums">
                        Preferred: {readiness.preferred_matched}/{readiness.preferred_total}
                      </span>
                    )}
                  </div>
                </div>

                {readiness.blockers.length > 0 && (
                  <ul className="mt-3 grid gap-1.5 border-t border-rose-200/80 dark:border-rose-800/60 pt-3 text-xs sm:text-sm text-rose-900 dark:text-rose-200" aria-label="Detected blockers">
                    {readiness.blockers.map((blocker, idx) => {
                      const isSkillBlocker = blocker.toLowerCase().startsWith('missing required skill:')
                      const isTimelineBlocker = blocker.toLowerCase().includes('years of experience')
                      const targetSection = isTimelineBlocker ? 'experience' : 'skills'
                      return (
                        <li key={idx} className="flex flex-wrap items-start justify-between gap-2">
                          <span className="flex items-start gap-2 min-w-0 flex-1">
                            <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600 dark:bg-rose-400" />
                            <span>{blocker}</span>
                          </span>
                          {!readOnly && user && canEditResume && (isSkillBlocker || isTimelineBlocker) && (
                            <Link
                              to={editorPath}
                              onClick={() => prepareEditorHandoff({ section: targetSection })}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-300/90 dark:border-rose-700/80 bg-white/85 dark:bg-zinc-900/80 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-100/70 dark:hover:bg-rose-950/60 transition-colors"
                            >
                              <span>Fix in Editor</span>
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}

                {readiness.status === 'strategic_apply' && (readiness.preferred_gaps?.length ?? 0) > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-amber-200/80 dark:border-amber-800/60 pt-3 text-xs">
                    <span className="font-semibold text-amber-900 dark:text-amber-200">Optional bonus gaps:</span>
                    {readiness.preferred_gaps!.map((gap) => (
                      <Pill key={gap} tone="amber">{gap}</Pill>
                    ))}
                  </div>
                )}
              </section>
            )
          })()}

          {!isSharedView && topHighImpactFixes.length > 0 && (
            <section aria-labelledby="top-high-impact-fixes-heading" className="space-y-4">
              <div className={`${REPORT_CARD_CLASS} flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5`}>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Top {topHighImpactFixes.length} High-Impact {topHighImpactFixes.length === 1 ? 'Fix' : 'Fixes'}
                  </div>
                  <h2 id="top-high-impact-fixes-heading" className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">
                    Evidence-backed upgrades from your Career Vault &amp; resume
                  </h2>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  {acceptedTopFixCount > 0 && (
                    <span className="rounded-full border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      {acceptedTopFixCount} accepted
                    </span>
                  )}
                  <div className="text-right">
                    <div className="text-xs text-slate-500 dark:text-zinc-400">ATS Fit Score</div>
                    <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {atsMatchScore}
                      <span className="text-sm font-normal text-slate-500 dark:text-zinc-400">/100</span>
                    </div>
                  </div>
                </div>
              </div>

              {topHighImpactFixes.map((fix) => {
                const isAccepted = appliedKeys.has(fix.key)
                const isDismissed = dismissedFixKeys.has(fix.key)
                return (
                  <article key={fix.key} className={`${REPORT_CARD_CLASS} p-5 space-y-4`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{fix.title}</h3>
                      <span
                        className={`self-start rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          fix.fromVault
                            ? 'border border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-800/70 dark:bg-brand-950/40 dark:text-brand-200'
                            : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {fix.sourceLabel}
                      </span>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 p-3 text-xs text-slate-700 dark:text-zinc-300">
                      <span className="font-semibold text-slate-900 dark:text-white">JD requirement:</span>{' '}
                      "{fix.jdQuote}"
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 p-3.5">
                        <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                          Current resume line
                        </div>
                        <p className="text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">{fix.before}</p>
                      </div>
                      <div className="rounded-lg border border-brand-200 dark:border-brand-800/60 bg-brand-50/50 dark:bg-brand-950/25 p-3.5">
                        <div className="text-xs font-semibold text-brand-900 dark:text-brand-200 mb-1">
                          {fix.fromVault ? 'Suggested rewrite (from Career Vault)' : 'Suggested rewrite'}
                        </div>
                        <p className="text-sm font-medium text-slate-900 dark:text-zinc-100 leading-relaxed">
                          {fix.after}
                        </p>
                      </div>
                    </div>

                    {!readOnly && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isAccepted ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Accepted into Resume Builder
                            </span>
                            {canEditResume && (
                              <Link
                                to={editorPath}
                                onClick={() => prepareEditorHandoff({ section: 'experience', snippet: fix.after })}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-400 hover:underline"
                              >
                                <span>Open in Editor</span>
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </Link>
                            )}
                          </div>
                        ) : isDismissed ? (
                          <div className="flex items-center gap-3">
                            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Dismissed</span>
                            <button
                              type="button"
                              onClick={() =>
                                setDismissedFixKeys((prev) => {
                                  const next = new Set(prev)
                                  next.delete(fix.key)
                                  return next
                                })
                              }
                              className="text-xs font-semibold text-brand-700 dark:text-brand-400 hover:underline"
                            >
                              Undo
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setDismissedFixKeys((prev) => new Set(prev).add(fix.key))}
                              className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
                            >
                              Dismiss
                            </button>
                            {user ? (
                              <button
                                type="button"
                                disabled={fix.isApplying}
                                onClick={fix.onAccept}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
                              >
                                {fix.isApplying ? (
                                  <>
                                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    <span>Applying...</span>
                                  </>
                                ) : (
                                  <span>Accept into Resume</span>
                                )}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => signIn(location.pathname + location.search)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors"
                              >
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sign in to accept</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </section>
          )}

          <div
            className={`grid gap-6 ${
              !isSharedView ? 'xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] xl:items-start' : ''
            }`}
          >
          {!isSharedView && (
            <div className="grid min-w-0 gap-6">
              <NextImprovements
                suggestions={result.evaluated_suggestions ?? []}
                evaluator={result.suggestion_quality?.evaluator}
                onReview={(suggestion) => {
                  const target = resolveImprovementTarget(suggestion, result, availableSectionIds)
                  selectSection(target.section, { id: target.targetId ?? `report-tab-${target.section}`, scroll: true })
                }}
                onReviewEvidence={(id) => selectSection('quality', { id: suggestionDetailId(id), scroll: true })}
                onExplore={() => selectSection(improvementDetails.section, { id: `report-tab-${improvementDetails.section}`, scroll: false })}
                exploreLabel={improvementDetails.label}
              />
            </div>
          )}

          <div className="grid min-w-0 gap-6">
            {result.level_fit && LEVEL_FIT_META[result.level_fit.toLowerCase()] && (
              <div className={`flex items-start gap-3 rounded-2xl border p-4 sm:p-5 shadow-xs ${LEVEL_FIT_META[result.level_fit.toLowerCase()].wrap}`}>
                <span className="mt-0.5 shrink-0">{LEVEL_FIT_META[result.level_fit.toLowerCase()].icon}</span>
                <div>
                  <div className={`text-sm font-semibold ${LEVEL_FIT_META[result.level_fit.toLowerCase()].label}`}>
                    {LEVEL_FIT_META[result.level_fit.toLowerCase()].title} · {result.level_fit}
                  </div>
                  {result.level_fit_note && <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{result.level_fit_note}</p>}
                </div>
              </div>
            )}

            <div className={`${REPORT_CARD_CLASS} grid items-start gap-6 p-5 sm:p-6 md:grid-cols-[auto_1fr]`}>
              <div className="flex flex-col items-center">
                <ScoreRing value={result.overall_match} size={140} label="Overall match" />
                <div className="mt-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Overall match</div>
                <div className="mt-2">
                  <Pill tone={scoreTone(result.overall_match)}>Match: {result.overall_match}%</Pill>
                </div>
              </div>
              <div className="grid gap-4">
                <AtsScoreGuide
                  score={atsMatchScore}
                  embedded
                />
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{result.summary}</p>
              </div>
            </div>

            {vaultRemediations.length > 0 && (
              <section
                aria-labelledby="vault-remediations-heading"
                className={`${REPORT_CARD_CLASS} overflow-hidden border-emerald-200/90 dark:border-emerald-900/60`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                      <Archive className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 id="vault-remediations-heading" className="text-base font-bold text-slate-900 dark:text-white">
                        Found in Your Career Vault ({vaultRemediations.length})
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Missing job requirements already substantiated in your Vault notes. Add them in 1 click.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {vaultRemediations.map((item, idx) => {
                    const key = `vault-rem-${idx}`
                    const isApplied = appliedKeys.has(key)
                    const isApplying = applyingVaultKey === key
                    return (
                      <div key={`${item.missing_skill}-${idx}`} className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Pill tone="emerald">Closes gap: {item.missing_skill}</Pill>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              From {item.entry_title}
                            </span>
                          </div>
                          {!readOnly && user && (
                            isApplied ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Applied to Resume
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={applyingVaultKey !== null}
                                onClick={() => void handleApplyVaultRemediation(item, idx)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
                              >
                                {isApplying ? (
                                  <>
                                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    Applying...
                                  </>
                                ) : (
                                  <>
                                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                    Apply to Resume
                                  </>
                                )}
                              </button>
                            )
                          )}
                        </div>
                        <p className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.bullet}
                        </p>
                        {item.reason && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">{item.reason}</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            <div className="grid gap-6">
              {isSharedView ? (
                <Section title="Demonstrated skills" subtitle="Skills matched from the submitted resume">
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
          </div>
        </div>
        )}

        {activeSection === 'fit-and-gaps' && (
        <div id="report-panel-fit-and-gaps" role="tabpanel" aria-labelledby="report-tab-fit-and-gaps" className="grid gap-6 animate-in fade-in duration-150">
          {result.requirement_evidence && result.requirement_evidence.requirements.some(isMeaningfulRequirement) && (
            <RequirementEvidenceView mapping={result.requirement_evidence} onlySupported={isSharedView} />
          )}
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
                      result.missing_skills.map((skill, index) => {
                        const inVault = vaultCoveredSkillKeys.has(skill.trim().toLowerCase())
                        return (
                          <span key={skill} id={`report-missing-skill-${index}`} tabIndex={-1} className="journey-focus-target inline-flex items-center gap-1 rounded-full">
                            <Pill tone={inVault ? 'emerald' : 'rose'}>
                              {inVault ? `✓ ${skill} (In Vault)` : `✕ ${skill}`}
                            </Pill>
                          </span>
                        )
                      })
                    ) : (
                      <p className="text-sm text-slate-500">No critical gaps — nice work.</p>
                    )}
                  </div>
                  {!readOnly && user && canEditResume && result.missing_skills.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex justify-end">
                      <Link
                        to={editorPath}
                        onClick={() => prepareEditorHandoff({ section: 'skills' })}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-sky-400 hover:underline"
                      >
                        <span>Fix skills in Editor</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </Section>
              </div>
            )}
          </div>
        </div>
        )}

        {activeSection === 'quality' && hasQualitySuggestions && (
          <div id="report-panel-quality" role="tabpanel" aria-labelledby="report-tab-quality" className="grid gap-6 animate-in fade-in duration-150">
            <SuggestionQualityPanel report={report} />
          </div>
        )}

        {activeSection === 'improve-resume' && hasImprovementPlan && (
          <div id="report-panel-improve-resume" role="tabpanel" aria-labelledby="report-tab-improve-resume" className="grid gap-6 animate-in fade-in duration-150">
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
                  {!readOnly && !user && status?.sign_in_available !== false && (
                    <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-brand-200/80 bg-brand-50/60 p-3.5 text-xs text-brand-950 dark:border-brand-900/60 dark:bg-brand-950/40 dark:text-brand-200">
                      <div className="flex items-center gap-2">
                        <Lock className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                        <span>Sign in to edit your resume and apply suggestions with one click.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const guidanceData = {
                            ats_score: result.ats_score,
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
                        className="inline-flex shrink-0 items-center font-semibold text-brand-700 hover:text-brand-800 underline underline-offset-2 dark:text-brand-300 dark:hover:text-brand-200"
                      >
                        Sign in →
                      </button>
                    </div>
                  )}
                  <div className="grid gap-4">
                    {result.bullet_improvements.map((bullet, index) => {
                      const isApplied = appliedKeys.has(`bullet-${index}`)
                      return (
                        <div
                          key={index}
                          id={`report-bullet-${index}`}
                          tabIndex={-1}
                          className="journey-focus-target scroll-mt-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4"
                        >
                          <div className="grid gap-2.5">
                            <div className="rounded-lg border border-slate-200 border-l-4 border-l-rose-400 bg-white px-3 py-2 dark:border-slate-700/80 dark:border-l-rose-400 dark:bg-slate-800/70">
                              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-300">
                                Original
                              </span>
                              <div className="text-sm text-slate-600 line-through decoration-rose-400/80 dark:text-slate-300">{bullet.original}</div>
                            </div>
                            <div className="rounded-lg border border-slate-200 border-l-4 border-l-emerald-500 bg-white px-3 py-2.5 dark:border-slate-700/80 dark:border-l-emerald-400 dark:bg-slate-800/90">
                              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                Suggested rewrite
                              </span>
                              <div className="text-sm font-medium text-slate-900 dark:text-slate-100"><span className="mr-1 text-emerald-600 dark:text-emerald-300">→</span>{bullet.improved}</div>
                            </div>
                          </div>
                          {(bullet.reason || (!readOnly && user)) && (
                            <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/60">
                              {bullet.reason ? <div className="text-xs text-slate-600 dark:text-slate-300">{bullet.reason}</div> : <div />}
                              {!readOnly && user && (
                                <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-auto">
                                  {canEditResume && (
                                    <Link
                                      to={editorPath}
                                      onClick={() =>
                                        prepareEditorHandoff({
                                          section: 'experience',
                                          snippet: bullet.original,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors"
                                    >
                                      <span>Edit in Editor</span>
                                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                                    </Link>
                                  )}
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
                          )}
                        </div>
                      )
                    })}
                  </div>
                </Section>
              </div>
            )}
          </div>
        )}
      </div>

      {isSharedView ? (
        <section aria-labelledby="showcase-footer-heading" className={`${REPORT_CARD_CLASS} mt-2 overflow-hidden p-6 sm:p-8`}>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400 mb-2">
                <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" /> Candidate Qualification Showcase
              </div>
              <h2 id="showcase-footer-heading" className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100 sm:text-2xl">
                Evaluating {result.candidate_name || 'this candidate'} for {result.target_role ? `${result.target_role}${result.target_company ? ` at ${result.target_company}` : ''}` : 'this role'}?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
                This shared profile highlights matched qualifications, demonstrated strengths, and overall role alignment from the submitted resume. Resume editing coaching and bullet rewrites remain private to the candidate.
              </p>
            </div>
            <Link
              to="/"
              className={`${REPORT_PRIMARY_BTN} min-h-11 px-5 py-2.5 text-sm shrink-0`}
            >
              Explore TryResumeIQ
            </Link>
          </div>
        </section>
      ) : (
        !readOnly && status?.cover_letter_available !== false && (
          <section aria-labelledby="report-cover-letter-callout-heading" className={`${REPORT_CARD_CLASS} mt-2 overflow-hidden p-6 sm:p-8`}>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 mb-2">
                  <Mail className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" /> Next step
                </div>
                <h2 id="report-cover-letter-callout-heading" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                  {result.application_readiness?.status === 'blocked' && result.application_readiness.blockers.length > 0
                    ? 'Draft a cover letter once gaps are addressed'
                    : `Draft a cover letter for ${result.target_role ? `${result.target_role}${result.target_company ? ` at ${result.target_company}` : ''}` : 'this role'}`}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Draft a tailored cover letter using your matched strengths and this job description.
                </p>
              </div>
              {user ? (
                <Link
                  to={coverLetterUrl}
                  state={coverLetterState}
                  onClick={() => setActiveAction('callout-cover')}
                  className={`${REPORT_PRIMARY_BTN} min-h-11 px-5 py-2.5 text-sm ${
                    activeAction === 'callout-cover' ? 'bg-brand-700' : ''
                  }`}
                >
                  {activeAction === 'callout-cover' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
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
                  className={`${REPORT_PRIMARY_BTN} min-h-11 px-5 py-2.5 text-sm ${
                    activeAction === 'callout-signin' ? 'bg-brand-700' : ''
                  }`}
                >
                  {activeAction === 'callout-signin' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4 opacity-80" aria-hidden="true" />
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
          className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-6 z-50 max-w-md animate-in fade-in slide-in-from-bottom-5 duration-300 rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 p-4 shadow-xl shadow-emerald-950/10 dark:shadow-black/60"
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
                “{toast.snippet}”
              </p>
              <div className="mt-2.5 flex items-center gap-3">
                <Link
                  to={report.id ? `/report/${report.id}/resume` : '/resume-editor/new'}
                  onClick={() => {
                    const guidanceData = {
                      ats_score: result.ats_score,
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline active:scale-[0.97] transition-transform duration-150 ease-out"
                >
                  Open in Editor <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.93]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
