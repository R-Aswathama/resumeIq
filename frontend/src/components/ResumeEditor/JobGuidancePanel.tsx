import { useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Plus } from 'lucide-react'
import type { AnalysisResult, ResumeAddition, StructuredResume } from '../../types'
import type { EditorTab } from './types'
import { AtsScoreBadge } from '../AtsScoreGuide'
import { isCleanSkill, documentHasSkill } from './resumeGuidance'

interface JobGuidancePanelProps {
  guidance: AnalysisResult | null
  loading: boolean
  error: string | null
  stale: boolean
  onAnalyze: (source: { jdText?: string; jdUrl?: string }) => void
  onEditSection: (section: EditorTab) => void
  onClose: () => void
  onAddSkill?: (skill: string) => void
  document?: StructuredResume | null
}

const SECTION_TABS: Record<string, EditorTab> = {
  contact: 'contact',
  summary: 'summary',
  skills: 'skills',
  experience: 'experience',
  projects: 'projects',
  education: 'education',
  achievements: 'achievements',
}

function editorTab(addition: ResumeAddition): EditorTab | null {
  return SECTION_TABS[addition.section.trim().toLowerCase()] ?? null
}

export default function JobGuidancePanel({
  guidance,
  loading,
  error,
  stale,
  onAnalyze,
  onEditSection,
  onClose,
  onAddSkill,
  document,
}: JobGuidancePanelProps) {
  const [mode, setMode] = useState<'url' | 'text'>('url')
  const [jobUrl, setJobUrl] = useState('')
  const [jobText, setJobText] = useState('')
  const [addedSkills, setAddedSkills] = useState<Set<string>>(() => new Set())
  const ready = mode === 'url' ? jobUrl.trim().length > 5 : jobText.trim().length >= 30

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || loading) return
    onAnalyze(mode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() })
  }

  return (
    <section className="border-y border-brand-200 dark:border-brand-900/60 bg-brand-50/60 dark:bg-brand-950/40 px-4 py-5 sm:px-6" aria-labelledby="job-guidance-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-brand-700 dark:text-brand-400">ATS TAILORING</div>
          <h2 id="job-guidance-title" className="mt-1 text-xl font-bold text-slate-900 dark:text-white">Tailor this resume to a job</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            Get an estimated ATS alignment and evidence-aware suggestions. Nothing is added automatically.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close job tailoring" title="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xl text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">×</button>
      </div>

      <form className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end" onSubmit={submit}>
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={mode === 'url' ? 'tailor-job-url' : 'tailor-job-text'} className="label mb-0">
              Job description
            </label>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-sm">
              <button type="button" aria-pressed={mode === 'url'} onClick={() => setMode('url')} className={`rounded-md px-3 py-1 ${mode === 'url' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}>Job link</button>
              <button type="button" aria-pressed={mode === 'text'} onClick={() => setMode('text')} className={`rounded-md px-3 py-1 ${mode === 'text' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}>Paste text</button>
            </div>
          </div>
          {mode === 'url' ? (
            <input id="tailor-job-url" type="url" className="input" placeholder="https://careers.company.com/job/12345" value={jobUrl} onChange={(event) => setJobUrl(event.target.value)} />
          ) : (
            <textarea id="tailor-job-text" className="input min-h-32 resize-y" placeholder="Paste the full job description" value={jobText} onChange={(event) => setJobText(event.target.value)} />
          )}
        </div>
        <button type="submit" className="btn-primary min-w-44" disabled={!ready || loading}>
          {loading ? 'Analyzing job...' : guidance ? 'Re-analyze ATS fit' : 'Analyze ATS fit'}
        </button>
      </form>

      {error && <p className="mt-4 border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">{error}</p>}
      {stale && <p className="mt-4 border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-300">Your draft changed after this analysis. Re-analyze to refresh the score and suggestions.</p>}

      {guidance && (
        <div className="mt-6 grid gap-7 border-t border-brand-200 dark:border-brand-800 pt-6">
          <div className="grid gap-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center">
            <div>
              <div className="text-sm font-medium text-slate-600 dark:text-slate-400">Estimated ATS alignment</div>
              <div className="mt-1 text-4xl font-bold text-slate-900 dark:text-white">{guidance.ats_score}%</div>
              <div className="mt-2"><AtsScoreBadge score={guidance.ats_score} /></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(0, Math.min(100, guidance.ats_score))}%` }} />
              </div>
            </div>
            <div>
              {(guidance.target_role || guidance.target_company) && (
                <div className="text-sm font-semibold text-brand-700 dark:text-brand-400">
                  {[guidance.target_role, guidance.target_company].filter(Boolean).join(' · ')}
                </div>
              )}
              <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">{guidance.summary}</p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">This is a directional estimate, not a guarantee from any employer&apos;s ATS.</p>
            </div>
          </div>

          <div className="grid gap-7 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.6fr)]">
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-white">What to include</h3>
              <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                {guidance.resume_additions.length === 0 && <p className="py-4 text-sm text-slate-600 dark:text-slate-400">No specific additions were identified for this draft.</p>}
                {guidance.resume_additions.map((addition, index) => {
                  const tab = editorTab(addition)
                  return (
                    <div key={`${addition.section}-${index}`} className="py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <span className="rounded-md border border-brand-200 dark:border-brand-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold text-brand-700 dark:text-brand-300">{addition.section}</span>
                          <p className="mt-3 text-sm font-medium leading-6 text-slate-900 dark:text-white">{addition.add}</p>
                          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{addition.reason}</p>
                        </div>
                        {tab && <button type="button" onClick={() => onEditSection(tab)} className="text-sm font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300">Edit {addition.section}</button>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold text-slate-900 dark:text-white">Skills to verify</h3>
                {guidance.missing_skills.length > 0 && <button type="button" onClick={() => onEditSection('skills')} className="text-sm font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300">Edit Skills</button>}
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Add a skill only when it reflects your real experience.</p>
              {(() => {
                const cleanSkills = guidance.missing_skills.filter(isCleanSkill)
                const guidanceNotes = guidance.missing_skills.filter((s) => !isCleanSkill(s))
                return (
                  <div className="mt-3 space-y-3">
                    {cleanSkills.length === 0 && guidanceNotes.length === 0 ? (
                      <span className="text-sm text-slate-600 dark:text-slate-400">No clear missing skills.</span>
                    ) : (
                      cleanSkills.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {cleanSkills.map((skill) => {
                            const isPresent = addedSkills.has(skill.toLowerCase()) || documentHasSkill(document, skill)
                            if (!onAddSkill) {
                              return (
                                <span
                                  key={skill}
                                  className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                                >
                                  {skill}
                                </span>
                              )
                            }
                            return (
                              <button
                                key={skill}
                                type="button"
                                disabled={isPresent}
                                onClick={() => {
                                  onAddSkill(skill)
                                  setAddedSkills((prev) => new Set(prev).add(skill.toLowerCase()))
                                }}
                                title={isPresent ? `${skill} added to skills` : `Click to add ${skill} to skills`}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all ${
                                  isPresent
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-default'
                                    : 'border-amber-300 bg-white text-amber-900 hover:border-emerald-500 hover:bg-emerald-50/50 hover:text-emerald-900 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40 active:scale-95'
                                }`}
                              >
                                {isPresent ? <Check className="h-3 w-3" aria-hidden="true" /> : <Plus className="h-3 w-3" aria-hidden="true" />}
                                {skill}
                              </button>
                            )
                          })}
                        </div>
                      )
                    )}
                    {guidanceNotes.length > 0 && (
                      <div className="pt-2 border-t border-brand-200/60 dark:border-brand-800/60">
                        <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                          Job requirements to verify:
                        </p>
                        <ul className="mt-1 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                          {guidanceNotes.map((note, noteIdx) => (
                            <li key={noteIdx} className="rounded-md border border-amber-300/60 bg-white/60 dark:border-amber-800/60 dark:bg-slate-900/60 p-2.5">
                              • {note}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )
              })()}
            </section>
          </div>
        </div>
      )}
    </section>
  )
}