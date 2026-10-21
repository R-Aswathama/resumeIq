import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResponse, EvaluatedSuggestion } from '../types'
import ReportView from './ReportView'

const mocks = vi.hoisted(() => ({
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
  getReportShareLinks: mocks.getReportShareLinks,
  createReportShareLink: mocks.createReportShareLink,
  revokeReportShareLink: mocks.revokeReportShareLink,
  claimTransientReport: mocks.claimTransientReport,
  submitSuggestionFeedback: mocks.submitSuggestionFeedback,
  getResumeDocument: mocks.getResumeDocument,
}))

vi.mock('./charts', () => ({
  CompanyRadar: () => <div>Company radar</div>,
  MatchClimb: () => <div>Match climb</div>,
  ScoreRadar: () => <div>Score radar</div>,
  SkillsCoverage: () => <div>Skills coverage</div>,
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
      status: 'partially_verified', evaluator: 'deterministic', evaluated_count: 2,
      verified_count: 1, needs_review_count: 1, rejected_count: 0, unverified_count: 0,
    },
  },
}

const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')

beforeAll(() => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: mocks.scrollIntoView,
  })
})

afterAll(() => {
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
    expect(screen.getByText('Interview readiness')).toBeInTheDocument()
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
    expect(screen.getByRole('link', { name: 'New analysis' })).toHaveAttribute('href', '/#analyze')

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

  it('keeps referral guidance, learning resources, and interview preparation reachable', () => {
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

    expect(screen.getByText('Not referral-ready yet')).toBeInTheDocument()
    expect(screen.getByText(/Close the remaining role gaps/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))
    expect(screen.getByRole('heading', { name: 'Learning roadmap' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Kubernetes learning resource' })).toHaveAttribute('href', 'https://example.com/kubernetes')
    expect(screen.getByRole('heading', { name: 'What to add to your resume' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Interview prep' }))
    expect(screen.getByRole('heading', { name: 'Interview questions from your resume' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Interview questions from your resume' }))
    expect(screen.getByText('Describe your API design.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))
    expect(screen.getByRole('heading', { name: 'Missing skills' })).toBeInTheDocument()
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

    for (const tab of ['Overview', 'Fit & gaps', 'Improve resume']) {
      fireEvent.click(screen.getByRole('tab', { name: tab }))
      expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Some recommendations need review')
    }
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Review quality checks' }))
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

  it('keeps advice visible with warnings even when evaluation fails before creating suggestion records', () => {
    render(<MemoryRouter><ReportView report={unverifiedReport} readOnly /></MemoryRouter>)

    expect(screen.queryByRole('tab', { name: 'Quality checks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review quality checks' })).not.toBeInTheDocument()
    for (const tab of ['Overview', 'Fit & gaps', 'Improve resume', 'Interview prep']) {
      fireEvent.click(screen.getByRole('tab', { name: tab }))
      expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Recommendations are unverified')
    }
    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()
  })

  it('preserves verification metadata in the resume-editor handoff', async () => {
    mocks.signedIn = true
    const ownedReport = { ...unverifiedReport, id: 'report-1', persisted: true, is_owner: true }
    render(<MemoryRouter><ReportView report={ownedReport} /></MemoryRouter>)
    await waitFor(() => expect(mocks.getReportShareLinks).toHaveBeenCalledWith('report-1'))

    fireEvent.click(screen.getByRole('link', { name: 'Edit and improve resume' }))

    expect(JSON.parse(sessionStorage.getItem('resumeEditor_preloadedGuidance') ?? 'null')).toMatchObject({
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

  it('puts prioritized actions before the scores while retaining all overview charts', () => {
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
    expect(screen.getByText('Score radar')).toBeInTheDocument()
    expect(screen.getAllByText('Skills coverage')).toHaveLength(2)
    expect(screen.getByText('Interview readiness')).toBeInTheDocument()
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
    expect(screen.getByRole('button', { name: 'Add Kubernetes to skills' })).toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('button', { name: 'Review suggested rewrite' }))
    await waitFor(() => expect(screen.getByRole('article', { name: rewriteSuggestion.suggestion.text })).toHaveFocus())
    expect(mocks.submitSuggestionFeedback).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('resumeEditor_preloadedGuidance')).toBeNull()
    if (readOnly || !isOwner) {
      expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument()
      expect(mocks.getReportShareLinks).not.toHaveBeenCalled()
    }
  })

  it('preserves the existing owner editor link without treating review as an edit', async () => {
    mocks.signedIn = true
    render(<MemoryRouter><ReportView report={{ ...priorityReport, id: 'report-1', persisted: true, is_owner: true }} /></MemoryRouter>)
    await waitFor(() => expect(mocks.getReportShareLinks).toHaveBeenCalledWith('report-1'))

    expect(screen.getByRole('link', { name: 'Edit and improve resume' })).toHaveAttribute('href', '/report/report-1/resume')
    fireEvent.click(screen.getByRole('button', { name: 'Review suggested rewrite' }))
    await waitFor(() => expect(screen.getByRole('article', { name: rewriteSuggestion.suggestion.text })).toHaveFocus())
    expect(screen.getByRole('link', { name: 'Edit and improve resume' })).toBeInTheDocument()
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
        requirement_evidence: {
          method: 'lexical_alias_v1', resume_version: 'a'.repeat(64), job_description_version: 'b'.repeat(64),
          resume_truncated: false, job_description_truncated: false, requirements_truncated: false,
          requirements: [{
            id: 'required-k8s', topic: 'Kubernetes', importance: 'required', match_status: 'not_found', resume_evidence: [],
            requirement: { source: 'job_description', passage_id: 'job-1', document_version: 'b'.repeat(64), start: 0, end: 20, line_start: 1, line_end: 1, locator: 'Requirements', text: 'Kubernetes required.' },
          }],
        },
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

    // Bottom callout section
    expect(
      screen.getByRole('heading', {
        name: 'Ready to apply for Backend Engineer at Example Corp?',
      }),
    ).toBeInTheDocument()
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

    // Verify all 4 actions are present
    const editBtn = screen.getByRole('button', { name: /Edit and improve resume/ })
    const coverLetterBtn = screen.getByRole('button', { name: /Write tailored cover letter/ })
    const shareBtn = screen.getByRole('button', { name: /Create share link/ })
    const newAnalysisLink = screen.getByRole('link', { name: /New analysis/ })

    expect(editBtn).toBeInTheDocument()
    expect(coverLetterBtn).toBeInTheDocument()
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
        schema_version: '1',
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

    // Bullet rewrite has Apply to Resume button
    const applyButton = screen.getByRole('button', { name: /Apply to Resume/i })
    expect(applyButton).toBeInTheDocument()

    // Resume additions are rendered as recommendations to consider, without an Apply button
    expect(screen.getByText(/Docker, Kubernetes/i)).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /Apply to Resume/i })).toHaveLength(1)

    // Click apply on bullet rewrite
    fireEvent.click(applyButton)

    // Should display Applied badge
    expect(screen.getByText('Applied')).toBeInTheDocument()

    // Toast should appear with status role
    const toast = screen.getByRole('status')
    expect(toast).toHaveTextContent(/Applied to Experience: Microsoft/i)
    expect(toast).toHaveTextContent(/Led cross-functional team/i)
    expect(within(toast).getByRole('link', { name: /Open in Editor/i })).toHaveAttribute(
      'href',
      '/report/rep-test-apply/resume',
    )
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

    const applyButton = screen.getByRole('button', { name: /Apply to Resume/i })
    expect(applyButton).toBeInTheDocument()

    // Click Apply to Resume
    fireEvent.click(applyButton)

    // Verify on-demand extraction was called
    await waitFor(() => {
      expect(mocks.getResumeDocument).toHaveBeenCalledWith('rep-lazy-apply')
      expect(screen.getByText('Applied')).toBeInTheDocument()
    })

    const toast = screen.getByRole('status')
    expect(toast).toHaveTextContent(/Applied to Experience: Google/i)
    expect(toast).toHaveTextContent(/Architected and operated high-throughput backend/i)
    expect(within(toast).getByRole('link', { name: /Open in Editor/i })).toHaveAttribute(
      'href',
      '/report/rep-lazy-apply/resume',
    )
  })

  it('applies missing skill to resume draft with 1-click and updates badge and toast', async () => {
    const reportWithMissingSkills: AnalysisResponse = {
      ...report,
      id: 'rep-skill-apply',
      is_owner: true,
      structured_resume: {
        schema_version: '1',
        contact: { full_name: 'Test Candidate', links: [] },
        summary: 'Engineer',
        education: [],
        experience: [],
        projects: [],
        achievements: [],
        skills: [{ id: 's-1', label: 'Technical Skills', skills: ['Python'] }],
        section_order: ['summary', 'skills'],
      },
      result: {
        ...report.result,
        missing_skills: ['Docker', 'Professional proficiency in German is not shown'],
      },
    }

    render(
      <MemoryRouter>
        <ReportView report={reportWithMissingSkills} readOnly={false} />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))

    const skillBtn = screen.getByRole('button', { name: 'Add Docker to skills' })
    expect(skillBtn).toBeInTheDocument()

    expect(screen.getByText(/Job requirements to verify:/i)).toBeInTheDocument()
    expect(screen.getByText(/Professional proficiency in German is not shown/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /German/i })).not.toBeInTheDocument()

    fireEvent.click(skillBtn)

    expect(screen.getByText('Docker Added')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Docker to skills' })).not.toBeInTheDocument()

    const toast = screen.getByRole('status')
    expect(toast).toHaveTextContent(/Added "Docker" to Skills/i)
    expect(within(toast).getByRole('link', { name: /Open in Editor/i })).toHaveAttribute(
      'href',
      '/report/rep-skill-apply/resume',
    )

    const stored = JSON.parse(sessionStorage.getItem('resumeEditor_appliedDraft') || '{}')
    expect(stored.document.skills[0].skills).toContain('Docker')
  })

  it('renders missing skills as static pills in read-only mode', () => {
    const readOnlyReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        missing_skills: ['Kubernetes'],
      },
    }
    render(
      <MemoryRouter>
        <ReportView report={readOnlyReport} readOnly={true} />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))
    expect(screen.getByText('✕ Kubernetes')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Kubernetes to skills' })).not.toBeInTheDocument()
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
        <ReportView report={showcaseReport} readOnly isSharedView />
      </MemoryRouter>,
    )

    // Header badge and title
    expect(screen.getByText('Candidate Fit Showcase')).toBeInTheDocument()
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
})

