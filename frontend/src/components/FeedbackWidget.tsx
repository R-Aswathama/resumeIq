import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { MessageSquare } from 'lucide-react'
import { useLocation } from 'react-router-dom'

import { submitFeedback } from '../api/client'
import type { FeedbackSubmission } from '../api/client'
import { useAuth } from '../auth/AuthContext'

const CATEGORIES: Array<{ value: FeedbackSubmission['category']; label: string }> = [
  { value: 'idea', label: 'Idea' },
  { value: 'problem', label: 'Problem' },
  { value: 'other', label: 'Other' },
]

const OPEN_FEEDBACK_EVENT = 'tryresumeiq:open-feedback'
type FeedbackContext = 'product' | 'privacy'

export function requestFeedback(
  category: FeedbackSubmission['category'] = 'idea',
  context: FeedbackContext = 'product',
): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_FEEDBACK_EVENT, { detail: { category, context } }))
  }
}

function feedbackPagePath(pathname: string): string {
  if (/^\/report\/[^/]+\/resume$/.test(pathname)) return '/report/:id/resume'
  if (/^\/report\/[^/]+$/.test(pathname)) return '/report/:id'
  if (/^\/resume\/[^/]+$/.test(pathname)) return '/resume/:id'
  if (/^\/showcase\/[^/]+$/.test(pathname)) return '/showcase/:token'
  if (/^\/share\/[^/]+$/.test(pathname)) return '/share/:token'
  return pathname
}

