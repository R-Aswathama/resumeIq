import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AnalysisResult, StructuredResume } from '../../types'
import type { BuiltInEditorTab } from './types'
import ResumeSectionEditor, {
  analyzeBulletLength,
  analyzeSummaryLength,
  applyMarkdownWrap,
  type HighlightTarget,
} from './ResumeSectionEditor'

function baseDocument(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Test User', email: null, links: [] },
    summary: null,
    education: [{ id: 'edu-1', institution: 'Example University', credential: 'B.S.', coursework: [], honors: [], links: [], details: [] }],
    experience: [],
    projects: [{ id: 'proj-1', name: 'Demo', summary: null, links: [], technologies: [], bullets: [] }],
    achievements: [],
    skills: [{ id: 'skill-1', label: 'Languages', skills: [] }],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
  }
}

function Harness({ tab, guidance }: { tab: BuiltInEditorTab; guidance?: AnalysisResult }) {
  const [document, setDocument] = useState<StructuredResume>(baseDocument)
  return <ResumeSectionEditor activeTab={tab} document={document} onChange={setDocument} guidance={guidance ?? null} flexible />
}

describe('ResumeSectionEditor comma-separated fields', () => {
  it('keeps spaces and commas while typing Technologies', () => {
    render(<Harness tab="projects" />)
    const input = screen.getByLabelText('Technologies (comma separated)')

    fireEvent.change(input, { target: { value: 'React ' } })
    expect(input).toHaveValue('React ')

    fireEvent.change(input, { target: { value: 'React, ' } })
    expect(input).toHaveValue('React, ')

    fireEvent.change(input, { target: { value: 'React, Node' } })
    expect(input).toHaveValue('React, Node')
  })

  it('keeps spaces while typing Relevant coursework', () => {
    render(<Harness tab="education" />)
    const input = screen.getByLabelText('Relevant coursework (comma separated)')

    fireEvent.change(input, { target: { value: 'Operating ' } })
    expect(input).toHaveValue('Operating ')

    fireEvent.change(input, { target: { value: 'Operating system' } })
    expect(input).toHaveValue('Operating system')
  })

  it('keeps spaces and commas while typing Skills', () => {
    render(<Harness tab="skills" />)
    const input = screen.getByLabelText('Skills')

    fireEvent.change(input, { target: { value: 'Operating ' } })
    expect(input).toHaveValue('Operating ')

    fireEvent.change(input, { target: { value: 'Operating system, ' } })
    expect(input).toHaveValue('Operating system, ')
  })

  it('keeps uncertain section suggestions visible with a verification warning', () => {
    const guidance: AnalysisResult = {
      resume_score: 70, ats_score: 70, experience_match: 70, overall_match: 70,
      interview_probability: 60, interview_risk: 'Medium', referral_ready: false,
      referral_recommendation: 'Not Yet', referral_reason: 'Check role evidence.',
      strengths: [], missing_skills: [], missing_projects: [], bullet_improvements: [],
      resume_additions: [{ section: 'Skills', add: 'Add Kubernetes only if truthful.', reason: 'The role requests it.' }],
      roadmap: [], interview_questions: [], summary: 'Review the evidence.',
      suggestion_quality: {
        status: 'partially_verified', evaluator: 'deterministic', evaluated_count: 1,
        verified_count: 0, needs_review_count: 1, rejected_count: 0, unverified_count: 0,
      },
    }
    render(<Harness tab="skills" guidance={guidance} />)

    expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Some recommendations need review')
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()
    expect(screen.getByLabelText('Skills')).toBeEnabled()
  })
})

