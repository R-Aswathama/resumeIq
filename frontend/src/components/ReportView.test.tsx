import { editorHandoffStorage } from '../analysisJdStorage'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResponse, EvaluatedSuggestion, RequirementEvidenceReport, SourcePassage } from '../types'
import ReportView from './ReportView'
import CandidateShowcase from './CandidateShowcase'

const mocks = vi.hoisted(() => ({
  recordReportReviewEvent: vi.fn(),
  signedIn: false,
  editorAvailable: true,
  coverLetterAvailable: true,
  getReportShareLinks: vi.fn(),
  createReportShareLink: vi.fn(),
  revokeReportShareLink: vi.fn(),
  claimTransientReport: vi.fn(),
  submitSuggestionFeedback: vi.fn(),
  getResumeDocument: vi.fn().mockResolvedValue({ status: 'ready', document: null }),
  scrollIntoView: vi.fn(),
  signIn: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: mocks.signedIn ? { id: 'user-1', email: null, display_name: 'Jane Doe' } : null,
    status: {
      sign_in_available: true,
      enforcement_mode: 'observe',
      resume_editor_available: mocks.editorAvailable,
      cover_letter_available: mocks.coverLetterAvailable,
    },
    signIn: mocks.signIn,
  }),
}))

vi.mock('../api/client', () => ({
  recordReportReviewEvent: mocks.recordReportReviewEvent,
  getReportShareLinks: mocks.getReportShareLinks,
  createReportShareLink: mocks.createReportShareLink,
  revokeReportShareLink: mocks.revokeReportShareLink,
  claimTransientReport: mocks.claimTransientReport,
  submitSuggestionFeedback: mocks.submitSuggestionFeedback,
  getResumeDocument: mocks.getResumeDocument,
}))

const report: AnalysisResponse = {
  created_at: '2026-07-20T00:00:00Z',
  persisted: false,
  is_owner: false,
  result: {
    candidate_name: 'Jane Doe',
    target_company: 'Example Corp',
    target_role: 'Backend Engineer',
    resume_score: 72,
    ats_score: 68,
    experience_match: 70,
    overall_match: 69,
    interview_probability: 64,
    interview_risk: 'Medium',
    referral_ready: false,
    referral_recommendation: 'Not Yet',
    referral_reason: 'Close the remaining role gaps.',
    strengths: ['Python'],
    missing_skills: ['Kubernetes'],
    missing_projects: [],
    bullet_improvements: [],
    resume_additions: [{ section: 'Skills', add: 'Add Kubernetes only if truthful.', reason: 'The role requests it.' }],
    roadmap: [],
    interview_questions: [{ question: 'Describe your API design.', category: 'System Design', based_on: 'Backend work' }],
    company_scoring: null,
    interview_prep: null,
    summary: 'The resume partially matches this role.',
  },
}

const unverifiedReport: AnalysisResponse = {
  ...report,
  result: {
    ...report.result,
    evaluated_suggestions: [],
    suggestion_quality: {
      status: 'unverified',
      evaluator: 'unavailable',
      evaluated_count: 0,
      verified_count: 0,
      needs_review_count: 0,
      rejected_count: 0,
      unverified_count: 0,
    },
  },
}

const rewriteSuggestion: EvaluatedSuggestion = {
  suggestion: {
    id: 'api/rewrite 1',
    category: 'resume_bullet',
    text: 'Clarify your ownership of the Python API.',
    reason: 'The job asks for engineers who own services beyond initial development.',
    evidence: [{ source: 'resume', locator: 'Experience: API project', excerpt: 'Built and maintained a Python API.' }],
    priority: 'high',
    confidence: 0.92,
  },
  evaluation: {
    groundedness: 95, role_relevance: 92, actionability: 94, clarity: 96,
    hallucination_risk: 5, passed: true, flags: [], explanation: 'Supported by the existing API project.',
  },
  verification_status: 'verified',
}

const skillSuggestion: EvaluatedSuggestion = {
  ...rewriteSuggestion,
  suggestion: {
    id: 'kubernetes-gap',
    category: 'missing_skill',
    text: 'Check whether you can demonstrate hands-on Kubernetes experience.',
    reason: 'Kubernetes is requested in the job description but is not evidenced in the resume.',
    evidence: [{ source: 'job_description', locator: 'Job requirements', excerpt: 'Hands-on Kubernetes experience is required.' }],
    priority: 'medium',
    confidence: 0.7,
  },
  evaluation: {
    ...rewriteSuggestion.evaluation,
    explanation: 'Verify any claimed Kubernetes experience before using this recommendation.',
  },
  verification_status: 'needs_review',
}

const priorityReport: AnalysisResponse = {
  ...report,
  result: {
    ...report.result,
    evaluated_suggestions: [skillSuggestion, rewriteSuggestion],
    suggestion_quality: {
      status: 'partially_verified', evaluator: 'azure_openai', evaluated_count: 2,
      verified_count: 1, needs_review_count: 1, rejected_count: 0, unverified_count: 0,
    },
  },
}

const jobPassage: SourcePassage = {
  source: 'job_description', document_version: 'b'.repeat(64), passage_id: 'job-1',
  start: 0, end: 20, line_start: 1, line_end: 1, locator: 'Requirements', text: 'Kubernetes required.',
}
const jobMapping: RequirementEvidenceReport = {
  method: 'lexical_alias_v1', resume_version: 'a'.repeat(64), job_description_version: jobPassage.document_version,
  resume_truncated: false, job_description_truncated: false, requirements_truncated: false,
  requirements: [{
    id: 'required-k8s', topic: 'Kubernetes', importance: 'required', match_status: 'not_found', resume_evidence: [],
    requirement: jobPassage,
  }],
}

function openChange(text: string | RegExp) {
  const summary = screen.getByText(text, { selector: 'summary' })
  fireEvent.click(summary)
  return within(summary.closest('li')!)
}

const savedDocument = {
  schema_version: '2', contact: { full_name: 'Example', links: [] }, summary: null,
  education: [], experience: [], projects: [], achievements: [], skills: [], section_order: ['experience', 'skills'],
} as const

const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: mocks.scrollIntoView,
  })
})

