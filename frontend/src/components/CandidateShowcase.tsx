import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ShowcaseReport } from '../types'
import AtsScoreGuide from './AtsScoreGuide'
import { RequirementEvidenceView } from './RecommendationEvidence'
import ReportNavigator from './ReportNavigator'
import { Pill, ScoreRing, Section, scoreTone } from './ui'

const tabs = [
  { id: 'showcase-overview', label: 'Overview' },
  { id: 'showcase-strengths', label: 'Strengths & Role Fit' },
]

export default function CandidateShowcase({ report, preview = false }: { report: ShowcaseReport; preview?: boolean }) {
  const { result } = report
  const [tab, setTab] = useState(() => !preview && window.location.hash === '#fit-and-gaps' ? tabs[1].id : tabs[0].id)
  const role = [result.target_role, result.target_company].filter(Boolean).join(' at ') || 'this role'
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
    <header className="card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
      <div className="min-w-0 break-words">
        <p className="text-xs font-semibold text-brand-700 dark:text-brand-400">Candidate Fit Showcase</p>
        <h1 className="mt-1 text-2xl font-bold">{result.candidate_name ? result.candidate_name + "'s " : ''}Candidate Fit Profile</h1>
        <p className="journey-copy mt-1">{[result.target_role, result.target_company].filter(Boolean).join(' · ')}</p>
      </div>
      <Link className="btn-outline" to="/">Explore TryResumeIQ</Link>
    </header>
    {report.demo && <p className="card p-4 text-sm">Offline demo report. These scores were generated in demo mode.</p>}
    <ReportNavigator items={tabs} activeId={tab} onSelect={selectTab} />
    <div id={`report-panel-${tab}`} role="tabpanel" aria-labelledby={`report-tab-${tab}`} className="grid min-w-0 gap-5">
      {tab === tabs[0].id ? <>
        <section className="card grid items-center gap-5 p-5 sm:grid-cols-[auto_1fr] sm:p-6" aria-label="Shared fit summary">
          <div className="grid justify-items-center gap-2">
            <ScoreRing value={result.overall_match} size={140} label="Overall match" />
            <Pill tone={scoreTone(result.overall_match)}>Match: {result.overall_match}%</Pill>
          </div>
          <div className="min-w-0 space-y-3">
            <AtsScoreGuide embedded score={result.ats_score} />
            <p className="journey-copy">{result.summary}</p>
            {result.level_fit && <p className="text-sm"><strong>Level fit</strong> · {result.level_fit}{result.level_fit_note && <>. {result.level_fit_note}</>}</p>}
          </div>
        </section>
        <Section title="Demonstrated skills" subtitle="Skills matched from the submitted resume">{strengths}</Section>
      </> : <>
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
