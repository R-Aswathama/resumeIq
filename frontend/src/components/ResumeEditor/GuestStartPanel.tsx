import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { createGuestResume } from '../../api/client'
import { getResumeBuilderStartPath, INVALID_RESUME_START_NOTICE } from '../../resumeBuilderEntry'
import type { GuestResumeDocument } from '../../types'

export default function GuestStartPanel({ onReady, invalidStart, accountAvailable }: {
  onReady: (created: GuestResumeDocument) => void
  invalidStart: boolean
  accountAvailable: boolean
}) {
  const { signIn } = useAuth()
  const [fullName, setFullName] = useState('')
  const [working, setWorking] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  async function startFromScratch() {
    const candidateName = fullName.trim()
    if (!candidateName || working) return
    setWorking(true)
    setStartError(null)
    try {
      onReady(await createGuestResume(candidateName))
    } catch (caught) {
      setStartError(caught instanceof Error ? caught.message : 'Could not create this resume.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <section aria-labelledby="guest-start-title" className="mx-auto w-full max-w-2xl py-4 sm:py-8">
      <h1 id="guest-start-title" className="text-2xl font-bold tracking-tight text-content-primary sm:text-3xl">Build and download a resume</h1>
      <p className="mt-2 text-base leading-relaxed text-content-secondary">
        Start with your name, add your experience, and download a free PDF without signing in.
      </p>
      {invalidStart && <p className="mt-3 text-sm text-content-secondary">{INVALID_RESUME_START_NOTICE}</p>}

      <form className="mt-6" onSubmit={event => { event.preventDefault(); void startFromScratch() }}>
        <label htmlFor="guest-full-name" className="label">Full name</label>
        <input id="guest-full-name" className="input min-h-11 w-full max-w-md"
          value={fullName} maxLength={200} autoComplete="name" required readOnly={working}
          onChange={event => { setFullName(event.target.value); setStartError(null) }} />
        {startError && <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{startError}</p>}
        <div className="mt-4">
          <button type="submit" disabled={!fullName.trim() || working} aria-busy={working} className="btn-primary min-h-11">
            {working && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {working ? 'Creating resume…' : 'Create resume and continue'}
          </button>
        </div>
      </form>

      <section aria-labelledby="guest-account-methods" className="mt-8 border-t border-border-theme pt-5">
        <h2 id="guest-account-methods" className="text-base font-semibold text-content-primary">Start with saved material</h2>
        <p id="guest-account-access" className="mt-1 text-sm text-content-secondary">
          {accountAvailable ? 'Sign-in required for these options.' : 'Account options are temporarily unavailable.'}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-6">
          <button type="button" disabled={!accountAvailable || working} aria-describedby="guest-account-access"
            onClick={() => signIn(getResumeBuilderStartPath(true, 'upload'))}
            className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-brand-700 hover:underline disabled:opacity-60 dark:text-brand-300">
            Import an existing resume
          </button>
          <button type="button" disabled={!accountAvailable || working} aria-describedby="guest-account-access"
            onClick={() => signIn(getResumeBuilderStartPath(true, 'vault'))}
            className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-brand-700 hover:underline disabled:opacity-60 dark:text-brand-300">
            Start from Career Vault
          </button>
        </div>
      </section>
      <Link to="/resume-editor" className="mt-4 inline-flex min-h-11 items-center text-sm text-content-secondary underline underline-offset-4">
        Open saved resumes
      </Link>
    </section>
  )
}
