import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { CoverLetter } from '../../types'
import type { JdUrlFallbackInfo } from '../../jobUrlFallback'
import JdUrlFallbackBanner from '../JdUrlFallbackBanner'

type CoverLetterOptions = {
  jdText?: string
  jdUrl?: string
  tone: 'formal' | 'conversational'
  length: 'short' | 'medium' | 'long'
  useVault?: boolean
}

interface CoverLetterModalProps {
  loading: boolean
  letter: CoverLetter | null
  error: string | null
  urlFallback?: JdUrlFallbackInfo | null
  onClearUrlFallback?: () => void
  initialJdText?: string | null
  initialJdUrl?: string | null
  targetLabel?: string | null
  onGenerate: (options: CoverLetterOptions) => void
  onSave?: (body: string) => Promise<void>
  onClose: () => void
}

export default function CoverLetterModal({
  loading,
  letter,
  error,
  urlFallback = null,
  onClearUrlFallback,
  initialJdText = null,
  initialJdUrl = null,
  targetLabel = null,
  onGenerate,
  onSave,
  onClose,
}: CoverLetterModalProps) {
  const hasInitialText = Boolean(initialJdText && initialJdText.trim().length > 0)
  const hasInitialUrl = Boolean(!hasInitialText && initialJdUrl && initialJdUrl.trim().length > 0)
  const [mode, setMode] = useState<'url' | 'text'>(hasInitialText ? 'text' : 'url')
  const [jobUrl, setJobUrl] = useState(initialJdUrl?.trim() ?? '')
  const [jobText, setJobText] = useState(initialJdText?.trim() ?? '')
  const textAreaRef = useRef<HTMLTextAreaElement>(null)
  const [tone, setTone] = useState<'formal' | 'conversational'>('formal')
  const [length, setLength] = useState<'short' | 'medium' | 'long'>('medium')
  const [useVault, setUseVault] = useState(true)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const prefilledFromActiveJob = hasInitialText || hasInitialUrl
  const ready = mode === 'url' ? jobUrl.trim().length > 5 : jobText.trim().length >= 30

  useEffect(() => {
    if (urlFallback) {
      setMode('text')
      window.setTimeout(() => textAreaRef.current?.focus(), 0)
    }
  }, [urlFallback])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || loading) return
    onGenerate({ ...(mode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() }), tone, length, useVault })
  }

  async function copy() {
    if (!letter) return
    try {
      await navigator.clipboard.writeText(letter.body)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  async function save() {
    if (!letter || !onSave || saving) return
    setSaving(true)
    try {
      await onSave(letter.body)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch {
      setSaved(false)
    } finally {
      setSaving(false)
    }
  }

  function download(extension: 'txt' | 'md') {
    if (!letter) return
    const blob = new Blob([letter.body], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `cover-letter.${extension}`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function downloadPdf() {
    if (!letter) return
    const { coverLetterPdfBlob } = await import('./coverLetterPdf')
    const blob = await coverLetterPdfBlob(letter.body)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'cover-letter.pdf'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function downloadDocx() {
    if (!letter) return
    const { coverLetterDocxBlob } = await import('./coverLetterDocx')
    const blob = await coverLetterDocxBlob(letter.body)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'cover-letter.docx'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cover-letter-title"
        className="animate-modal-in max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="cover-letter-title" className="text-xl font-bold text-slate-900 dark:text-white">Cover letter</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Generate a tailored cover letter from your resume and a job description.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" title="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700">×</button>
        </div>

        <form className="mt-5 grid gap-4" onSubmit={submit}>
          {prefilledFromActiveJob && (
            <p className="rounded-lg border border-brand-200 dark:border-sky-800/70 bg-brand-50/70 dark:bg-sky-950/35 px-3 py-2 text-xs font-medium text-brand-800 dark:text-sky-200">
              Pre-filled from your active target job{targetLabel ? ` (${targetLabel})` : ''}. Ready to generate.
            </p>
          )}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={mode === 'url' ? 'cover-job-url' : 'cover-job-text'} className="text-sm font-medium text-slate-700 dark:text-slate-300">Job description</label>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                <button
                  type="button"
                  aria-pressed={mode === 'url'}
                  onClick={() => {
                    setMode('url')
                    onClearUrlFallback?.()
                  }}
                  className={`min-h-11 rounded-md px-3 py-2 ${mode === 'url' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
                >
                  Job link
                </button>
                <button type="button" aria-pressed={mode === 'text'} onClick={() => setMode('text')} className={`min-h-11 rounded-md px-3 py-2 ${mode === 'text' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}>Paste text</button>
              </div>
            </div>
            {mode === 'text' && urlFallback && (
              <div className="mb-2.5">
                <JdUrlFallbackBanner
                  fallback={urlFallback}
                  compact
                  onPasteText={(pasted) => {
                    setJobText(pasted)
                    window.setTimeout(() => textAreaRef.current?.focus(), 0)
                  }}
                  onTryUrlAgain={() => {
                    setMode('url')
                    onClearUrlFallback?.()
                  }}
                />
              </div>
            )}
            {mode === 'url' ? (
              <input id="cover-job-url" type="url" className="input" placeholder="https://careers.company.com/job/12345" value={jobUrl} onChange={(event) => setJobUrl(event.target.value)} />
            ) : (
              <textarea ref={textAreaRef} id="cover-job-text" className="input min-h-32 resize-y" placeholder="Paste the full job description" value={jobText} onChange={(event) => setJobText(event.target.value)} />
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Tone</span>
              <select className="input" value={tone} onChange={(event) => setTone(event.target.value as 'formal' | 'conversational')}>
                <option value="formal">Formal</option>
                <option value="conversational">Conversational</option>
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Length</span>
              <select className="input" value={length} onChange={(event) => setLength(event.target.value as 'short' | 'medium' | 'long')}>
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="long">Long</option>
              </select>
            </label>
          </div>

          <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 p-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                id="cover-use-vault"
                checked={useVault}
                onChange={(event) => setUseVault(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-rose-300 dark:border-rose-700 text-rose-600 focus:ring-rose-500"
              />
              <div className="grid gap-0.5">
                <span className="text-xs font-semibold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <span aria-hidden="true">🗄️</span> Weave Career Vault war stories
                </span>
                <span className="text-xs text-rose-700 dark:text-rose-300/80">
                  Cross-reference your Career Vault master notes to cherry-pick authentic achievements matching this role.
                </span>
              </div>
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="submit" className="btn-primary flex-1" disabled={!ready || loading}>
              {loading ? 'Generating...' : letter ? 'Regenerate' : 'Generate'}
            </button>
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">Close</button>
          </div>
        </form>

        {error && !urlFallback && <p className="mt-4 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-sm text-rose-800 dark:text-rose-300" role="alert">{error}</p>}

        {letter && (
          <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4">
            {letter.vault_story_used && (
              <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-rose-200/80 dark:border-rose-800/70 bg-gradient-to-r from-rose-50/80 via-pink-50/50 to-rose-50/80 dark:from-rose-950/30 dark:via-pink-950/20 dark:to-rose-950/30 p-3 text-xs text-rose-900 dark:text-rose-200 shadow-sm">
                <span className="text-base select-none" aria-hidden="true">🗄️</span>
                <div className="min-w-0">
                  <span className="font-semibold text-rose-800 dark:text-rose-300">Enhanced with Career Vault Story:</span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300 italic">"{letter.vault_story_used}"</p>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Your cover letter</h3>
              <div className="flex flex-wrap gap-2">
                {onSave && (
                  <button
                    type="button"
                    onClick={() => void save()}
                    className="inline-flex min-h-11 items-center rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                  >
                    {saving ? 'Saving...' : saved ? 'Saved' : 'Save cover letter'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void copy()}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => download('txt')}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                >
                  Download .txt
                </button>
                <button
                  type="button"
                  onClick={() => download('md')}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                >
                  Download .md
                </button>
                <button
                  type="button"
                  onClick={() => void downloadPdf()}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                >
                  Download .pdf
                </button>
                <button
                  type="button"
                  onClick={() => void downloadDocx()}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                >
                  Download .docx
                </button>
              </div>
            </div>
            <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3 text-sm leading-6 text-slate-800 dark:text-slate-200">{letter.body}</pre>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Review and personalize before sending.</p>
          </div>
        )}
      </div>
    </div>
  )
}