afterAll(() => {
  vi.unstubAllGlobals()
  if (originalScrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView)
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

describe('ReportView tabs', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    sessionStorage.clear()
    mocks.signedIn = false
    mocks.editorAvailable = true
    mocks.coverLetterAvailable = true
    mocks.getReportShareLinks.mockReset().mockResolvedValue([])
    mocks.submitSuggestionFeedback.mockReset()
    mocks.recordReportReviewEvent.mockReset()
    mocks.scrollIntoView.mockReset()
    mocks.signIn.mockReset()
  })

  it('renders only the selected report section', () => {
    render(
      <MemoryRouter>
        <ReportView report={report} readOnly />
      </MemoryRouter>,
    )

    expect(screen.getByText('Overall match')).toBeInTheDocument()
    expect(screen.queryByRole('note', { name: 'Recommendation verification status' })).not.toBeInTheDocument()
    expect(screen.queryByText('Interview readiness')).not.toBeInTheDocument()
    expect(screen.getByText('ATS alignment')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'How this score works' }))
    expect(screen.getByRole('dialog', { name: 'How ATS alignment works' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Reduce layout risk with Resume Builder' })).toBeInTheDocument()
    expect(screen.queryByText('Interview probability')).not.toBeInTheDocument()
    expect(screen.queryByText(/interview chance/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Readiness gauge')).not.toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('No ATS number guarantees an interview')
    fireEvent.click(screen.getByRole('button', { name: 'Close ATS score guide' }))
    expect(screen.queryByRole('heading', { name: 'Strengths' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New analysis' })).toHaveAttribute('href', '/analyze')

    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))

    expect(screen.getByRole('heading', { name: 'Strengths' })).toBeInTheDocument()
    expect(screen.queryByText('Overall match')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Fit & gaps' })).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('#fit-and-gaps')

    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))

    expect(screen.getByRole('heading', { name: 'What to add to your resume' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Strengths' })).not.toBeInTheDocument()
  })

  it('supports hash deep links and arrow-key tab navigation', async () => {
    window.history.replaceState(null, '', '/review#fit-and-gaps')
    render(
      <MemoryRouter>
        <ReportView report={report} readOnly />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Strengths' })).toBeInTheDocument()
    const fitTab = screen.getByRole('tab', { name: 'Fit & gaps' })
    fitTab.focus()
    fireEvent.keyDown(fitTab, { key: 'ArrowRight' })

    const improveTab = screen.getByRole('tab', { name: 'Improve resume' })
    await waitFor(() => expect(improveTab).toHaveFocus())
    expect(improveTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: 'What to add to your resume' })).toBeInTheDocument()
  })

  it('focuses on actionable resume changes and omits out-of-scope guidance', () => {
    const completeReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        roadmap: [{
          skill: 'Kubernetes',
          match_gain: 5,
          resource: 'Kubernetes learning resource',
          resource_url: 'https://example.com/kubernetes',
          hours: 6,
        }],
      },
    }
    render(<MemoryRouter><ReportView report={completeReport} readOnly /></MemoryRouter>)

    expect(screen.queryByText('Not referral-ready yet')).not.toBeInTheDocument()
    expect(screen.queryByText(/Close the remaining role gaps/)).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Interview prep/i })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))
    expect(screen.queryByRole('heading', { name: 'Learning roadmap' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Projects that would strengthen your profile' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What to add to your resume' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))
    expect(screen.getByRole('heading', { name: 'Missing skills' })).toBeInTheDocument()
    expect(screen.queryByText('Company radar')).not.toBeInTheDocument()
  })

  it('shows source evidence and an explicit needs-review state for evaluated suggestions', () => {
    const qualityReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        evaluated_suggestions: [{
          suggestion: {
            id: 'missing-skill-1',
            category: 'missing_skill',
            text: 'Kubernetes appears in the job description. If you have hands-on experience with it, add one specific example; do not claim it otherwise.',
            reason: 'Kubernetes is a target-role requirement that is not clearly evidenced in this resume.',
            evidence: [{ source: 'job_description', locator: 'Job description', excerpt: 'Requirements: Python and Kubernetes.' }],
            priority: 'high',
            confidence: 0.55,
          },
          evaluation: {
            groundedness: 92,
            role_relevance: 96,
            actionability: 90,
            clarity: 84,
            hallucination_risk: 48,
            passed: true,
            flags: ['needs_source_review'],
            explanation: 'Check that this skill reflects real hands-on experience before using it.',
          },
          verification_status: 'needs_review',
        }],
        suggestion_quality: {
          status: 'partially_verified',
          evaluator: 'deterministic',
          evaluated_count: 1,
          verified_count: 0,
          needs_review_count: 1,
          rejected_count: 0,
          unverified_count: 0,
        },
      },
    }

    render(
      <MemoryRouter>
        <ReportView report={qualityReport} readOnly />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('note', { name: 'Recommendation verification status' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Quality checks' }))
    expect(screen.getByRole('tab', { name: 'Quality checks' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: 'Recommendation quality' })).toBeInTheDocument()
    expect(screen.getByText('Review before using')).toBeInTheDocument()
    expect(screen.getByText('Requirements: Python and Kubernetes.')).toBeInTheDocument()
    expect(screen.getByText('Check that this skill reflects real hands-on experience before using it.')).toBeInTheDocument()
  })

  it('hides page configuration from job-description evidence', () => {
    const qualityReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        evaluated_suggestions: [{
          suggestion: {
            id: 'missing-skill-1', category: 'missing_skill', text: 'Verify scheduling experience.', reason: 'The role requests it.',
            evidence: [{ source: 'job_description', locator: 'Job description', excerpt: 'Microsoft Careers {"themeOptions":{"customTheme":{"button-secondary-hover-color":"#EBE7F3"}}}' }],
            priority: 'high', confidence: 0.55,
          },
          evaluation: { groundedness: 92, role_relevance: 96, actionability: 90, clarity: 84, hallucination_risk: 48, passed: true, flags: [], explanation: 'Check the job description.' },
          verification_status: 'needs_review',
        }],
        suggestion_quality: { status: 'partially_verified', evaluator: 'deterministic', evaluated_count: 1, verified_count: 0, needs_review_count: 1, rejected_count: 0, unverified_count: 0 },
      },
    }

    render(<MemoryRouter><ReportView report={qualityReport} readOnly /></MemoryRouter>)

    fireEvent.click(screen.getByRole('tab', { name: 'Quality checks' }))
    expect(screen.getByText('Job-description source found. Review the original posting for the exact requirement.')).toBeInTheDocument()
    expect(screen.queryByText(/themeOptions/)).not.toBeInTheDocument()
  })

  it('keeps advice visible even when evaluation fails before creating suggestion records', () => {
    render(<MemoryRouter><ReportView report={unverifiedReport} readOnly /></MemoryRouter>)

    expect(screen.queryByRole('tab', { name: 'Quality checks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('note', { name: 'Recommendation verification status' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()
  })

  it('preserves verification metadata in the resume-editor handoff', async () => {
    mocks.signedIn = true
    const ownedReport = { ...unverifiedReport, id: 'report-1', persisted: true, is_owner: true }
    render(<MemoryRouter><ReportView report={ownedReport} /></MemoryRouter>)
    await waitFor(() => expect(mocks.getReportShareLinks).toHaveBeenCalledWith('report-1'))

    fireEvent.click(screen.getByRole('link', { name: 'Edit draft' }))

    expect(JSON.parse(editorHandoffStorage('user-1', 'report', 'report-1').getItem('guidance') ?? 'null')).toMatchObject({
      suggestion_quality: unverifiedReport.result.suggestion_quality,
      evaluated_suggestions: unverifiedReport.result.evaluated_suggestions,
      resume_additions: unverifiedReport.result.resume_additions,
    })
  })

  it('does not show an uncertainty warning for a verified report', () => {
    const verifiedReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        suggestion_quality: {
          status: 'verified', evaluator: 'deterministic', evaluated_count: 1,
          verified_count: 1, needs_review_count: 0, rejected_count: 0, unverified_count: 0,
        },
      },
    }
    render(<MemoryRouter><ReportView report={verifiedReport} readOnly /></MemoryRouter>)

    expect(screen.queryByRole('note', { name: 'Recommendation verification status' })).not.toBeInTheDocument()
  })

  it('puts prioritized actions before the scores and omits unsupported legacy coverage', () => {
    render(<MemoryRouter><ReportView report={priorityReport} readOnly /></MemoryRouter>)

    const priorities = screen.getByRole('region', { name: 'Your next improvements' })
    const items = within(priorities).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByRole('heading', { name: rewriteSuggestion.suggestion.text })).toBeInTheDocument()
    expect(within(items[0]).getByText(rewriteSuggestion.suggestion.reason, { exact: false })).toBeInTheDocument()
    expect(within(items[0]).getByText('Experience: API project', { exact: false })).toBeInTheDocument()
    expect(within(items[0]).getByText('Evidence checked')).toBeInTheDocument()
    expect(within(items[1]).getByRole('heading', { name: skillSuggestion.suggestion.text })).toBeInTheDocument()
    expect(within(items[1]).getByText('Review before using')).toBeInTheDocument()
    expect(within(items[1]).getByText(/Otherwise, build the skill before adding it/)).toBeInTheDocument()
    expect(within(priorities).getByText(/No changes are applied automatically/)).toBeInTheDocument()
    const score = screen.getByRole('img', { name: 'Overall match: 69 out of 100' })
    expect(priorities.compareDocumentPosition(score) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Requirement coverage' })).not.toBeInTheDocument()
  })

  it('opens and focuses the exact recommendation, including IDs requiring escaping', async () => {
    render(<MemoryRouter><ReportView report={priorityReport} readOnly /></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: 'Review suggested rewrite' }))

    const detail = screen.getByRole('article', { name: rewriteSuggestion.suggestion.text })
    await waitFor(() => expect(detail).toHaveFocus())
    fireEvent.click(within(detail).getByText('Why this suggestion?'))
    expect(within(detail).getByText('Built and maintained a Python API.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Quality checks' })).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('#quality')
    expect(mocks.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' })
    expect(screen.queryByRole('region', { name: 'Your next improvements' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    fireEvent.click(screen.getByRole('button', { name: 'Review skill gap' }))

    expect(screen.getByRole('tab', { name: 'Fit & gaps' })).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('#fit-and-gaps')
    expect(screen.getByText('✕ Kubernetes')).toBeInTheDocument()
    expect(mocks.submitSuggestionFeedback).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull()

    // Test evidence pill opens Quality checks
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    fireEvent.click(screen.getByRole('button', { name: 'Review before using' }))
    const skillDetail = screen.getByRole('article', { name: skillSuggestion.suggestion.text })
    await waitFor(() => expect(skillDetail).toHaveFocus())
    expect(within(skillDetail).getByText('Hands-on Kubernetes experience is required.')).toBeInTheDocument()
  })

  it('redirects to the actual location in the report when clicking next improvements buttons', async () => {
    mocks.signedIn = true
    const reportWithActionableContent: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        bullet_improvements: [
          {
            original: 'Built a Python API.',
            improved: 'Clarify your ownership of the Python API.',
            reason: 'The job asks for engineers who own services.',
          },
        ],
        missing_skills: ['Kubernetes'],
        evaluated_suggestions: [rewriteSuggestion, skillSuggestion],
        suggestion_quality: {
          status: 'partially_verified', evaluator: 'deterministic', evaluated_count: 2,
          verified_count: 1, needs_review_count: 1, rejected_count: 0, unverified_count: 0,
        },
      },
    }

    render(<MemoryRouter><ReportView report={reportWithActionableContent} readOnly={false} /></MemoryRouter>)

    // 1. Clicking "Review suggested rewrite" redirects to "Improve resume" -> "Bullet rewrites"
    fireEvent.click(screen.getByRole('button', { name: 'Review suggested rewrite' }))
    expect(screen.getByRole('tab', { name: 'Improve resume' })).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('#improve-resume')
    expect(screen.getByRole('heading', { name: 'Bullet rewrites' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Apply to Resume/i })).toBeInTheDocument()

    // 2. Clicking "Review skill gap" redirects to "Fit & gaps" -> "Missing skills"
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    fireEvent.click(screen.getByRole('button', { name: 'Review skill gap' }))
    expect(screen.getByRole('tab', { name: 'Fit & gaps' })).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('#fit-and-gaps')
    expect(screen.getByRole('heading', { name: 'Missing skills' })).toBeInTheDocument()
    expect(screen.getByText('✕ Kubernetes')).toBeInTheDocument()
  })

  it.each([
    { label: 'guest', signedIn: false, isOwner: false, readOnly: true, editorAvailable: true },
    { label: 'shared report', signedIn: true, isOwner: true, readOnly: true, editorAvailable: true },
    { label: 'non-owner', signedIn: true, isOwner: false, readOnly: false, editorAvailable: true },
    { label: 'editor disabled', signedIn: true, isOwner: true, readOnly: false, editorAvailable: false },
  ])('keeps $label navigation read-only and respects editor restrictions', async ({ signedIn, isOwner, readOnly, editorAvailable }) => {
    mocks.signedIn = signedIn
    mocks.editorAvailable = editorAvailable
    const restrictedReport = { ...priorityReport, id: 'report-1', persisted: signedIn, is_owner: isOwner }
    render(<MemoryRouter><ReportView report={restrictedReport} readOnly={readOnly} /></MemoryRouter>)

    expect(screen.queryByRole('link', { name: 'Edit and improve resume' })).not.toBeInTheDocument()
    if (!readOnly && isOwner) {
      const change = openChange(rewriteSuggestion.suggestion.text)
      expect(change.queryByRole('button', { name: 'Accept into resume' })).toBeNull()
      fireEvent.click(change.getByRole('button', { name: 'Review recommendation' }))
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Review suggested rewrite' }))
    }
    await waitFor(() => expect(screen.getByRole('article', { name: rewriteSuggestion.suggestion.text })).toHaveFocus())
    expect(mocks.submitSuggestionFeedback).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull()
    if (readOnly || !isOwner) {
      expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument()
      expect(mocks.getReportShareLinks).not.toHaveBeenCalled()
    }
  })

  it('ranks a cited required gap ahead of a preferred rewrite and keeps one copy of overlapping edits', async () => {
    mocks.signedIn = true
    const required = { ...skillSuggestion, suggestion: { ...skillSuggestion.suggestion, requirement_ids: ['required-k8s'] } }
    const result = {
      ...priorityReport.result, requirement_evidence: jobMapping,
      evaluated_suggestions: [rewriteSuggestion, required],
      bullet_improvements: [{ original: 'Built a Python API.', improved: rewriteSuggestion.suggestion.text, reason: 'Clarify ownership.' }],
    }
    render(<MemoryRouter><ReportView report={{ ...report, id: 'owner-ranked', is_owner: true, result }} /></MemoryRouter>)
    const list = screen.getByRole('region', { name: 'Suggested resume changes' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent(required.suggestion.text)
    expect(rows[0]).toHaveTextContent('Required qualification')
    expect(within(list).getAllByText(rewriteSuggestion.suggestion.text, { selector: 'summary' })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Backend Engineer')
    expect(screen.queryByText('Overall match')).toBeNull()
    const first = openChange(required.suggestion.text)
    expect(first.queryByRole('button', { name: 'Accept into resume' })).toBeNull()
    await waitFor(() => expect(mocks.recordReportReviewEvent).toHaveBeenCalledWith('owner-ranked', 'first_review'))
    openChange(rewriteSuggestion.suggestion.text)
    expect(mocks.recordReportReviewEvent).toHaveBeenCalledTimes(1)
  })

  it('preserves the existing owner editor link without treating review as an edit', async () => {
    mocks.signedIn = true
    render(<MemoryRouter><ReportView report={{ ...priorityReport, id: 'report-1', persisted: true, is_owner: true }} /></MemoryRouter>)
    await waitFor(() => expect(mocks.getReportShareLinks).toHaveBeenCalledWith('report-1'))

    expect(screen.getByRole('link', { name: 'Edit draft' })).toHaveAttribute('href', '/report/report-1/resume')
    const change = openChange(rewriteSuggestion.suggestion.text)
    fireEvent.click(change.getByRole('button', { name: 'Review recommendation' }))
    await waitFor(() => expect(screen.getByRole('article', { name: rewriteSuggestion.suggestion.text })).toHaveFocus())
    expect(screen.getByRole('link', { name: 'Edit draft' })).toBeInTheDocument()
    expect(mocks.submitSuggestionFeedback).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull()
  })

  it.each([
    { label: 'legacy', value: report },
    { label: 'unverified', value: unverifiedReport },
  ])('offers existing guidance without fabricating priorities for a $label report', async ({ value }) => {
    render(<MemoryRouter><ReportView report={value} readOnly /></MemoryRouter>)

    const priorities = screen.getByRole('region', { name: 'Your next improvements' })
    expect(within(priorities).getByText(/No source-backed priorities are available/)).toBeInTheDocument()
    expect(within(priorities).queryByRole('list')).not.toBeInTheDocument()
    expect(within(priorities).queryByText(/Add Kubernetes only if truthful/)).not.toBeInTheDocument()
    fireEvent.click(within(priorities).getByRole('button', { name: 'Review improvement guidance' }))

    const tab = screen.getByRole('tab', { name: 'Improve resume' })
    await waitFor(() => expect(tab).toHaveFocus())
    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()
  })

  it('links to fit and gaps when there is no improvement plan or evaluated advice', async () => {
    const emptyReport = { ...report, result: { ...report.result, resume_additions: [], interview_questions: [] } }
    render(<MemoryRouter><ReportView report={emptyReport} readOnly /></MemoryRouter>)

    expect(screen.queryByRole('tab', { name: 'Improve resume' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Review fit and gaps' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Fit & gaps' })).toHaveFocus())
    expect(screen.getByRole('heading', { name: 'Missing skills' })).toBeInTheDocument()
  })

  it('never promotes rejected or unverified advice when reviewing all recommendations', async () => {
    const rejectedReport: AnalysisResponse = {
      ...priorityReport,
      result: {
        ...priorityReport.result,
        evaluated_suggestions: [
          { ...rewriteSuggestion, verification_status: 'rejected' },
          { ...skillSuggestion, verification_status: 'unverified' },
        ],
        suggestion_quality: {
          status: 'unverified', evaluator: 'deterministic', evaluated_count: 2,
          verified_count: 0, needs_review_count: 0, rejected_count: 1, unverified_count: 1,
        },
      },
    }
    render(<MemoryRouter><ReportView report={rejectedReport} readOnly /></MemoryRouter>)

    const priorities = screen.getByRole('region', { name: 'Your next improvements' })
    expect(within(priorities).queryByRole('list')).not.toBeInTheDocument()
    expect(within(priorities).queryByText(rewriteSuggestion.suggestion.text)).not.toBeInTheDocument()
    expect(within(priorities).queryByText(skillSuggestion.suggestion.text)).not.toBeInTheDocument()
    fireEvent.click(within(priorities).getByRole('button', { name: 'Review all recommendations' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Quality checks' })).toHaveFocus())
    expect(screen.queryByRole('article', { name: rewriteSuggestion.suggestion.text })).not.toBeInTheDocument()
    expect(screen.getByRole('article', { name: skillSuggestion.suggestion.text })).toHaveTextContent('Unverified')
  })

  it('shows the requirement map only for reports containing source mapping metadata', () => {
    const citedReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        requirement_evidence: jobMapping,
      },
    }
    render(<MemoryRouter><ReportView report={citedReport} readOnly /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))
    expect(screen.getByRole('heading', { name: 'Job requirements and your evidence' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Skills to review' })).toBeInTheDocument()
    expect(screen.getByText(/Not found in reviewed text/)).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Edit and improve resume' })).not.toBeInTheDocument()
  })

  it('renders unlocked cover letter action link and next step callout when signed in and links to /cover-letter?reportId=...', () => {
    mocks.signedIn = true
    const reportWithId: AnalysisResponse = {
      ...report,
      id: 'rep-test-123',
    }
    render(
      <MemoryRouter>
        <ReportView report={reportWithId} readOnly={false} />
      </MemoryRouter>,
    )

    // Hero action link
    const heroLink = screen.getByRole('link', { name: /Write tailored cover letter/ })
    expect(heroLink).toHaveAttribute('href', '/cover-letter?reportId=rep-test-123')
    const outreachLink = screen.getByRole('link', { name: /Recruiter outreach kit/ })
    expect(outreachLink).toHaveAttribute('href', '/outreach?reportId=rep-test-123')

    // Bottom callout section uses accurate neutral copy (never claims "Ready to apply")
    expect(
      screen.getByRole('heading', {
        name: 'Draft a cover letter for Backend Engineer at Example Corp',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Ready to apply for/i)).not.toBeInTheDocument()
    const calloutLink = screen.getByRole('link', { name: /Generate Cover Letter/ })
    expect(calloutLink).toHaveAttribute('href', '/cover-letter?reportId=rep-test-123')
  })

  it('renders locked buttons for edit, cover letter, and share link for signed-out users, and prompts sign-in when clicked', () => {
    mocks.signedIn = false
    const reportWithId: AnalysisResponse = {
      ...report,
      id: 'rep-test-123',
    }
    render(
      <MemoryRouter initialEntries={['/report/rep-test-123']}>
        <ReportView report={reportWithId} readOnly={false} />
      </MemoryRouter>,
    )

    // Verify all actions are present
    const editBtn = screen.getByRole('button', { name: /Edit and improve resume/ })
    const coverLetterBtn = screen.getByRole('button', { name: /Write tailored cover letter/ })
    const outreachBtn = screen.getByRole('button', { name: /Recruiter outreach kit/ })
    const shareBtn = screen.getByRole('button', { name: /Create share link/ })
    const newAnalysisLink = screen.getByRole('link', { name: /New analysis/ })

    expect(editBtn).toBeInTheDocument()
    expect(coverLetterBtn).toBeInTheDocument()
    expect(outreachBtn).toBeInTheDocument()
    expect(shareBtn).toBeInTheDocument()
    expect(newAnalysisLink).toBeInTheDocument()

    // Bottom callout sign-in button
    const calloutSignInBtn = screen.getByRole('button', { name: /Sign in to Generate Cover Letter/ })
    expect(calloutSignInBtn).toBeInTheDocument()

    // Test sign-in triggers: all lock buttons preserve the report page location
    fireEvent.click(editBtn)
    expect(mocks.signIn).toHaveBeenCalledWith('/report/rep-test-123')

    fireEvent.click(coverLetterBtn)
    expect(mocks.signIn).toHaveBeenCalledWith('/report/rep-test-123')

    fireEvent.click(shareBtn)
    expect(mocks.signIn).toHaveBeenCalledWith('/report/rep-test-123')

    fireEvent.click(calloutSignInBtn)
    expect(mocks.signIn).toHaveBeenCalledWith('/report/rep-test-123')
  })

  it('previews the recipient profile before creation and removes copy access after revocation', async () => {
    mocks.signedIn = true
    mocks.createReportShareLink.mockReset().mockResolvedValue({
      id: 'link', token: 'example', expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      created_at: new Date().toISOString(), revoked_at: null,
    })
    mocks.revokeReportShareLink.mockResolvedValue(undefined)
    render(<MemoryRouter><ReportView report={{ ...report, id: 'owned', is_owner: true }} /></MemoryRouter>)
    const panel = within(screen.getByRole('region', { name: 'Share this report' }))
    fireEvent.click(panel.getByRole('button', { name: 'Preview what others see' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Recipient preview' }))
    expect(dialog.getByRole('heading', { name: "Jane Doe's Candidate Fit Profile" })).toBeVisible()
    expect(mocks.createReportShareLink).not.toHaveBeenCalled()
    fireEvent.click(dialog.getByRole('button', { name: 'Close preview' }))
    expect(panel.getByRole('button', { name: 'Preview what others see' })).toHaveFocus()
    fireEvent.click(panel.getByRole('button', { name: 'Create share link' }))
    expect((await panel.findByRole<HTMLInputElement>('textbox', { name: 'Share link URL' })).value).toContain('/showcase/example')
    fireEvent.click(panel.getByRole('button', { name: 'Revoke link' }))
    await panel.findByText('Link revoked.')
    expect(panel.queryByRole('button', { name: 'Copy link' })).not.toBeInTheDocument()
    expect(mocks.revokeReportShareLink).toHaveBeenCalledWith('owned', 'link')
  })

  it('renders unlocked buttons for all actions when signed in, even for transient reviews without an ID or unowned reports', async () => {
    mocks.signedIn = true
    mocks.createReportShareLink.mockResolvedValue({
      id: 'link-1',
      token: 'tok-123',
      created_at: new Date().toISOString(),
      expires_at: new Date().toISOString(),
      revoked_at: null,
    })
    mocks.claimTransientReport.mockResolvedValue({
      ...report,
      id: 'claimed-report-999',
      persisted: true,
      is_owner: true,
    })

    const transientReport: AnalysisResponse = {
      ...report,
      id: undefined,
      is_owner: false,
      persisted: false,
    }

    render(
      <MemoryRouter initialEntries={['/review']}>
        <ReportView report={transientReport} readOnly={false} />
      </MemoryRouter>,
    )

    // All 4 action buttons are present and unlocked (not buttons with lock icons)
    const editLink = screen.getByRole('link', { name: 'Edit and improve resume' })
    const coverLetterLink = screen.getByRole('link', { name: /Write tailored cover letter/ })
    const shareBtn = screen.getByRole('button', { name: 'Create share link' })
    const newAnalysisLink = screen.getByRole('link', { name: 'New analysis' })

    expect(editLink).toBeInTheDocument()
    expect(editLink).toHaveAttribute('href', '/resume-editor/new')
    expect(coverLetterLink).toBeInTheDocument()
    expect(coverLetterLink).toHaveAttribute('href', '/cover-letter')
    expect(shareBtn).toBeInTheDocument()
    expect(newAnalysisLink).toBeInTheDocument()

    // Bottom callout has unlocked Generate Cover Letter link
    const calloutLink = screen.getByRole('link', { name: /Generate Cover Letter/ })
    expect(calloutLink).toBeInTheDocument()
    expect(calloutLink).toHaveAttribute('href', '/cover-letter')

    // Clicking create share link on a transient review claims it and generates the share link
    fireEvent.click(shareBtn)
    await waitFor(() => {
      expect(mocks.claimTransientReport).toHaveBeenCalledWith(transientReport)
      expect(mocks.createReportShareLink).toHaveBeenCalledWith('claimed-report-999')
    })
  })


  it('hides cover letter links when readOnly is true or when cover_letter_available is false', () => {
    mocks.signedIn = true
    const reportWithId: AnalysisResponse = {
      ...report,
      id: 'rep-test-123',
    }

    // 1. readOnly = true
    const { unmount } = render(
      <MemoryRouter>
        <ReportView report={reportWithId} readOnly={true} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: /Write tailored cover letter/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Generate Cover Letter/ })).not.toBeInTheDocument()
    unmount()

    // 2. coverLetterAvailable = false
    mocks.coverLetterAvailable = false
    render(
      <MemoryRouter>
        <ReportView report={reportWithId} readOnly={false} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: /Write tailored cover letter/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Generate Cover Letter/ })).not.toBeInTheDocument()
  })

  it('links to /cover-letter without query parameter for unsaved transient reports when signed in', () => {
    mocks.signedIn = true
    const transientReport: AnalysisResponse = {
      ...report,
      id: undefined,
    }
    render(
      <MemoryRouter>
        <ReportView report={transientReport} readOnly={false} />
      </MemoryRouter>,
    )

    const heroLink = screen.getByRole('link', { name: /Write tailored cover letter/ })
    expect(heroLink).toHaveAttribute('href', '/cover-letter')

    const calloutLink = screen.getByRole('link', { name: /Generate Cover Letter/ })
    expect(calloutLink).toHaveAttribute('href', '/cover-letter')
  })

  it('renders Apply to Resume buttons on bullet rewrites and additions and shows toast on click', async () => {
    mocks.signedIn = true
    const reportWithSuggestions: AnalysisResponse = {
      ...report,
      id: 'rep-test-apply',
      is_owner: true,
      result: {
        ...report.result,
        resume_additions: [
          { section: 'Skills', add: 'Docker, Kubernetes', reason: 'Cloud native requirement' },
        ],
        bullet_improvements: [
          {
            original: 'Managed team of engineers.',
            improved: 'Led cross-functional team of 8 engineers delivering enterprise platform on schedule.',
            reason: 'Quantify team size and outcome.',
          },
        ],
      },
      structured_resume: {
        schema_version: '2',
        contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
        summary: null,
        education: [],
        experience: [
          {
            id: 'exp-1',
            organization: 'Microsoft',
            title: 'Engineering Manager',
            bullets: [{ id: 'b-1', text: 'Managed team of engineers.' }],
          },
        ],
        projects: [],
        skills: [{ id: 's-1', label: 'Skills', skills: ['Python'] }],
        achievements: [],
        section_order: ['experience', 'skills'],
      },
    }

    window.location.hash = '#improve-resume'
    render(
      <MemoryRouter>
        <ReportView report={reportWithSuggestions} readOnly={false} />
      </MemoryRouter>,
    )

    const change = openChange(/Led cross-functional team/)
    expect(change.getByText('Managed team of engineers.', { selector: 'del' })).toBeVisible()
    expect(change.getByText('Quantify team size and outcome.')).toBeVisible()
    expect(screen.getByText('Docker, Kubernetes', { selector: 'summary' })).toBeInTheDocument()
    fireEvent.click(change.getByRole('button', { name: 'Accept into resume' }))
    expect(await change.findByText('Accepted into Resume Builder')).toBeInTheDocument()

    // Toast should appear with status role
    const toast = screen.getByRole('status')
    expect(toast).toHaveTextContent(/Applied to Experience: Microsoft/i)
    expect(toast).toHaveTextContent(/Led cross-functional team/i)
    expect(within(toast).getByRole('link', { name: /Open in Editor/i })).toHaveAttribute(
      'href',
      '/report/rep-test-apply/resume',
    )
  })

  it('hides Apply to Resume buttons on bullet rewrites for guest users and shows a sign-in banner', () => {
    mocks.signedIn = false
    const reportWithRewrites: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        bullet_improvements: [
          {
            original: 'Managed team of engineers.',
            improved: 'Led cross-functional team of 8 engineers delivering enterprise platform on schedule.',
            reason: 'Quantify team size and outcome.',
          },
        ],
      },
    }

    window.location.hash = '#improve-resume'
    render(
      <MemoryRouter>
        <ReportView report={reportWithRewrites} readOnly={false} />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('button', { name: /Apply to Resume/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Sign in to edit your resume and apply suggestions with one click/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Sign in →/i }))
    expect(mocks.signIn).toHaveBeenCalled()
    expect(sessionStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull()
  })

  it('lazily fetches resume document on-demand when applying a bullet if not preloaded', async () => {
    mocks.signedIn = true
    const extractedDoc = {
      schema_version: '1',
      contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
      summary: null,
      education: [],
      experience: [
        {
          id: 'exp-1',
          organization: 'Google',
          title: 'Staff Engineer',
          bullets: [{ id: 'b-1', text: 'Managed high-throughput backend services.' }],
        },
      ],
      projects: [],
      skills: [{ id: 's-1', label: 'Skills', skills: ['Go', 'Python'] }],
      achievements: [],
      section_order: ['experience', 'skills'],
    }
    mocks.getResumeDocument.mockResolvedValueOnce({
      status: 'ready',
      document: extractedDoc,
    })

    const reportWithoutResume: AnalysisResponse = {
      ...report,
      id: 'rep-lazy-apply',
      is_owner: true,
      result: {
        ...report.result,
        bullet_improvements: [
          {
            original: 'Managed high-throughput backend services.',
            improved: 'Architected and operated high-throughput backend services handling 100k QPS.',
            reason: 'Add quantifiable metric and action verb.',
          },
        ],
      },
      structured_resume: undefined,
    }

    window.location.hash = '#improve-resume'
    render(
      <MemoryRouter>
        <ReportView report={reportWithoutResume} readOnly={false} />
      </MemoryRouter>,
    )

    // Verify getResumeDocument was NOT called on mount (token saving)
    expect(mocks.getResumeDocument).not.toHaveBeenCalled()

    const change = openChange(/Architected and operated high-throughput backend/)
    fireEvent.click(change.getByRole('button', { name: 'Accept into resume' }))
    expect(await change.findByText('Accepted into Resume Builder')).toBeInTheDocument()
    expect(mocks.getResumeDocument).toHaveBeenCalledWith('rep-lazy-apply')

    const toast = screen.getByRole('status')
    expect(toast).toHaveTextContent(/Applied to Experience: Google/i)
    expect(toast).toHaveTextContent(/Architected and operated high-throughput backend/i)
    expect(within(toast).getByRole('link', { name: /Open in Editor/i })).toHaveAttribute(
      'href',
      '/report/rep-lazy-apply/resume',
    )
  })

  it('displays section explanation and format reading guide when clicking How to read', () => {
    render(
      <MemoryRouter>
        <ReportView report={report} />
      </MemoryRouter>,
    )

    const guideButton = screen.getByRole('button', { name: 'How to read this section' })
    fireEvent.click(guideButton)

    const guideRegion = screen.getByRole('region', { name: 'About Overview' })
    expect(guideRegion).toBeInTheDocument()
    expect(within(guideRegion).getByText('Overview: What this shows')).toBeInTheDocument()
    expect(within(guideRegion).getByText('How to read the format')).toBeInTheDocument()

    // Switching tabs updates the open guide to the newly selected section
    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))
    expect(screen.getByRole('region', { name: 'About Fit & gaps' })).toBeInTheDocument()
  })

  it('never displays Evidence checked when quality is missing or only deterministic', () => {
    const deterministicReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        evaluated_suggestions: [rewriteSuggestion],
        suggestion_quality: {
          status: 'verified',
          evaluator: 'deterministic',
          evaluated_count: 1,
          verified_count: 1,
          needs_review_count: 0,
          rejected_count: 0,
          unverified_count: 0,
        },
      },
    }

    const { rerender } = render(<MemoryRouter><ReportView report={deterministicReport} readOnly /></MemoryRouter>)
    expect(screen.queryByText('Evidence checked')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Quality checks' }))
    expect(screen.getByText('Partially verified')).toBeInTheDocument()
    expect(screen.queryByText('Evidence checked')).not.toBeInTheDocument()

    // Missing suggestion_quality falls back to Unverified, never Evidence checked
    const missingQualityReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        evaluated_suggestions: [rewriteSuggestion],
        suggestion_quality: undefined,
      },
    }
    rerender(<MemoryRouter><ReportView report={missingQualityReport} readOnly /></MemoryRouter>)
    expect(screen.getAllByText('Unverified').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('Evidence checked')).not.toBeInTheDocument()
  })

  it('shows a clear offline demo warning banner when report.provider is mock and hides it for AI reports', () => {
    const mockReport: AnalysisResponse = {
      ...report,
      provider: 'mock',
    }
    const { rerender } = render(<MemoryRouter><ReportView report={mockReport} /></MemoryRouter>)

    const banner = screen.getByTestId('mock-provider-warning')
    expect(banner).toHaveTextContent(/Generated in offline demo mode without AI/i)
    expect(within(banner).getByRole('link', { name: /Re-run with AI/i })).toHaveAttribute('href', '/analyze')

    rerender(<MemoryRouter><ReportView report={{ ...report, provider: 'azure_openai' }} /></MemoryRouter>)
    expect(screen.queryByTestId('mock-provider-warning')).not.toBeInTheDocument()
  })

  it('shows Found in Your Career Vault cards with 1-click Apply without fake potential score or +pts math (#162)', async () => {
    mocks.signedIn = true
    const vaultReport: AnalysisResponse = {
      ...report,
      id: 'rep-vault-162',
      is_owner: true,
      result: {
        ...report.result,
        ats_score: 68,
        potential_score: 84,
        missing_skills: ['Kubernetes', 'Redis'],
        vault_remediations: [
          {
            missing_skill: 'Kubernetes',
            section: 'experience',
            entry_title: 'Acme Cloud',
            bullet: 'Deployed multi-region microservices on Kubernetes, saving $110k annually.',
            vault_excerpt: 'Deployed multi-region microservices on Kubernetes, saving $110k annually.',
            estimated_ats_gain: 8,
            reason: 'Matched Kubernetes note under Acme Cloud in your Career Vault.',
          },
          {
            missing_skill: 'Redis',
            section: 'experience',
            entry_title: 'Acme Cloud',
            bullet: 'Built Redis caching layer cutting p99 latency by 45% across 2M daily queries.',
            vault_excerpt: 'Built Redis caching layer cutting p99 latency by 45% across 2M daily queries.',
            estimated_ats_gain: 8,
            reason: 'Matched Redis note under Acme Cloud in your Career Vault.',
          },
        ],
      },
    }

    render(
      <MemoryRouter>
        <ReportView report={vaultReport} />
      </MemoryRouter>,
    )

    // Never renders invented Potential with Vault score or +X pts badges even on older saved reports
    expect(screen.queryByTestId('potential-ats-badge')).not.toBeInTheDocument()
    expect(screen.queryByText(/\+8 pts|\+16 pts|ATS pts/i)).not.toBeInTheDocument()
    const change = openChange(/Deployed multi-region microservices on Kubernetes/)
    expect(change.getByText('Your confirmed details')).toBeVisible()
    mocks.getResumeDocument.mockResolvedValueOnce({ document: savedDocument })
    fireEvent.click(change.getByRole('button', { name: 'Accept into resume' }))
    expect(await change.findByText('Accepted into Resume Builder')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Readiness & scores' }))
    expect(screen.getByText('68%')).toBeInTheDocument()
    expect(screen.queryByText('76%')).not.toBeInTheDocument()

    const savedDraftRaw = editorHandoffStorage('user-1', 'report', 'rep-vault-162').getItem('appliedDraft')
    expect(savedDraftRaw).toBeTruthy()
    expect(savedDraftRaw).toContain('Deployed multi-region microservices on Kubernetes')
    expect(savedDraftRaw).toContain('Kubernetes')
  })

  it('hides private Career Vault remediations and Potential ATS score on shared showcase views', () => {
    const sharedVaultReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        ats_score: 68,
        potential_score: 84,
        vault_remediations: [
          {
            missing_skill: 'Kubernetes',
            section: 'experience',
            entry_title: 'Acme Cloud',
            bullet: 'Secret private Vault note.',
            vault_excerpt: 'Secret private Vault note.',
            estimated_ats_gain: 8,
            reason: 'Private.',
          },
        ],
      },
    }

    render(
      <MemoryRouter>
        <CandidateShowcase report={{ demo: false, result: sharedVaultReport.result }} />
      </MemoryRouter>,
    )

    expect(screen.queryByTestId('potential-ats-badge')).not.toBeInTheDocument()
    expect(screen.queryByText('Secret private Vault note.')).not.toBeInTheDocument()
  })

  it('renders Blocker-only Application Readiness warnings and suppresses green Ready to Apply banners (Option A, #88)', () => {
    const readyReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        application_readiness: {
          status: 'ready',
          must_haves_total: 4,
          must_haves_matched: 4,
          preferred_total: 3,
          preferred_matched: 2,
          blockers: [],
          preferred_gaps: ['Terraform'],
          guidance: 'All must-have requirements are evidenced on your resume.',
        },
      },
    }

    const { unmount } = render(
      <MemoryRouter>
        <ReportView report={readyReport} />
      </MemoryRouter>,
    )

    // Option A: never show the green 'Ready to Apply' banner even for older saved reports
    expect(screen.queryByText('Ready to Apply')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /High readiness/i })).not.toBeInTheDocument()
    unmount()

    const blockedReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        application_readiness: {
          status: 'blocked',
          must_haves_total: 3,
          must_haves_matched: 1,
          preferred_total: 2,
          preferred_matched: 1,
          blockers: [
            'Mandatory security clearance or citizenship requirement is not evidenced on your resume.',
            'Missing required skill: Kubernetes.',
          ],
          preferred_gaps: ['GraphQL'],
          guidance: '2 must-have blockers detected. Address fixable gaps before tailoring.',
        },
      },
    }

    render(
      <MemoryRouter>
        <ReportView report={blockedReport} />
      </MemoryRouter>,
    )

    const blockedRegion = screen.getByRole('region', { name: /Blocker detected/i })
    expect(blockedRegion).toHaveTextContent('Critical Blocker Detected')
    expect(blockedRegion).toHaveTextContent('Must-haves: 1/3')
    expect(within(blockedRegion).getByText(/Mandatory security clearance/i)).toBeInTheDocument()
    expect(within(blockedRegion).getByText('Missing required skill: Kubernetes.')).toBeInTheDocument()
  })
})

