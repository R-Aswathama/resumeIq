import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Lightbulb,
  Lock,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import {
  generateCoverLetter,
  generateReportCoverLetter,
} from '../api/client'
import { clearFlow, startFlow } from '../api/tracing'
import { useWritingStudio } from './WritingStudioLayout'
import WritingSourcePicker from '../components/WritingSourcePicker'
import { ManualCopy, useStudioClipboard } from '../components/StudioClipboard'

export default function CoverLetterPage() {
  const { user, loading: authLoading, signIn } = useAuth()
  const location = useLocation()
  const studio = useWritingStudio()
  const { documentSearch, isReadyToGenerate } = studio
  const [generateError, setGenerateError] = useState<string | null>(null)
  const { copy: handleCopy, copiedKey, manualCopy, dismiss } = useStudioClipboard()
  const [generatedLetter, setGeneratedLetter] = studio.letter
  const copied = copiedKey === 'letter'
  const { tone, setTone, length, setLength, letterVault: useVault, setLetterVault: setUseVault,
    letterBusy: generating, setLetterBusy: setGenerating } = studio

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isReadyToGenerate || generating) return

    setGenerating(true)
    setGenerateError(null)
    const flowId = startFlow('cover_letter')

    try {
      const source = await studio.resolveResume()
      const options = { ...studio.jobOptions, tone, length, useVault }
      const result = source.kind === 'report'
        ? await generateReportCoverLetter(source.id, source.document, options)
        : await generateCoverLetter(source.id, source.document, options)
      setGeneratedLetter(result)
    } catch (error) {
      setGenerateError(studio.generationError(error, 'Could not generate your cover letter. Please try again.'))
    } finally {
      setGenerating(false)
      clearFlow(flowId)
    }
  }

  function handleDownload(extension: 'txt' | 'md') {
    if (!generatedLetter) return
    const blob = new Blob([generatedLetter.body], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `cover-letter.${extension}`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function handleDownloadPdf() {
    if (!generatedLetter) return
    const { coverLetterPdfBlob } = await import('../components/ResumeEditor/coverLetterPdf')
    const blob = await coverLetterPdfBlob(generatedLetter.body)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'cover-letter.pdf'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function handleDownloadDocx() {
    if (!generatedLetter) return
    const { coverLetterDocxBlob } = await import('../components/ResumeEditor/coverLetterDocx')
    const blob = await coverLetterDocxBlob(generatedLetter.body)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'cover-letter.docx'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  if (authLoading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="relative min-h-[calc(100dvh-10rem)] flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 sm:p-9 text-center shadow-sm dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-zinc-800 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-zinc-700">
            <Mail className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 dark:bg-zinc-800 border border-rose-200/70 dark:border-zinc-700 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-zinc-300 mb-3">
            <Lock className="h-3 w-3 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            AI Cover Letter Studio
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Sign in to write a cover letter</h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400 max-w-sm mx-auto">
            We tailor each cover letter to your real experience, skills, and the exact job description you are applying for.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-5 text-left">
            <h2 className="text-xs font-bold text-slate-600 dark:text-zinc-400">Example cover letter excerpt</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-800 dark:text-zinc-200">In my last internship, I cut the nightly billing check from 40 minutes to 12 by batching database queries. I’d bring that same approach to the payment tools your platform team maintains.</p>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-slate-900 hover:bg-brand-600 active:bg-brand-700 text-white font-bold text-sm shadow-xs transition-colors duration-150 ease-out flex items-center justify-center gap-2 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            onClick={() => signIn(location.pathname + location.search)}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
            <span>Private & encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="relative flex-1">
      <div className="w-full py-2 sm:py-3">
        {/* Compact Navigation & Header */}
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Workspace</span>
            </Link>
            <span className="text-slate-300 dark:text-zinc-700">/</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              <Sparkles className="h-3 w-3" />
              AI Cover Letter Studio
            </span>
          </div>

          <Link
            to={`/outreach${documentSearch}`}
            state={studio.linkState}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
          >
            <Send className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Recruiter outreach kit →</span>
          </Link>
        </header>

        {/* Page Title & Subtitle */}
        <div className="mb-4">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Generate a job-tailored cover letter
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            Choose your resume and the job you’re applying to.
          </p>
        </div>

        {/* 2-Panel Layout: Inputs Panel (Left) & Document Canvas (Right) */}
        <form onSubmit={handleGenerate} className="grid gap-6 lg:grid-cols-12 items-start w-full">
          {/* LEFT PANEL: Inputs & Controls (col-span-12 lg:col-span-5) */}
          <div className="lg:col-span-5 space-y-4">
            <WritingSourcePicker />
            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
              {/* Tone & Length */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-200/60 dark:border-zinc-800">
                <div>
                  <label htmlFor="cover-tone" className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">Tone</label>
                  <select
                    id="cover-tone"
                    value={tone}
                    onChange={(event) => setTone(event.target.value as typeof tone)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 focus:border-brand-600 focus:outline-none"
                  >
                    <option value="formal">Formal & Professional</option>
                    <option value="conversational">Modern & Conversational</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cover-length" className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">Length</label>
                  <select
                    id="cover-length"
                    value={length}
                    onChange={(event) => setLength(event.target.value as typeof length)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 focus:border-brand-600 focus:outline-none"
                  >
                    <option value="short">Short (3-4 paragraphs)</option>
                    <option value="medium">Medium (Standard)</option>
                    <option value="long">Long (Detailed)</option>
                  </select>
                </div>
              </div>

              {/* Career Vault Story Toggle */}
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 p-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    id="cover-page-use-vault"
                    checked={useVault}
                    onChange={(event) => setUseVault(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-zinc-700 text-brand-600 focus:ring-brand-600"
                  />
                  <div className="grid gap-0.5">
                    <span className="text-[11px] font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span aria-hidden="true">🗄️</span> Weave Career Vault war stories
                    </span>
                    <span className="text-[10px] text-slate-600 dark:text-zinc-400 leading-tight">
                      Cross-reference your Career Vault master notes to cherry-pick authentic achievements matching this role.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Primary Action Button & Error */}
            <div className="space-y-2">
              <button
                type="submit"
                disabled={!isReadyToGenerate || generating}
                className="w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-slate-900 hover:bg-brand-600 px-6 py-2.5 font-bold text-xs sm:text-sm text-white shadow-xs transition-colors duration-150 ease-out active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {generating ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Generating cover letter...
                  </>
                ) : generatedLetter ? (
                  <>
                    <Sparkles className="h-4 w-4" /> Regenerate Cover Letter
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Generate Cover Letter
                  </>
                )}
              </button>

              {generateError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{generateError}</span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Cover Letter Canvas (col-span-12 lg:col-span-7) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-7 shadow-xs min-h-[580px] lg:min-h-[700px] flex flex-col justify-between">
              {generatedLetter ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  className="flex-1 flex flex-col justify-between"
                >
                  <div>
                    {/* Header with Export Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-zinc-800 pb-3.5 mb-4">
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">Your Tailored Cover Letter</h2>
                        <p className="text-xs text-slate-500 dark:text-zinc-400">Personalize and review before sending.</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopy(generatedLetter.body, 'letter')}
                          className={`inline-flex min-h-8 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.96] ${
                            copied
                              ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-700'
                          }`}
                        >
                          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? 'Copied to clipboard' : 'Copy text'}
                        </button>
                        <div className="inline-flex rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleDownloadPdf()}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 hover:text-slate-900 dark:hover:text-white active:scale-[0.96] transition-[transform,background-color,color] duration-150 ease-out"
                            title="Download PDF (.pdf)"
                          >
                            .pdf
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadDocx()}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 hover:text-slate-900 dark:hover:text-white active:scale-[0.96] transition-[transform,background-color,color] duration-150 ease-out"
                            title="Download Word Document (.docx)"
                          >
                            .docx
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('txt')}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 hover:text-slate-900 dark:hover:text-white active:scale-[0.96] transition-[transform,background-color,color] duration-150 ease-out"
                            title="Download Text (.txt)"
                          >
                            .txt
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('md')}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 hover:text-slate-900 dark:hover:text-white active:scale-[0.96] transition-[transform,background-color,color] duration-150 ease-out"
                            title="Download Markdown (.md)"
                          >
                            .md
                          </button>
                        </div>
                      </div>
                    </div>

                    {generatedLetter.vault_story_used && (
                      <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-800/60 p-3 text-xs text-slate-800 dark:text-zinc-200">
                        <span className="text-base select-none" aria-hidden="true">🗄️</span>
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 dark:text-white">Enhanced with Career Vault Story:</span>
                          <p className="mt-0.5 text-slate-600 dark:text-zinc-300 italic">"{generatedLetter.vault_story_used}"</p>
                        </div>
                      </div>
                    )}

                    {manualCopy && <ManualCopy value={manualCopy} dismiss={dismiss} />}
                    {/* Letter Content Paper Area */}
                    <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/80 p-5 sm:p-7 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-zinc-200 whitespace-pre-wrap font-serif">
                      {generatedLetter.body}
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-200/60 dark:border-zinc-800">
                    <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 text-center">
                      <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
                      <span>Tip: Proofread the company details and greeting before submitting your application.</span>
                    </p>
                  </div>
                </motion.div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 sm:py-20 text-center my-auto">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-50 dark:bg-zinc-800 border border-rose-200/70 dark:border-zinc-700 text-rose-600 dark:text-rose-400 mb-4">
                    <Mail className="h-8 w-8" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-zinc-200">Your cover letter will appear here</h3>
                  <p className="mt-1.5 max-w-sm text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-zinc-400">
                    Select your resume and enter the target job details on the left, then click Generate to craft a tailored letter.
                  </p>

                  <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-lg text-left">
                    <div className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/60">
                      <div className="text-[10px] font-bold text-slate-900 dark:text-white">01 Opening Hook</div>
                      <div className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">Aligned to role & team.</div>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/60">
                      <div className="text-[10px] font-bold text-slate-900 dark:text-white">02 Real Metrics</div>
                      <div className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">Career Vault war stories.</div>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/60">
                      <div className="text-[10px] font-bold text-slate-900 dark:text-white">03 1-Click Export</div>
                      <div className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">PDF, Word, TXT, MD.</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
