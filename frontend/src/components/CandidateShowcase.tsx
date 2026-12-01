import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ShowcaseReport } from '../types'
import AtsScoreGuide from './AtsScoreGuide'
import { RequirementEvidenceView, sharedRequirements } from './RecommendationEvidence'
import ReportNavigator from './ReportNavigator'
import { Pill, Section } from './ui'

const tabs = [
  { id: 'showcase-overview', label: 'Overview' },
  { id: 'showcase-strengths', label: 'Strengths and role fit' },
]

export default function CandidateShowcase({ report, preview = false }: { report: ShowcaseReport; preview?: boolean }) {
  const { result } = report
  const [tab, setTab] = useState(() => !preview && window.location.hash === '#fit-and-gaps' ? tabs[1].id : tabs[0].id)
  const role = [result.target_role, result.target_company].filter(Boolean).join(' at ') || 'this role'
  const [match] = sharedRequirements(result.requirement_evidence)
  const strengths = result.strengths.length ? (
    <div className="flex flex-wrap gap-2">
      {result.strengths.map(skill => <Pill key={skill} tone="emerald">✓ {skill}</Pill>)}
    </div>
  ) : <p className="journey-copy">No matched skills were recorded.</p>

  function selectTab(id: string) {
    setTab(id)
    if (!preview) window.history.replaceState(window.history.state, '', id === tabs[0].id ? '#overview' : '#fit-and-gaps')
  }

  return <div className="mx-auto grid w-full min-w-0 max-w-[92rem] gap-5 text-slate-900 dark:text-slate-100">
    <header className="min-w-0 border-b border-border-theme pb-5">
      <h1 className="break-words text-2xl font-bold tracking-tight text-content-primary sm:text-3xl">
        {result.candidate_name ? `${result.candidate_name}’s role fit` : 'Role fit'}
      </h1>
      <p className="journey-copy mt-1 break-words">{[result.target_role, result.target_company].filter(Boolean).join(' · ')}</p>
    </header>
    {report.demo && <p className="card p-4 text-sm">Offline demo report. These scores were generated in demo mode.</p>}
    <ReportNavigator items={tabs} activeId={tab} onSelect={selectTab} />
    <div id={`report-panel-${tab}`} role="tabpanel" aria-labelledby={`report-tab-${tab}`} className="grid min-w-0 gap-5">
      {tab === tabs[0].id ? <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <section className="min-w-0 rounded-xl border border-border-theme bg-surface p-5 sm:p-6">
          {match && <div className="mb-5 border-b border-border-theme pb-5">
            <h2 className="text-lg font-semibold text-content-primary">Evidence for this role</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div>
                <dt className="font-semibold text-content-secondary">Job requirement</dt>
                <dd className="mt-1 break-words leading-relaxed">{match.requirement.text}</dd>
              </div>
              <div className="border-l-2 border-brand-500 pl-4">
                <dt className="font-semibold text-content-secondary">Resume excerpt</dt>
                <dd className="mt-1 break-words leading-relaxed">{match.resume_evidence[0].text}</dd>
              </div>
            </dl>
          </div>}
          <h2 className="mb-3 text-lg font-semibold text-content-primary">Demonstrated skills</h2>
          {strengths}
          {!match && <p className="mt-3 text-sm text-content-secondary">This report has no paired job and resume excerpts to display.</p>}
        </section>
        <section className="min-w-0 space-y-4 rounded-xl border border-border-theme bg-surface p-5 sm:p-6" aria-label="Shared fit summary">
          <div className="flex items-baseline justify-between gap-3 border-b border-border-theme pb-3">
            <h2 className="text-base font-semibold">Overall match</h2>
            <p className="text-2xl font-semibold tabular-nums">{result.overall_match}%</p>
          </div>
          <AtsScoreGuide embedded score={result.ats_score} />
          <p className="journey-copy">{result.summary}</p>
          {result.level_fit && <p className="text-sm"><strong>Level fit</strong> · {result.level_fit}{result.level_fit_note && <>. {result.level_fit_note}</>}</p>}
        </section>
      </div> : <>
        {result.requirement_evidence && <RequirementEvidenceView mapping={result.requirement_evidence} onlySupported />}
        <Section title="Strengths" subtitle="Skills that match the job description">{strengths}</Section>
      </>}
    </div>
    <footer className="card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
      <h2 className="text-lg font-bold">Evaluating {result.candidate_name || 'this candidate'} for {role}?</h2>
      <Link className="btn-primary" to="/">Explore TryResumeIQ</Link>
    </footer>
  </div>
}