describe('ResumeSectionEditor 1-click in-editor suggestions', () => {
  it('applies bullet improvement rewrite directly in the editor', () => {
    function customDoc(): StructuredResume {
      const doc = baseDocument()
      doc.experience = [
        {
          id: 'exp-1',
          title: 'Software Engineer',
          organization: 'Acme Corp',
          title_bold: false,
          bullets: [{ id: 'b-1', text: 'Worked on database queries and caching.' }],
        },
      ]
      return doc
    }

    function CustomHarness({ guidance }: { guidance: AnalysisResult }) {
      const [document, setDocument] = useState<StructuredResume>(customDoc)
      return <ResumeSectionEditor activeTab="experience" document={document} onChange={setDocument} guidance={guidance} flexible />
    }

    const guidance: AnalysisResult = {
      resume_score: 80, ats_score: 80, experience_match: 80, overall_match: 80,
      interview_probability: 70, interview_risk: 'Low', referral_ready: true,
      referral_recommendation: 'Ready', referral_reason: '',
      strengths: [], missing_skills: [], missing_projects: [],
      bullet_improvements: [
        {
          original: 'Worked on database queries and caching.',
          improved: 'Architected Redis caching layer, decreasing p99 latency by 45%.',
          reason: 'Quantifies performance gains.',
        },
      ],
      resume_additions: [], roadmap: [], interview_questions: [], summary: '',
    }

    render(<CustomHarness guidance={guidance} />)

    expect(screen.getByText('Suggested bullet rewrite')).toBeInTheDocument()
    const applyButton = screen.getByRole('button', { name: /Apply/i })
    fireEvent.click(applyButton)

    // Bullet text in textarea should now be the improved version
    expect(screen.getByDisplayValue('Architected Redis caching layer, decreasing p99 latency by 45%.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Applied/i })).toBeDisabled()
  })

  it('renders additions as guidance recommendations without an apply button', () => {
    function CustomHarness({ guidance }: { guidance: AnalysisResult }) {
      const [document, setDocument] = useState<StructuredResume>(baseDocument)
      return <ResumeSectionEditor activeTab="summary" document={document} onChange={setDocument} guidance={guidance} flexible />
    }

    const guidance: AnalysisResult = {
      resume_score: 80, ats_score: 80, experience_match: 80, overall_match: 80,
      interview_probability: 70, interview_risk: 'Low', referral_ready: true,
      referral_recommendation: 'Ready', referral_reason: '',
      strengths: [], missing_skills: [], missing_projects: [], bullet_improvements: [],
      resume_additions: [
        {
          section: 'Summary',
          add: 'Replace keyword-style summary with a 1-line professional summary.',
          reason: 'Strengthens summary positioning.',
        },
      ],
      roadmap: [], interview_questions: [], summary: '',
    }

    render(<CustomHarness guidance={guidance} />)

    expect(screen.getByText('Replace keyword-style summary with a 1-line professional summary.')).toBeInTheDocument()
    expect(screen.getByText('Strengthens summary positioning.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Apply/i })).not.toBeInTheDocument()
  })

  it('applies clean missing skill by clicking skill chip directly in the editor', () => {
    const guidance: AnalysisResult = {
      resume_score: 80, ats_score: 80, experience_match: 80, overall_match: 80,
      interview_probability: 70, interview_risk: 'Low', referral_ready: true,
      referral_recommendation: 'Ready', referral_reason: '',
      strengths: [], missing_skills: ['Docker'], missing_projects: [], bullet_improvements: [],
      resume_additions: [], roadmap: [], interview_questions: [], summary: '',
    }

    render(<Harness tab="skills" guidance={guidance} />)

    const skillChip = screen.getByRole('button', { name: /Docker/i })
    fireEvent.click(skillChip)

    expect(screen.getByDisplayValue('Docker')).toBeInTheDocument()
    expect(skillChip).toBeDisabled()
  })

  it('renders long observational skills as guidance notes without an add button', () => {
    const guidance: AnalysisResult = {
      resume_score: 80, ats_score: 80, experience_match: 80, overall_match: 80,
      interview_probability: 70, interview_risk: 'Low', referral_ready: true,
      referral_recommendation: 'Ready', referral_reason: '',
      strengths: [],
      missing_skills: [
        'Docker',
        'Language requirement for Belgium: fluency in English plus French or Dutch is not shown on the resume.',
      ],
      missing_projects: [], bullet_improvements: [],
      resume_additions: [], roadmap: [], interview_questions: [], summary: '',
    }

    render(<Harness tab="skills" guidance={guidance} />)

    // Clean skill gets interactive button
    const dockerButton = screen.getByRole('button', { name: /Docker/i })
    expect(dockerButton).toBeInTheDocument()

    // Observational skill is rendered as guidance note, not an add button
    expect(screen.getByText(/Language requirement for Belgium/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Language requirement/i })).not.toBeInTheDocument()
  })
})

describe('ResumeSectionEditor section heading controls', () => {
  function FlexibleHarness({ tab }: { tab: BuiltInEditorTab }) {
    const [document, setDocument] = useState<StructuredResume>(() => ({
      ...baseDocument(),
      section_layout: [
        { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
        { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
        { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
        { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
        { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
        { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
      ],
    }))
    return (
      <>
        <ResumeSectionEditor activeTab={tab} document={document} onChange={setDocument} flexible />
        <pre data-testid="flexible-state">{JSON.stringify(document)}</pre>
      </>
    )
  }

  function getFlexibleState(): StructuredResume {
    return JSON.parse(screen.getByTestId('flexible-state').textContent ?? '{}') as StructuredResume
  }

  it('allows hiding and restoring the summary heading directly from the summary tab', () => {
    render(<FlexibleHarness tab="summary" />)

    expect(screen.getByTestId('section-heading-control-summary')).toBeInTheDocument()
    const headingInput = screen.getByLabelText('Section heading in PDF for Summary')
    expect(headingInput).toHaveValue('Summary')

    const hideButton = screen.getByRole('button', { name: 'Hide heading & line' })
    fireEvent.click(hideButton)

    expect(getFlexibleState().section_layout?.[0].title).toBe('')
    expect(screen.getByText('Heading and divider line are omitted in the finished PDF.')).toBeInTheDocument()

    const restoreButton = screen.getByRole('button', { name: 'Restore heading ("Summary")' })
    fireEvent.click(restoreButton)

    expect(getFlexibleState().section_layout?.[0].title).toBe('Summary')
  })

  it('allows customizing the heading text directly from the tab', () => {
    render(<FlexibleHarness tab="summary" />)

    const headingInput = screen.getByLabelText('Section heading in PDF for Summary')
    fireEvent.change(headingInput, { target: { value: 'Executive Profile' } })

    expect(getFlexibleState().section_layout?.[0].title).toBe('Executive Profile')
  })

  it('allows renaming and resetting section heading from experience tab', () => {
    render(<FlexibleHarness tab="experience" />)

    expect(screen.getByTestId('section-heading-control-experience')).toBeInTheDocument()
    const headingInput = screen.getByLabelText('Section heading in PDF for Experience')
    expect(headingInput).toHaveValue('Experience')

    expect(screen.getByRole('heading', { name: 'Experience' })).toBeInTheDocument()

    fireEvent.change(headingInput, { target: { value: 'Work History' } })
    expect(getFlexibleState().section_layout?.[1].title).toBe('Work History')
    expect(screen.getByRole('heading', { name: 'Work History' })).toBeInTheDocument()

    const resetButton = screen.getByRole('button', { name: 'Reset to default ("Experience")' })
    fireEvent.click(resetButton)
    expect(getFlexibleState().section_layout?.[1].title).toBe('Experience')
    expect(screen.getByRole('heading', { name: 'Experience' })).toBeInTheDocument()
  })
})

describe('ResumeSectionEditor bullet polish', () => {
  it('renders visual bullet marker, helper guidance, and XYZ formula placeholder for experience bullets', () => {
    function ExperienceHarness() {
      const [document, setDocument] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        experience: [
          {
            id: 'exp-1',
            organization: 'Acme Corp',
            title: 'Software Engineer',
            title_bold: false,
            bullets: [{ id: 'b-1', text: '' }],
          },
        ],
      }))
      return <ResumeSectionEditor activeTab="experience" document={document} onChange={setDocument} flexible />
    }

    render(<ExperienceHarness />)

    expect(screen.getByText('(XYZ formula: Accomplished [X], measured by [Y], by doing [Z])')).toBeInTheDocument()
    const marker = screen.getByTestId('bullet-marker')
    expect(marker).toBeInTheDocument()

    const bulletTextarea = screen.getByLabelText('Experience bullets 1')
    expect(bulletTextarea).toHaveAttribute('placeholder', 'Accomplished [X] as measured by [Y], by doing [Z]...')
  })

  it('renders academic placeholder for education details bullets', () => {
    render(<Harness tab="education" />)

    const addBulletButton = screen.getByRole('button', { name: /Add bullet/i })
    fireEvent.click(addBulletButton)

    const bulletTextarea = screen.getByLabelText('Education details 1')
    expect(bulletTextarea).toHaveAttribute('placeholder', 'Relevant coursework, academic honor, or key thesis milestone...')
    expect(screen.getByText('(Academic achievements, coursework, honors, or thesis milestones)')).toBeInTheDocument()
  })

  it('collapses and expands entries individually, supports Collapse all / Expand all, and auto-expands on canvas highlight', () => {
    function MultiEntryHarness() {
      const [document, setDocument] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        experience: [
          {
            id: 'exp-1',
            organization: 'Acme Cloud',
            title: 'Staff Engineer',
            start_date: '2022',
            end_date: 'Present',
            bullets: [{ id: 'b-1', text: 'Reduced p95 latency by 42%.' }],
          },
          {
            id: 'exp-2',
            organization: 'Northstar Labs',
            title: 'Backend Engineer',
            start_date: '2020',
            end_date: '2022',
            bullets: [{ id: 'b-2', text: 'Built real-time billing pipeline.' }],
          },
        ],
      }))
      const [highlight, setHighlight] = useState<HighlightTarget | null>(null)
      return (
        <>
          <button type="button" onClick={() => setHighlight({ section: 'experience', bulletId: 'b-2', focusField: true, tone: 'edit', nonce: 1 })}>
            Jump to Northstar bullet
          </button>
          <ResumeSectionEditor
            activeTab="experience"
            document={document}
            onChange={setDocument}
            highlightTarget={highlight}
            flexible
          />
        </>
      )
    }

    render(<MultiEntryHarness />)

    // Summary metadata renders inside each collapsible entry header
    expect(screen.getByText('Staff Engineer · 2022 - Present · 1 bullet')).toBeInTheDocument()
    const toggleAll = screen.getByRole('button', { name: 'Collapse all' })
    expect(toggleAll).toHaveAttribute('aria-expanded', 'true')

    const acmeToggle = () => within(screen.getByRole('heading', { name: /Acme Cloud/ })).getByRole('button')
    const northstarToggle = () => within(screen.getByRole('heading', { name: /Northstar Labs/ })).getByRole('button')

    // Collapse all entries cleanly
    fireEvent.click(toggleAll)
    expect(screen.getByRole('button', { name: 'Expand all' })).toHaveAttribute('aria-expanded', 'false')
    expect(acmeToggle()).toHaveAttribute('aria-expanded', 'false')
    expect(northstarToggle()).toHaveAttribute('aria-expanded', 'false')
    // Collapsed entry body uses className="hidden" so Tailwind display:grid never overrides hidden="until-found"
    const acmeBodyId = acmeToggle().getAttribute('aria-controls')!
    expect(document.getElementById(acmeBodyId)).toHaveClass('hidden')
    expect(document.getElementById(acmeBodyId)).not.toHaveClass('grid')

    // Jumping to a bullet from the interactive canvas auto-expands its owning entry
    fireEvent.click(screen.getByRole('button', { name: 'Jump to Northstar bullet' }))
    expect(northstarToggle()).toHaveAttribute('aria-expanded', 'true')
    expect(acmeToggle()).toHaveAttribute('aria-expanded', 'false')

    // User can still collapse a highlighted entry immediately on click
    fireEvent.click(northstarToggle())
    expect(northstarToggle()).toHaveAttribute('aria-expanded', 'false')

    // Expanding all opens every item again
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(acmeToggle()).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(acmeBodyId)).toHaveClass('grid')
    expect(document.getElementById(acmeBodyId)).not.toHaveClass('hidden')
  })

  it('analyzes bullet line length and shows quiet cues on focus or 3-line overflow', () => {
    expect(analyzeBulletLength('')).toBeNull()
    expect(analyzeBulletLength('Too short')).toBeNull()
    expect(analyzeBulletLength('Cut p95 API latency by 42% using tiered Redis caching.')).toEqual({
      lines: 0.6,
      label: '~1 line',
      tone: 'good',
    })
    const twoLine = 'Led migration of 18 core microservices from monolithic deployment to regional Kubernetes clusters, improving availability to 99.98% across three continents.'
    expect(analyzeBulletLength(twoLine)?.tone).toBe('neutral')
    const orphanThirdLine = `${twoLine} Saved $180k annually in compute spend.`
    expect(analyzeBulletLength(orphanThirdLine)?.tone).toBe('warn')
    expect(analyzeBulletLength(orphanThirdLine)?.label).toContain('trim ~')

    function BulletHintHarness() {
      const [document, setDocument] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        experience: [
          {
            id: 'exp-1',
            organization: 'Acme Cloud',
            title: 'Engineer',
            bullets: [
              { id: 'b-short', text: 'Cut p95 API latency by 42% using tiered Redis caching.' },
              { id: 'b-long', text: orphanThirdLine },
            ],
          },
        ],
      }))
      return <ResumeSectionEditor activeTab="experience" document={document} onChange={setDocument} />
    }

    render(<BulletHintHarness />)
    // Normal bullet stays quiet until focused; overflowing bullet warns proactively
    expect(screen.queryByTestId('bullet-length-hint-b-short')).not.toBeInTheDocument()
    expect(screen.getByTestId('bullet-length-hint-b-long')).toHaveTextContent('trim ~')

    fireEvent.focus(screen.getByLabelText('Experience bullets 1'))
    expect(screen.getByTestId('bullet-length-hint-b-short')).toHaveTextContent('~1 line')
  })

  it('wraps and toggles bold and italic formatting via toolbar buttons and Cmd/Ctrl+B / Cmd/Ctrl+I shortcuts', () => {
    expect(applyMarkdownWrap('Reduced latency by 42%', 19, 22, '**')).toEqual({
      text: 'Reduced latency by **42%**',
      selectionStart: 21,
      selectionEnd: 24,
    })
    // Toggles off when selection is already wrapped
    expect(applyMarkdownWrap('Reduced latency by **42%**', 21, 24, '**')).toEqual({
      text: 'Reduced latency by 42%',
      selectionStart: 19,
      selectionEnd: 22,
    })

    function FormatHarness() {
      const [document, setDocument] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        experience: [
          {
            id: 'exp-1',
            organization: 'Acme Cloud',
            title: 'Engineer',
            bullets: [{ id: 'b-1', text: 'Reduced latency by 42%' }],
          },
        ],
      }))
      return <ResumeSectionEditor activeTab="experience" document={document} onChange={setDocument} />
    }

    render(<FormatHarness />)

    const textarea = screen.getByLabelText('Experience bullets 1') as HTMLTextAreaElement
    fireEvent.focus(textarea)
    textarea.setSelectionRange(19, 22)

    fireEvent.click(screen.getByRole('button', { name: 'Bold Experience bullets' }))
    expect(textarea).toHaveValue('Reduced latency by **42%**')

    // Ctrl+I wraps current selection in italic
    textarea.setSelectionRange(0, 7)
    fireEvent.keyDown(textarea, { key: 'i', ctrlKey: true })
    expect(textarea).toHaveValue('*Reduced* latency by **42%**')
  })

  it('renders interactive removable skill chips and formats achievement entries with bold/italic and length hints', () => {
    function SkillsAndAchievementsHarness() {
      const [tab, setTab] = useState<BuiltInEditorTab>('skills')
      const [document, setDocument] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        skills: [{ id: 'skill-1', label: 'Languages', skills: ['Python', 'TypeScript', 'Rust'] }],
        achievements: [{ id: 'ach-1', text: 'Won first place at the 2026 national cloud systems hackathon.' }],
      }))
      return (
        <>
          <button type="button" onClick={() => setTab('achievements')}>Switch to achievements</button>
          <ResumeSectionEditor activeTab={tab} document={document} onChange={setDocument} flexible />
        </>
      )
    }

    render(<SkillsAndAchievementsHarness />)

    // Removable skill chips appear below the Skills input
    expect(screen.getByTestId('skill-chip-list')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove TypeScript' }))
    expect(screen.getByLabelText('Skills')).toHaveValue('Python, Rust')

    // Switch to achievements and verify bullet marker, bold toolbar, and length cue
    fireEvent.click(screen.getByRole('button', { name: 'Switch to achievements' }))
    const achInput = screen.getByLabelText('Achievement 1') as HTMLTextAreaElement
    fireEvent.focus(achInput)
    expect(screen.getByTestId('bullet-length-hint-ach-1')).toHaveTextContent('~1 line')

    achInput.setSelectionRange(4, 15)
    fireEvent.click(screen.getByRole('button', { name: 'Bold Achievements' }))
    expect(achInput).toHaveValue('Won **first place** at the 2026 national cloud systems hackathon.')
  })

  it('collapses and expands single and multi-item entries across Education, Experience, Projects, Skills, and Achievements', () => {
    function AllSectionsHarness() {
      const [tab, setTab] = useState<BuiltInEditorTab>('education')
      const [doc, setDoc] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        education: [{ id: 'edu-1', institution: 'IIIT Lucknow', credential: 'B.Tech CS', details: [] }],
        experience: [{ id: 'exp-1', organization: 'Acme Corp', title: 'Engineer', bullets: [] }],
        projects: [{ id: 'proj-1', name: 'ResumeIQ', summary: 'AI resume studio', links: [], technologies: [], bullets: [] }],
        skills: [{ id: 'skill-1', label: 'Languages', skills: ['Python'] }],
        achievements: [{ id: 'ach-1', text: 'Hackathon winner' }],
      }))
      return (
        <>
          <div>
            {(['education', 'experience', 'projects', 'skills', 'achievements'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)}>
                Tab {t}
              </button>
            ))}
          </div>
          <ResumeSectionEditor activeTab={tab} document={doc} onChange={setDoc} flexible />
        </>
      )
    }

    render(<AllSectionsHarness />)

    // 1. Education (single item): header button + Collapse all both hide body
    const eduToggle = () => within(screen.getByRole('heading', { name: /IIIT Lucknow/ })).getByRole('button')
    const eduBodyId = eduToggle().getAttribute('aria-controls')!
    expect(document.getElementById(eduBodyId)).toHaveClass('grid')
    fireEvent.click(eduToggle())
    expect(eduToggle()).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById(eduBodyId)).toHaveClass('hidden')
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(eduToggle()).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(eduBodyId)).toHaveClass('grid')

    // 2. Experience
    fireEvent.click(screen.getByRole('button', { name: 'Tab experience' }))
    const expToggle = () => within(screen.getByRole('heading', { name: /Acme Corp/ })).getByRole('button')
    const expBodyId = expToggle().getAttribute('aria-controls')!
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(expToggle()).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById(expBodyId)).toHaveClass('hidden')

    // 3. Projects
    fireEvent.click(screen.getByRole('button', { name: 'Tab projects' }))
    const projToggle = () => within(screen.getByRole('heading', { name: /ResumeIQ/ })).getByRole('button')
    const projBodyId = projToggle().getAttribute('aria-controls')!
    fireEvent.click(projToggle())
    expect(projToggle()).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById(projBodyId)).toHaveClass('hidden')

    // 4. Skills
    fireEvent.click(screen.getByRole('button', { name: 'Tab skills' }))
    expect(screen.getByDisplayValue('Languages')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(screen.queryByDisplayValue('Languages')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(screen.getByDisplayValue('Languages')).toBeInTheDocument()

    // 5. Achievements
    fireEvent.click(screen.getByRole('button', { name: 'Tab achievements' }))
    expect(screen.getByDisplayValue('Hackathon winner')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(screen.queryByDisplayValue('Hackathon winner')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(screen.getByDisplayValue('Hackathon winner')).toBeInTheDocument()
  })

  it('adds 1-click contact link presets (LinkedIn, GitHub, Portfolio) and shows live summary word/line length cues', () => {
    expect(analyzeSummaryLength('')).toBeNull()
    expect(analyzeSummaryLength('Short summary text')?.tone).toBe('neutral')
    const idealSummary =
      'Staff Software Engineer with 7 years of experience building low-latency distributed systems, Kubernetes infrastructure, and real-time analytics pipelines across multi-region cloud environments.'
    expect(analyzeSummaryLength(idealSummary)?.tone).toBe('good')

    function ContactAndSummaryHarness() {
      const [tab, setTab] = useState<BuiltInEditorTab>('contact')
      const [doc, setDoc] = useState<StructuredResume>(baseDocument)
      return (
        <>
          <button type="button" onClick={() => setTab('summary')}>
            Switch to summary
          </button>
          <ResumeSectionEditor activeTab={tab} document={doc} onChange={setDoc} flexible />
        </>
      )
    }

    render(<ContactAndSummaryHarness />)

    // Quick-add LinkedIn link preset populates label and hides the LinkedIn preset button
    const linkedinBtn = screen.getByRole('button', { name: 'Add LinkedIn link' })
    fireEvent.click(linkedinBtn)
    expect(screen.getByDisplayValue('LinkedIn')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add LinkedIn link' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add GitHub link' })).toBeInTheDocument()

    // Switch to Summary tab and verify live word/line counter
    fireEvent.click(screen.getByRole('button', { name: 'Switch to summary' }))
    const summaryInput = screen.getByLabelText('Professional summary')
    fireEvent.change(summaryInput, { target: { value: idealSummary } })
    expect(screen.getByTestId('summary-length-hint')).toHaveTextContent('Ideal length (2 to 3 lines)')
  })

  it('supports 1-click Present end-date toggle, Cmd/Ctrl+Enter new bullet insertion, project link and skill category presets, and empty-section starter cards', () => {
    function UxHarness() {
      const [tab, setTab] = useState<BuiltInEditorTab>('experience')
      const [doc, setDoc] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        experience: [],
        projects: [{ id: 'proj-1', name: 'ResumeIQ', summary: null, links: [], technologies: [], bullets: [] }],
        skills: [{ id: 'skill-1', label: '', skills: [] }],
      }))
      return (
        <>
          <button type="button" onClick={() => setTab('projects')}>Go projects</button>
          <button type="button" onClick={() => setTab('skills')}>Go skills</button>
          <ResumeSectionEditor activeTab={tab} document={doc} onChange={setDoc} flexible />
        </>
      )
    }

    render(<UxHarness />)

    // 4. Empty-section starter card when Experience has 0 entries
    expect(screen.getByTestId('empty-section-experience')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Add experience \(first item\)/i }))
    expect(screen.queryByTestId('empty-section-experience')).not.toBeInTheDocument()

    // 1. 1-click Present button sets and clears End date
    const presentBtn = screen.getByRole('button', { name: 'Present' })
    expect(presentBtn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(presentBtn)
    expect(presentBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('End date')).toHaveValue('Present')
    fireEvent.click(presentBtn)
    expect(screen.getByLabelText('End date')).toHaveValue('')

    // 2. Cmd/Ctrl+Enter inside a bullet inserts a new bullet below it
    fireEvent.click(screen.getByRole('button', { name: /Add bullet/i }))
    const firstBullet = screen.getByLabelText('Experience bullets 1')
    fireEvent.change(firstBullet, { target: { value: 'First accomplishment' } })
    fireEvent.keyDown(firstBullet, { key: 'Enter', ctrlKey: true })
    expect(screen.getByLabelText('Experience bullets 2')).toBeInTheDocument()

    // 3a. Project link presets (+ GitHub, + Live Demo)
    fireEvent.click(screen.getByRole('button', { name: 'Go projects' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add GitHub project link' }))
    expect(screen.getByDisplayValue('GitHub')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add GitHub project link' })).not.toBeInTheDocument()

    // 3b. Skill category presets when category label is empty
    fireEvent.click(screen.getByRole('button', { name: 'Go skills' }))
    expect(screen.getByTestId('skill-category-presets-1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Set skill category to Cloud & DevOps' }))
    expect(screen.getByLabelText('Skill category')).toHaveValue('Cloud & DevOps')
    expect(screen.queryByTestId('skill-category-presets-1')).not.toBeInTheDocument()
  })

  it('constrains project entry cards to grid-cols-1 with min-w-0 so long project titles cannot overflow the card', () => {
    const doc: StructuredResume = {
      ...baseDocument(),
      projects: [
        {
          id: 'proj-long',
          name: 'System Design Simulator: Distributed Systems Architecture Builder & Latency Simulator',
          summary: null,
          links: [],
          technologies: ['TypeScript', 'React 18', 'Zustand'],
          bullets: [],
        },
      ],
    }

    const { container } = render(
      <ResumeSectionEditor activeTab="projects" document={doc} onChange={() => {}} flexible />,
    )

    const card = container.querySelector('[data-entry-id="proj-long"]')
    expect(card).toHaveClass('grid', 'grid-cols-1', 'min-w-0')
    const headerRow = card?.firstElementChild
    expect(headerRow).toHaveClass('flex', 'min-w-0')
    const body = card?.children[1]
    expect(body).toHaveClass('grid', 'grid-cols-1', 'min-w-0')
  })

  it('shows instant bullet coach tips with 1-click AI fix and 1-click Save to Career Vault', async () => {
    const onRewriteBullet = vi.fn().mockResolvedValue({
      original: 'Worked on backend query caching for user traffic.',
      improved: 'Architected Redis query caching, cutting p99 latency by 45% across 2M daily queries.',
      reason: 'Replaced weak opener and added verified Vault metrics.',
      vault_excerpt: 'Cut p99 latency by 45% across 2M daily queries.',
      metrics_added: ['45%', '2M'],
      used_vault: true,
    })
    const onSaveBulletToVault = vi.fn().mockResolvedValue(true)

    function CoachAndVaultHarness() {
      const [doc, setDoc] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        experience: [
          {
            id: 'exp-1',
            organization: 'Acme Cloud',
            title: 'Backend Engineer',
            bullets: [
              { id: 'b-weak', text: 'Worked on backend query caching for user traffic.' },
              { id: 'b-metric', text: 'Reduced deployment duration by 50% across 14 microservices.' },
            ],
          },
        ],
      }))
      return (
        <ResumeSectionEditor
          activeTab="experience"
          document={doc}
          onChange={setDoc}
          onRewriteBullet={onRewriteBullet}
          onSaveBulletToVault={onSaveBulletToVault}
          vaultRawContent=""
        />
      )
    }

    render(<CoachAndVaultHarness />)

    // Weak opener warns proactively with a 1-click Sharpen with AI trigger
    const coachEl = screen.getByTestId('bullet-coach-b-weak')
    expect(coachEl).toHaveTextContent(/Weak opener/i)
    fireEvent.click(within(coachEl).getByRole('button', { name: 'Sharpen with AI' }))

    expect(onRewriteBullet).toHaveBeenCalledWith(
      expect.objectContaining({
        bulletText: 'Worked on backend query caching for user traffic.',
        action: 'sharpen',
      }),
    )
    expect(await screen.findByText(/Architected Redis query caching/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply rewrite' }))
    expect(screen.getByLabelText('Experience bullets 1')).toHaveValue(
      'Architected Redis query caching, cutting p99 latency by 45% across 2M daily queries.',
    )

    // 1-click Save to Career Vault button on bullet 2
    fireEvent.click(screen.getByRole('button', { name: 'Save Experience bullets 2 to Career Vault' }))
    expect(onSaveBulletToVault).toHaveBeenCalledWith({
      bullet: 'Reduced deployment duration by 50% across 14 microservices.',
      section: 'experience',
      entry_title: 'Acme Cloud',
    })
  })

  it('organizes skills inline with AI and adds verified Career Vault skills in 1 click', async () => {
    const onSuggestSkills = vi.fn().mockResolvedValue({
      suggested_groups: [
        { label: 'Languages', skills: ['Python', 'TypeScript'] },
        { label: 'Cloud & DevOps', skills: ['Docker'] },
      ],
      vault_skills: [
        {
          skill: 'Redis',
          category: 'Databases & Data',
          source: 'vault',
          jd_match: true,
          evidence: 'Built Redis caching layer cutting p99 latency by 45%.',
        },
      ],
      used_vault: true,
      summary: 'Organized skills into 2 clean categories. Found 1 verified skill in your Career Vault.',
    })

    function SkillsAiHarness() {
      const [doc, setDoc] = useState<StructuredResume>(() => ({
        ...baseDocument(),
        skills: [{ id: 's-1', label: 'Misc', skills: ['Python', 'TypeScript', 'Docker'] }],
      }))
      return (
        <ResumeSectionEditor
          activeTab="skills"
          document={doc}
          onChange={setDoc}
          onSuggestSkills={onSuggestSkills}
        />
      )
    }

    render(<SkillsAiHarness />)

    fireEvent.click(screen.getByRole('button', { name: 'Organize & suggest with AI' }))
    const organizer = await screen.findByRole('region', { name: 'AI skills organizer' })
    expect(within(organizer).getByText('Grounded in Vault')).toBeInTheDocument()

    // Click verified Vault skill chip -> creates Databases & Data group with Redis
    fireEvent.click(within(organizer).getByRole('button', { name: /Redis/i }))
    expect(screen.getByDisplayValue('Databases & Data')).toBeInTheDocument()

    // Apply organized groups -> groups cleanly organized while keeping newly added Redis
    fireEvent.click(within(organizer).getByRole('button', { name: 'Apply organized groups' }))
    expect(screen.getByDisplayValue('Languages')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Cloud & DevOps')).toBeInTheDocument()
  })

  it('scrolls to, focuses, and highlights newly added bullets, avoids stacking empty duplicates, and shows bottom Add another bullet button', () => {
    const scrollIntoViewSpy = vi.fn()
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = scrollIntoViewSpy

    try {
      function ProjectBulletsHarness() {
        const [doc, setDoc] = useState<StructuredResume>(() => ({
          ...baseDocument(),
          projects: [
            {
              id: 'proj-1',
              name: 'Agent Memory',
              summary: null,
              links: [],
              technologies: ['Python'],
              bullets: [
                { id: 'b-1', text: 'Designed shared memory architecture.' },
                { id: 'b-2', text: 'Implemented RAG retrieval workflow.' },
              ],
            },
          ],
        }))
        return <ResumeSectionEditor activeTab="projects" document={doc} onChange={setDoc} flexible />
      }

      render(<ProjectBulletsHarness />)

      // Bottom "Add another bullet" button appears when there are 2+ bullets
      const bottomAddButton = screen.getByRole('button', { name: 'Add another bullet' })
      expect(bottomAddButton).toBeInTheDocument()

      // Clicking top "+ Add bullet" appends bullet 3, scrolls into view, focuses, and highlights it
      fireEvent.click(screen.getByRole('button', { name: 'Add bullet' }))
      const thirdBullet = screen.getByLabelText('Project bullets 3')
      expect(thirdBullet).toHaveFocus()
      expect(thirdBullet.closest('[data-bullet-id]')).toHaveAttribute('data-highlighted', 'true')
      expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })

      // Clicking again while the last bullet is still blank focuses & reveals it instead of creating a 4th empty box
      scrollIntoViewSpy.mockClear()
      fireEvent.click(bottomAddButton)
      expect(screen.queryByLabelText('Project bullets 4')).not.toBeInTheDocument()
      expect(thirdBullet).toHaveFocus()
      expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })

      // Once bullet 3 has text, clicking bottom button appends and focuses bullet 4
      fireEvent.change(thirdBullet, { target: { value: 'Reduced latency by 35%.' } })
      fireEvent.click(bottomAddButton)
      const fourthBullet = screen.getByLabelText('Project bullets 4')
      expect(fourthBullet).toHaveFocus()
      expect(fourthBullet.closest('[data-bullet-id]')).toHaveAttribute('data-highlighted', 'true')
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView
    }
  })
})

