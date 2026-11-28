import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useWritingStudio } from '../pages/WritingStudioLayout'
import { RESUME_FILE_ACCEPT } from '../resumeUpload'
import JdUrlFallbackBanner from './JdUrlFallbackBanner'

const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white'
const action = 'font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-400'

export default function WritingSourcePicker() {
  const studio = useWritingStudio()
  const { reportId, resumeId, upload, jobMode, jobValue, targetRole, targetCompany } = studio
  const jobTextRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (studio.urlFallback && jobMode === 'text') jobTextRef.current?.focus()
  }, [studio.urlFallback, jobMode])
  const jobLabel = [targetRole, targetCompany].filter(Boolean).join(' at ') ||
    (jobMode === 'url' ? jobValue : jobValue.split('\n')[0].slice(0, 90))
  const selected = reportId ? 'report' : upload ? 'upload' : resumeId ? 'resume:' + resumeId : ''
  const missingResume = resumeId && !studio.resumes.some(r => r.id === resumeId)
  return (
    <section aria-labelledby="writing-source" className="min-w-0 space-y-4 rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <h2 id="writing-source" className="font-bold text-slate-900 dark:text-white">Resume and job</h2>
        {studio.sourceReady && <p className="mt-1 break-words text-sm text-slate-700 dark:text-zinc-300">
          Using <strong>{studio.sourceName}</strong>{jobLabel && <> for <strong>{jobLabel}</strong></>}.
        </p>}
        {reportId && <Link to={`/report/${reportId}`} className={action + ' text-xs'}>Back to report →</Link>}
      </div>
      <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-zinc-300">
        <span>Change source</span>
        <select autoFocus={studio.focusSource} value={selected} onChange={e => studio.selectSource(e.target.value)} className={field}>
          {!selected && <option value="" disabled>Choose a resume</option>}
          {studio.availableReportId && <option value="report">From report</option>}
          {missingResume && <option value={selected} disabled>{studio.loading ? 'Loading resume…' : 'Selected resume unavailable'}</option>}
          {studio.resumes.map(resume => <option key={resume.id} value={'resume:' + resume.id}>{resume.display_name}{resume.updated_at && ` · ${new Date(resume.updated_at).toLocaleDateString()}`}</option>)}
          <option value="upload">Upload new</option>
        </select>
      </label>
      {studio.error && <p role="alert" className="text-sm">{studio.error} <button type="button" className={action} onClick={studio.retry}>Retry</button></p>}
      {studio.reportError && <p role="alert" className="text-sm">Could not load this report. <button type="button" className={action} onClick={studio.retryReport}>Retry report</button> or choose another resume.</p>}
      {reportId && !studio.sourceReady && !studio.reportError && <p role="status" className="text-sm">Loading report resume…</p>}
      {upload && <div className="space-y-1 text-sm">
        <label className="block">Upload resume
          <input type="file" accept={RESUME_FILE_ACCEPT} className={field} onChange={e => studio.selectFile(e.target.files?.[0] ?? null)} />
        </label>
        <p className="text-xs text-slate-600 dark:text-zinc-400">PDF, DOCX, TXT or MD, up to 10 MB.</p>
        {studio.fileError && <p role="alert">{studio.fileError}</p>}
      </div>}
      <fieldset disabled={!studio.sourceReady && !upload} className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="writing-job" className="text-sm font-bold text-slate-900 dark:text-white">{jobMode === 'url' ? 'Job posting URL' : 'Job description'}</label>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs dark:bg-zinc-800">
            {(['url', 'text'] as const).map(mode =>
              <button key={mode} type="button" aria-pressed={mode === jobMode}
                className="rounded-lg px-3 py-1 font-semibold aria-pressed:bg-white aria-pressed:shadow-sm dark:aria-pressed:bg-zinc-700"
                onClick={() => { studio.setJobMode(mode); studio.setUrlFallback(null) }}>
                {mode === 'url' ? 'Job link' : 'Paste text'}
              </button>)}
          </div>
        </div>
        {jobMode === 'text' && studio.urlFallback && <JdUrlFallbackBanner compact fallback={studio.urlFallback}
          onPasteText={text => { studio.setJobText(text); jobTextRef.current?.focus() }}
          onTryUrlAgain={() => { studio.setJobMode('url'); studio.setUrlFallback(null) }} />}
        {jobMode === 'url'
          ? <input id="writing-job" type="url" className={field} placeholder="https://careers.company.com/job/12345" value={studio.jobUrl} onChange={e => studio.setJobUrl(e.target.value)} />
          : <textarea id="writing-job" ref={jobTextRef} rows={5} className={field} placeholder="Paste the full job description or responsibilities..." value={studio.jobText} onChange={e => studio.setJobText(e.target.value)} />}
        {!jobValue && <p className="text-xs text-slate-600 dark:text-zinc-400">Add a job link or paste the description to generate a draft.</p>}
        {jobMode === 'text' && jobValue.length > 0 && jobValue.length < 30 &&
          <p className="text-xs text-slate-600 dark:text-zinc-400">Enter at least 30 characters of the job description.</p>}
      </fieldset>
    </section>
  )
}
