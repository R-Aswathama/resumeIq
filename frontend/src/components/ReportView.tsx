import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { AnalysisResponse, InterviewQuestion } from '../types'
import { Pill, ScoreRing, Section, Stat, dimensionTone, scoreTone } from './ui'
import { CompanyRadar, MatchClimb, ReadinessGauge, ScoreRadar, SkillsCoverage } from './charts'
import ReportNavigator, { type ReportNavItem } from './ReportNavigator'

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
    wrap: 'border-brand-200 bg-brand-50',
    label: 'text-brand-700',
    icon: '⬆️',
    title: 'You exceed this role’s level',
  },
  underqualified: {
    wrap: 'border-amber-200 bg-amber-50',
    label: 'text-amber-700',
    icon: '⚠️',
    title: 'This role is a stretch',
  },
  'right-leveled': {
    wrap: 'border-emerald-200 bg-emerald-50',
    label: 'text-emerald-700',
    icon: '✓',
    title: 'Well-matched to this level',
  },
}

const CATEGORY_ORDER = ['Coding', 'System Design', 'Behavioral', 'Project Deep-Dive']

function groupByCategory(questions: InterviewQuestion[]): [string, InterviewQuestion[]][] {
  const groups: Record<string, InterviewQuestion[]> = {}
  for (const q of questions) {
    ;(groups[q.category] ||= []).push(q)
  }
  return Object.entries(groups).sort(
    (a, b) => (CATEGORY_ORDER.indexOf(a[0]) + 100) - (CATEGORY_ORDER.indexOf(b[0]) + 100),
  )
}