describe('ReportView shared candidate showcase', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('renders executive showcase view and suppresses private rewrites, coaching, and gaps', () => {
    const showcaseReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        candidate_name: 'Morgan Showcase',
        target_role: 'Lead Architect',
        target_company: 'Stripe',
        overall_match: 91,
        strengths: ['Architecture', 'Distributed Systems'],
        missing_skills: ['Legacy Fortran'],
        missing_projects: ['Legacy migration'],
        bullet_improvements: [
          {
            original: 'Wrote microservices.',
            improved: 'Designed ultra-low-latency microservices with 99.999% availability.',
            reason: 'Add reliability metrics.',
          },
        ],
        resume_additions: [{ section: 'Skills', add: 'Fortran', reason: 'Old system' }],
        roadmap: [{ skill: 'Fortran', hours: 40, match_gain: 5, resource: 'Book' }],
        interview_questions: [{ question: 'What is CAP theorem?', category: 'Architecture' }],
        summary: 'Morgan is an outstanding architect.',
      },
    }

    render(
      <MemoryRouter>
        <CandidateShowcase report={{ demo: false, result: showcaseReport.result }} />
      </MemoryRouter>,
    )

    // Header badge and title (no fabricated "Verified" claim)
    expect(screen.getByText('Candidate Fit Showcase')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Shared fit summary' })).toBeInTheDocument()
    expect(screen.queryByText('Verified Candidate Profile')).not.toBeInTheDocument()
    expect(screen.queryByText(/Verified matches against/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/verified qualifications/i)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: "Morgan Showcase's Candidate Fit Profile" })).toBeInTheDocument()

    // Navigation tabs limited to Overview and Strengths & Role Fit
    expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Strengths & Role Fit' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Improve resume/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Interview prep/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Quality checks/i })).not.toBeInTheDocument()

    // Strengths visible in overview
    expect(screen.getByText('Demonstrated skills')).toBeInTheDocument()
    expect(screen.getByText('✓ Architecture')).toBeInTheDocument()
    expect(screen.getByText('✓ Distributed Systems')).toBeInTheDocument()

    // No private rewrites or coaching
    expect(screen.queryByText(/Next high-impact improvements/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/ultra-low-latency microservices/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/What is CAP theorem/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Missing skills/i)).not.toBeInTheDocument()
    expect(screen.queryByText('✕ Legacy Fortran')).not.toBeInTheDocument()

    // Showcase evaluation card rendered
    expect(
      screen.getByRole('heading', {
        name: 'Evaluating Morgan Showcase for Lead Architect at Stripe?',
      }),
    ).toBeInTheDocument()
  })

  it('deep-links blockers, missing skills, and bullet rewrites straight into the Resume Editor with highlight targets', async () => {
    mocks.signedIn = true
    const actionableReport: AnalysisResponse = {
      ...report,
      id: 'report-deep-1',
      persisted: true,
      is_owner: true,
      result: {
        ...report.result,
        missing_skills: ['Kubernetes'],
        bullet_improvements: [
          {
            original: 'Built backend APIs.',
            improved: 'Built resilient Python REST APIs serving 20k RPS.',
            reason: 'Add scale.',
          },
        ],
        application_readiness: {
          status: 'blocked',
          must_haves_total: 2,
          must_haves_matched: 1,
          preferred_total: 0,
          preferred_matched: 0,
          blockers: ['Missing required skill: Kubernetes.'],
          preferred_gaps: [],
          guidance: 'Address blocker first.',
        },
      },
    }

    render(
      <MemoryRouter>
        <ReportView report={actionableReport} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(mocks.getReportShareLinks).toHaveBeenCalledWith('report-deep-1'))

    // 1. Blocker Fix in Editor link sets skills highlightTarget and bottom CTA softens when blocked
    expect(
      screen.getByRole('heading', { name: 'Draft a cover letter once gaps are addressed' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Readiness & scores' }))
    const fixBlockerLink = screen.getByRole('link', { name: /Fix in Editor/i })
    expect(fixBlockerLink).toHaveAttribute('href', '/report/report-deep-1/resume')
    fireEvent.click(fixBlockerLink)
    expect(JSON.parse(editorHandoffStorage('user-1', 'report', 'report-deep-1').getItem('highlight') ?? 'null')).toMatchObject({
      section: 'skills',
    })

    // How to read guide reflects actual rendered sections (no stale ghost sections)
    fireEvent.click(screen.getByRole('button', { name: 'How to read this section' }))
    expect(screen.queryByText(/referral status/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/5-signal radar/i)).not.toBeInTheDocument()
    expect(screen.getByText(/Overall match & ATS alignment/i)).toBeInTheDocument()

    // 2. Fit & gaps -> Fix skills in Editor link
    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))
    const fixSkillsLink = screen.getByRole('link', { name: /Fix skills in Editor/i })
    expect(fixSkillsLink).toHaveAttribute('href', '/report/report-deep-1/resume')

    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    const change = openChange(/Built resilient Python REST APIs/)
    const editBulletLink = change.getByRole('link', { name: 'Review in editor' })
    fireEvent.click(editBulletLink)
    expect(JSON.parse(editorHandoffStorage('user-1', 'report', 'report-deep-1').getItem('highlight') ?? 'null')).toMatchObject({
      section: 'experience',
      snippet: 'Built backend APIs.',
    })
  })

  it('counts distinct reviewed requirements by evidence status independently of repeated strengths', () => {
    const base = jobMapping.requirements[0]
    const related = { ...jobPassage, passage_id: 'job-2', text: 'Operate production Kubernetes clusters.' }
    const resumePassage = { ...jobPassage, source: 'resume' as const, passage_id: 'resume-1',
      document_version: jobMapping.resume_version, text: 'Operated production clusters.' }
    const mapping: RequirementEvidenceReport = {
      ...jobMapping, requirements_truncated: true,
      requirements: [
        base, { ...base, id: 'duplicate-k8s' },
        { ...base, id: 'production-k8s', requirement: related, match_status: 'potential_support', resume_evidence: [resumePassage] },
        { ...base, id: 'python', topic: 'Python', match_status: 'needs_clarification', resume_evidence: [resumePassage],
          requirement: { ...jobPassage, passage_id: 'job-3', text: 'Develop Python services.' } },
      ],
    }
    render(<MemoryRouter><ReportView report={{ ...report, result: {
      ...report.result, strengths: ['Python', 'Python', 'Leadership', 'Leadership'], missing_skills: [], requirement_evidence: mapping,
    } }} /></MemoryRouter>)
    expect(screen.getByText('3 job requirements reviewed')).toBeVisible()
    const counts = within(screen.getByLabelText('Resume evidence by requirement status'))
    for (const label of ['Possible support', 'Needs clarification', 'No evidence found']) {
      expect(counts.getByText(label).nextElementSibling).toHaveTextContent(/^1$/)
    }
    expect(screen.getByText(/Only part of the source material was reviewed/)).toBeVisible()
  })

  it('omits coverage when a support status has no cited resume passage', () => {
    render(<MemoryRouter><ReportView report={{ ...report, result: {
      ...report.result,
      requirement_evidence: { ...jobMapping, requirements: [{ ...jobMapping.requirements[0], match_status: 'potential_support' }] },
    } }} /></MemoryRouter>)
    expect(screen.queryByRole('heading', { name: 'Requirement coverage' })).toBeNull()
    expect(screen.getByText('Overall match')).toBeVisible()
  })

  it('uses an exact requirement topic for Vault quotes and skips ambiguous matches', () => {
    const base = jobMapping.requirements[0]
    const vault = {
      missing_skill: 'Go', section: 'skills', entry_title: 'API project', bullet: 'Built a service in Go.',
      vault_excerpt: 'service in Go', reason: 'Surface the service implementation.',
    }
    const result = { ...report.result, vault_remediations: [vault] }
    const requirements = [
      { ...base, id: 'mongo', topic: 'MongoDB', requirement: { ...jobPassage, text: 'Experience with MongoDB.' } },
      { ...base, id: 'go', topic: 'Go', requirement: { ...jobPassage, text: 'Experience with Go.' } },
    ]
    const show = (extra = false) => <MemoryRouter><ReportView report={{ ...report, result: {
      ...result, requirement_evidence: { ...jobMapping, requirements: extra ? [...requirements,
        { ...base, id: 'go-tools', topic: 'Go', requirement: { ...jobPassage, text: 'Maintain Go build tools.' } },
      ] : requirements },
    } }} /></MemoryRouter>
    const view = render(show())
    const fixes = screen.getByRole('region', { name: 'Suggested resume changes' })
    expect(within(fixes).getByText('Experience with Go.').tagName).toBe('BLOCKQUOTE')
    expect(within(fixes).queryByText('Experience with MongoDB.')).toBeNull()
    view.rerender(show(true))
    expect(fixes.querySelector('blockquote')).toBeNull()
    expect(within(fixes).getByText(vault.reason)).toBeVisible()
  })

  it('quotes the linked job passage on a fix and withholds an excerpt without a citation', () => {
    const evaluated: EvaluatedSuggestion = {
      ...skillSuggestion,
      suggestion: {
        ...skillSuggestion.suggestion, category: 'keyword', text: report.result.resume_additions[0].add,
        evidence: [{ source: 'job_description', locator: jobPassage.locator, excerpt: jobPassage.text, citation: jobPassage }],
      },
    }
    const result = { ...report.result, requirement_evidence: jobMapping, evaluated_suggestions: [evaluated] }
    const view = render(<MemoryRouter><ReportView report={{ ...report, result }} /></MemoryRouter>)
    const fixes = screen.getByRole('region', { name: 'Suggested resume changes' })
    expect(within(fixes).getByText(jobPassage.text).tagName).toBe('BLOCKQUOTE')
    expect(within(fixes).getByText(/Extracted text line 1/)).toBeVisible()
    expect(within(fixes).getByText(report.result.resume_additions[0].reason).tagName).toBe('P')

    view.rerender(<MemoryRouter><ReportView report={{ ...report, result: {
      ...result, evaluated_suggestions: [{ ...evaluated, suggestion: {
        ...evaluated.suggestion, evidence: [{ source: 'job_description', locator: 'Requirements', excerpt: 'Uncited claim' }],
      } }],
    } }} /></MemoryRouter>)
    expect(fixes.querySelector('blockquote')).toBeNull()
    expect(within(fixes).queryByText('Uncited claim')).toBeNull()
  })

  it('keeps uncited reasons separate from quotations and supports accepting and dismissing fixes', async () => {
    mocks.signedIn = true
    const vaultFixReport: AnalysisResponse = {
      ...report,
      id: 'report-vault-fix-1',
      persisted: true,
      is_owner: true,
      result: {
        ...report.result,
        ats_score: 78,
        vault_remediations: [
          {
            missing_skill: 'Redis',
            section: 'projects',
            entry_title: 'Distributed Rate Limiter Lab',
            bullet: 'Designed a Redis sliding-window rate limiter handling 12,000 req/s.',
            vault_excerpt: 'Redis sliding-window rate limiter',
            reason: 'Job description requests Redis caching and rate limiting.',
          },
        ],
        bullet_improvements: [
          {
            original: 'Practiced DSA on LeetCode.',
            improved: 'Solved 620+ algorithmic problems across Codeforces (1542) and LeetCode (1784).',
            reason: 'Quantifies algorithms foundation requested in the JD.',
          },
        ],
      },
    }

    render(
      <MemoryRouter>
        <ReportView report={vaultFixReport} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Suggested resume changes' })).toBeInTheDocument()
    const rewrite = openChange(/Solved 620/)
    expect(rewrite.getByText('Practiced DSA on LeetCode.', { selector: 'del' })).toBeVisible()
    expect(rewrite.queryByRole('blockquote')).toBeNull()
    fireEvent.click(rewrite.getByRole('button', { name: 'Dismiss' }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    const vault = openChange(/Designed a Redis sliding-window/)
    expect(vault.getByText('Job description requests Redis caching and rate limiting.')).toBeVisible()
    expect(vault.getByText('Redis sliding-window rate limiter', { selector: 'blockquote' })).toBeVisible()
    mocks.getResumeDocument.mockResolvedValueOnce({ document: savedDocument })
    fireEvent.click(vault.getByRole('button', { name: 'Accept into resume' }))
    expect(await vault.findByText('Accepted into Resume Builder')).toBeInTheDocument()

  })
})