export default function FeedbackWidget() {
  const { user } = useAuth()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [context, setContext] = useState<FeedbackContext>('product')
  const [category, setCategory] = useState<FeedbackSubmission['category']>('idea')
  const [message, setMessage] = useState('')
  const [contactEmail, setContactEmail] = useState(user?.email ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [primaryFlowVisible, setPrimaryFlowVisible] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const successButtonRef = useRef<HTMLButtonElement>(null)
  const submission = useRef<symbol | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open && !contactEmail && user?.email) setContactEmail(user.email)
  }, [contactEmail, open, user?.email])

  useEffect(() => {
    const handleOpenRequest = (event: Event) => {
      const detail = (event as CustomEvent<{
        category?: FeedbackSubmission['category']
        context?: FeedbackContext
      }>).detail
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      const requestedCategory = detail?.category
      if (requestedCategory && CATEGORIES.some((option) => option.value === requestedCategory)) {
        setCategory(requestedCategory)
      }
      setContext(detail?.context === 'privacy' ? 'privacy' : 'product')
      setOpen(true)
    }
    window.addEventListener(OPEN_FEEDBACK_EVENT, handleOpenRequest)
    return () => window.removeEventListener(OPEN_FEEDBACK_EVENT, handleOpenRequest)
  }, [])

  useEffect(() => {
    const updateVisibility = () => {
      if (window.innerWidth >= 640) {
        setPrimaryFlowVisible(false)
        return
      }
      setPrimaryFlowVisible(['analyze', 'build-resume', 'build-resume-end'].some((id) => {
        const primaryFlow = document.getElementById(id)
        if (!primaryFlow) return false
        const bounds = primaryFlow.getBoundingClientRect()
        return bounds.bottom > 0 && bounds.top < window.innerHeight
      }))
    }
    updateVisibility()
    window.addEventListener('scroll', updateVisibility, { passive: true })
    window.addEventListener('resize', updateVisibility)
    return () => {
      window.removeEventListener('scroll', updateVisibility)
      window.removeEventListener('resize', updateVisibility)
    }
  }, [location.pathname])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    const returnFocus = opener.current ?? triggerRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    messageRef.current?.focus()
    return () => {
      dialog.close()
      document.body.style.overflow = previousOverflow
      if (returnFocus?.isConnected) returnFocus.focus()
    }
  }, [open])

  useLayoutEffect(() => {
    if (submitted) successButtonRef.current?.focus()
  }, [submitted])

  function closeFeedback() {
    submission.current = null
    setOpen(false)
    setError(null)
    setSubmitting(false)
    if (submitted || context === 'privacy') {
      setCategory('idea')
      setMessage('')
      setContactEmail(user?.email ?? '')
      setSubmitted(false)
    }
    setContext('product')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submission.current || message.trim().length < 10) return
    const request = Symbol()
    submission.current = request
    setSubmitting(true)
    setError(null)
    try {
      await submitFeedback({
        category,
        message: message.trim(),
        contact_email: contactEmail.trim() || undefined,
        page_path: feedbackPagePath(location.pathname),
      })
      if (submission.current === request) setSubmitted(true)
    } catch (caught) {
      if (submission.current !== request) return
      const defaultError = context === 'privacy'
        ? 'Could not send your privacy question. Please try again.'
        : 'Could not send your feedback. Please try again.'
      const caughtMessage = caught instanceof Error ? caught.message : ''
      setError(context === 'privacy' && caughtMessage === 'Could not send your feedback. Please try again.'
        ? defaultError
        : caughtMessage || defaultError)
    } finally {
      if (submission.current === request) {
        submission.current = null
        setSubmitting(false)
      }
    }
  }

  const privacyContext = context === 'privacy'

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => { opener.current = triggerRef.current; setOpen(true) }}
        className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-30 h-11 w-11 items-center justify-center gap-2 rounded-full border border-border-theme bg-surface text-sm font-semibold text-content-secondary shadow-sm transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out hover:bg-surface-hover active:scale-[0.95] focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 sm:w-auto sm:px-4 ${open ? 'invisible' : ''} ${primaryFlowVisible ? 'hidden sm:flex' : 'flex'}`}
        aria-haspopup="dialog"
        aria-label="Help and feedback"
        title="Help and feedback"
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Help</span>
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          aria-labelledby="feedback-title"
          aria-modal="true"
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none items-end border-0 bg-transparent p-0 text-content-primary open:flex backdrop:bg-slate-950/40 backdrop:backdrop-blur-xs sm:items-center sm:justify-center sm:p-4"
          onCancel={event => { event.preventDefault(); closeFeedback() }}
          onKeyDown={event => event.stopPropagation()}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeFeedback()
          }}
        >
          <div className="modal-dialog animate-modal-in sm:max-w-lg">
            {submitted ? (
              <div className="px-6 py-10 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-xl font-bold text-emerald-700 dark:text-emerald-300" aria-hidden="true">✓</div>
                <h2 id="feedback-title" className="mt-4 text-xl font-semibold text-content-primary">
                  {privacyContext ? 'Privacy question received' : 'Thanks for the feedback'}
                </h2>
                <p className="mt-2 text-sm text-content-secondary">
                  {privacyContext
                    ? 'Your question has been received. If you included an email, we can reply there.'
                    : 'Your message has been received.'}
                </p>
                <button ref={successButtonRef} type="button" className="btn-primary mt-6" onClick={closeFeedback}>Done</button>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="modal-header">
                  <div>
                    <h2 id="feedback-title" className="text-lg font-semibold text-content-primary">
                      {privacyContext ? 'Ask a privacy question' : 'Help shape TryResumeIQ'}
                    </h2>
                    <p className="mt-1 text-sm text-content-muted">
                      {privacyContext
                        ? 'Ask how TryResumeIQ handles, stores, shares, or deletes your data.'
                        : 'Share an idea, report a problem, or tell us what could be better.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeFeedback}
                    aria-label={privacyContext ? 'Close privacy question' : 'Close feedback'}
                    className="grid h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-full text-xl leading-none text-content-muted hover:bg-surface-hover hover:text-content-primary transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.93] focus:outline-none focus:ring-2 focus:ring-brand-400"
                  >
                    ×
                  </button>
                </div>

                <div className="grid gap-5 px-5 py-5 sm:px-6">
                  {!privacyContext && (
                    <fieldset>
                      <legend className="label">What kind of feedback?</legend>
                      <div className="grid grid-cols-3 gap-2">
                        {CATEGORIES.map((option) => (
                          <label key={option.value} className="cursor-pointer">
                            <input
                              type="radio"
                              name="feedback-category"
                              value={option.value}
                              checked={category === option.value}
                              onChange={() => setCategory(option.value)}
                              className="peer sr-only"
                            />
                            <span className={`peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600 dark:peer-focus-visible:outline-brand-300 grid min-h-11 items-center justify-center gap-2 rounded-full border px-2 text-sm font-semibold transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] ${category === option.value ? 'border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-500 dark:bg-brand-950/60 dark:text-brand-300' : 'border-border-theme-strong bg-surface text-content-secondary hover:border-brand-300 hover:bg-surface-hover'}`}>
                              {option.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  <div>
                    <label htmlFor="feedback-message" className="label">
                      {privacyContext ? 'Your privacy question' : 'Your feedback'}
                    </label>
                    <textarea
                      ref={messageRef}
                      id="feedback-message"
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      className="input min-h-32 resize-y"
                      minLength={10}
                      maxLength={2000}
                      required
                      placeholder={privacyContext
                        ? 'What would you like to know about your data or privacy?'
                        : 'What should we improve?'}
                    />
                    <div className="mt-1 flex justify-between gap-4 text-xs text-content-muted">
                      <span>At least 10 characters</span>
                      <span>{message.length}/2000</span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="feedback-email" className="label">
                      {privacyContext ? 'Email for a reply' : 'Reply email'} <span className="font-normal text-content-muted">(optional)</span>
                    </label>
                    <input
                      id="feedback-email"
                      type="email"
                      value={contactEmail}
                      onChange={(event) => setContactEmail(event.target.value)}
                      className="input"
                      maxLength={320}
                      autoComplete="email"
                      placeholder="you@example.com"
                    />
                  </div>

                  <p className="border-l-2 border-border-theme-strong pl-3 text-xs leading-relaxed text-content-muted">
                    {privacyContext
                      ? 'We include the privacy page as context. Your resume, job description, report IDs, and share links are never attached.'
                      : 'We include this page’s path for context. Your resume and job description are never attached.'}
                  </p>

                  {error && <p role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-sm text-rose-800 dark:text-rose-300">{error}</p>}
                </div>

                <div className="modal-footer">
                  <button type="button" onClick={closeFeedback} className="min-h-11 px-3 py-2 text-sm font-semibold text-content-muted hover:text-content-primary">Cancel</button>
                  <button type="submit" disabled={submitting || message.trim().length < 10} className="btn-primary min-h-11 min-w-32 px-4 py-2.5 text-sm">
                    {submitting ? 'Sending...' : privacyContext ? 'Send question' : 'Send feedback'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </dialog>
      )}
    </>
  )
}