export default function ReportView({ report }: { report: AnalysisResponse }) {
  const { result } = report
  const [copied, setCopied] = useState(false)

  const riskTone = RISK_TONE[result.interview_risk.toLowerCase()] ?? 'amber'
  const referralTone = result.referral_ready ? 'emerald' : 'amber'
  const projected = Math.min(
    99,
    result.overall_match + result.roadmap.reduce((sum, r) => sum + r.match_gain, 0),
  )
  const hasResumeImprovements =
    (result.resume_additions?.length ?? 0) > 0 ||
    result.bullet_improvements.length > 0 ||
    result.missing_projects.length > 0
  const navigationItems: ReportNavItem[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'snapshot', label: 'Readiness snapshot' },
    { id: 'skills', label: 'Skills & gaps' },
    ...(result.company_scoring ? [{ id: 'company-fit', label: `${result.company_scoring.company} fit` }] : []),
    ...(result.interview_prep ? [{ id: 'interview-prep', label: 'Interview preparation' }] : []),
    ...(result.roadmap.length > 0 ? [{ id: 'learning-roadmap', label: 'Learning roadmap' }] : []),
    ...(hasResumeImprovements ? [{ id: 'resume-improvements', label: 'Resume improvements' }] : []),
    ...(result.interview_questions.length > 0 ? [{ id: 'interview-questions', label: 'Interview questions' }] : []),
  ]

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {result.candidate_name ? `${result.candidate_name}'s ` : ''}Readiness Report
          </h1>
          <p className="text-sm text-slate-500">
            {result.target_role || 'Target role'}
            {result.target_company ? ` · ${result.target_company}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={copyLink} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" title="Shareable link works for 24 hours after the analysis">
            {copied ? '✓ Copied — expires in 24h' : 'Copy share link'}
          </button>
          <Link to="/" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            New analysis
          </Link>
        </div>
      </div>

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <ReportNavigator items={navigationItems} />
        <div className="grid min-w-0 gap-6">
          <div id="overview" className="scroll-mt-24 grid gap-6">
            {/* Level fit */}
            {result.level_fit && LEVEL_FIT_META[result.level_fit.toLowerCase()] && (
              <div className={`flex items-start gap-3 rounded-2xl border p-4 ${LEVEL_FIT_META[result.level_fit.toLowerCase()].wrap}`}>
                <span className="mt-0.5 text-lg">{LEVEL_FIT_META[result.level_fit.toLowerCase()].icon}</span>
                <div>
                  <div className={`text-sm font-semibold ${LEVEL_FIT_META[result.level_fit.toLowerCase()].label}`}>
                    {LEVEL_FIT_META[result.level_fit.toLowerCase()].title} · {result.level_fit}
                  </div>
                  {result.level_fit_note && <p className="mt-0.5 text-sm text-slate-600">{result.level_fit_note}</p>}
                </div>
              </div>
            )}

            {/* Hero: overall match + referral + summary */}
            <div className="card grid items-center gap-6 p-6 md:grid-cols-[auto_1fr]">
              <div className="flex flex-col items-center">
                <ScoreRing value={result.overall_match} size={148} />
                <div className="mt-2 text-sm font-medium text-slate-600">Overall match</div>
              </div>
              <div className="grid gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={referralTone}>{result.referral_ready ? '✓ Referral ready' : 'Not referral-ready yet'}</Pill>
                  <Pill tone={referralTone}>{result.referral_recommendation}</Pill>
                  <Pill tone={riskTone}>Interview risk: {result.interview_risk}</Pill>
                  <Pill tone={scoreTone(result.interview_probability)}>{result.interview_probability}% interview chance</Pill>
                </div>
                <p className="text-slate-700">{result.summary}</p>
                <p className="text-sm text-slate-500">
                  <span className="font-medium text-slate-700">Referral rationale:</span> {result.referral_reason}
                </p>
              </div>
            </div>

            {/* Score grid */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="Resume score" value={result.resume_score} />
              <Stat label="ATS score" value={result.ats_score} />
              <Stat label="Experience match" value={result.experience_match} />
              <Stat label="Interview probability" value={result.interview_probability} />
            </div>
          </div>

          {/* Visual snapshot */}
          <div id="snapshot" className="scroll-mt-24 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Section title="Profile at a glance" subtitle="Your shape across five signals">
              <ScoreRadar result={result} />
            </Section>
            <Section title="Interview readiness" subtitle="Estimated chance of an interview">
              <ReadinessGauge value={result.interview_probability} label={`${result.interview_risk} risk`} />
            </Section>
            <Section title="Skills coverage" subtitle="Matched vs missing">
              <SkillsCoverage matched={result.strengths.length} missing={result.missing_skills.length} />
            </Section>
          </div>

          {/* Strengths + missing */}
          <div id="skills" className="scroll-mt-24 grid gap-6 md:grid-cols-2">
        <Section title="Strengths" subtitle="Skills that match the job description">
          <div className="flex flex-wrap gap-2">
            {result.strengths.length ? (
              result.strengths.map((s) => (
                <Pill key={s} tone="emerald">
                  ✓ {s}
                </Pill>
              ))
            ) : (
              <p className="text-sm text-slate-500">No strong matches detected yet.</p>
            )}
          </div>
        </Section>
        <Section title="Missing skills" subtitle="Gaps to close before applying">
          <div className="flex flex-wrap gap-2">
            {result.missing_skills.length ? (
              result.missing_skills.map((s) => (
                <Pill key={s} tone="rose">
                  ✕ {s}
                </Pill>
              ))
            ) : (
              <p className="text-sm text-slate-500">No critical gaps — nice work.</p>
            )}
          </div>
        </Section>
      </div>

          {/* Company scoring */}
          {result.company_scoring && (
            <div id="company-fit" className="scroll-mt-24">
              <Section
          title={`${result.company_scoring.company} fit`}
          subtitle="Company-specific evaluation"
          right={<Pill tone={scoreTone(result.company_scoring.fit_score)}>{result.company_scoring.fit_score}% fit</Pill>}
        >
          <CompanyRadar dimensions={result.company_scoring.dimensions} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {result.company_scoring.dimensions.map((d) => (
              <div key={d.name} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-800">{d.name}</span>
                  <Pill tone={dimensionTone(d.score)}>{d.score}</Pill>
                </div>
                {d.note && <p className="mt-2 text-xs text-slate-500">{d.note}</p>}
              </div>
            ))}
          </div>
          {result.company_scoring.notes.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-slate-500">
              {result.company_scoring.notes.map((n, i) => (
                <li key={i}>• {n}</li>
              ))}
            </ul>
          )}
              </Section>
            </div>
          )}

          {/* Interview prep briefing */}
          {result.interview_prep && (
            <div id="interview-prep" className="scroll-mt-24">
              <Section
          title="Prepare for this interview"
          subtitle="Research the role & company, then focus your practice where it counts"
        >
          <div className="grid gap-5">
            {(result.interview_prep.company_overview || result.interview_prep.role_overview) && (
              <div className="grid gap-3 md:grid-cols-2">
                {result.interview_prep.company_overview && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand-600">🏢 About the company</div>
                    <p className="text-sm text-slate-600">{result.interview_prep.company_overview}</p>
                  </div>
                )}
                {result.interview_prep.role_overview && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand-600">🎯 About the role</div>
                    <p className="text-sm text-slate-600">{result.interview_prep.role_overview}</p>
                  </div>
                )}
              </div>
            )}

            {result.interview_prep.focus_topics.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-800">What to focus on most</h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {result.interview_prep.focus_topics.map((t, i) => (
                    <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">{t.topic}</span>
                        <Pill tone={PRIORITY_TONE[t.priority.toLowerCase()] ?? 'slate'}>{t.priority}</Pill>
                      </div>
                      <p className="mt-2 text-sm text-slate-500">{t.why}</p>
                      <p className="mt-2 text-sm text-slate-600">
                        <span className="font-medium text-emerald-600">▸ Practice:</span> {t.practice}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-5 md:grid-cols-2">
              {result.interview_prep.practice_plan.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">Your practice plan</h3>
                  <ol className="grid gap-2">
                    {result.interview_prep.practice_plan.map((step, i) => (
                      <li key={i} className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                        <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {result.interview_prep.company_talking_points.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">Know this about the company</h3>
                  <ul className="grid gap-2">
                    {result.interview_prep.company_talking_points.map((p, i) => (
                      <li key={i} className="flex gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                        <span className="flex-none text-brand-600">💡</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
              </Section>
            </div>
          )}

          {/* Roadmap */}
          {result.roadmap.length > 0 && (
            <div id="learning-roadmap" className="scroll-mt-24">
              <Section
          title="Learning roadmap"
          subtitle="Close these gaps to raise your match"
          right={
            <div className="text-right">
              <div className="text-xs text-slate-500">Projected match</div>
              <div className="text-xl font-bold text-emerald-600">{projected}%</div>
            </div>
          }
        >
          <div className="mb-4">
            <MatchClimb current={result.overall_match} roadmap={result.roadmap} projected={projected} />
          </div>
          <div className="grid gap-3">
            {result.roadmap.map((item) => (
              <div key={item.skill} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900">{item.skill}</span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">+{item.match_gain}%</span>
                  </div>
                  <div className="mt-1 text-sm text-slate-500">
                    {item.resource_url ? (
                      <a href={item.resource_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                        {item.resource}
                      </a>
                    ) : (
                      item.resource
                    )}
                    {item.provider ? ` · ${item.provider}` : ''}
                  </div>
                </div>
                <span className="whitespace-nowrap text-sm text-slate-500">~{item.hours}h</span>
              </div>
            ))}
          </div>
              </Section>
            </div>
          )}

          {/* Resume additions, bullet rewrites, and project ideas */}
          {hasResumeImprovements && (
            <div id="resume-improvements" className="scroll-mt-24 grid gap-6">
              {result.resume_additions && result.resume_additions.length > 0 && (
                <Section title="What to add to your resume" subtitle="Concrete, job-specific additions to raise your fit">
          <div className="grid gap-3">
            {result.resume_additions.map((a, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start gap-3">
                  <Pill tone="brand">{a.section}</Pill>
                  <div className="min-w-0">
                    <p className="text-slate-800">
                      <span className="mr-1 font-bold text-emerald-600">+</span>
                      {a.add}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{a.reason}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
                </Section>
              )}

              {/* Bullet improvements */}
              {result.bullet_improvements.length > 0 && (
                <Section title="Bullet rewrites" subtitle="Stronger, quantified phrasing">
          <div className="grid gap-4">
            {result.bullet_improvements.map((b, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm text-slate-500 line-through decoration-rose-400">{b.original}</div>
                <div className="mt-2 text-slate-900">
                  <span className="mr-1 text-emerald-600">→</span>
                  {b.improved}
                </div>
                {b.reason && <div className="mt-2 text-xs text-slate-500">{b.reason}</div>}
              </div>
            ))}
          </div>
                </Section>
              )}

              {/* Missing projects */}
              {result.missing_projects.length > 0 && (
                <Section title="Projects that would strengthen your profile">
          <ul className="grid gap-2">
            {result.missing_projects.map((p, i) => (
              <li key={i} className="flex gap-2 text-slate-700">
                <span className="text-brand-600">▹</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
                </Section>
              )}
            </div>
          )}

          {/* Interview questions */}
          {result.interview_questions.length > 0 && (
            <div id="interview-questions" className="scroll-mt-24">
              <Section
          title="Interview questions from your resume"
          subtitle={`${result.interview_questions.length} tailored questions · click to expand`}
          collapsible
          defaultOpen={false}
        >
          <div className="grid gap-5">
            {groupByCategory(result.interview_questions).map(([category, questions]) => (
              <div key={category}>
                <div className="mb-2">
                  <Pill tone="brand">{category}</Pill>
                </div>
                <ul className="grid gap-2">
                  {questions.map((q, i) => (
                    <li key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-slate-900">{q.question}</div>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                        {q.based_on && <span>Based on: {q.based_on}</span>}
                        {q.hint && <span>💡 {q.hint}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
              </Section>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
