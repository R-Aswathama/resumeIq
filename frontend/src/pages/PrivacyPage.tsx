import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowDown,
  Bot,
  Cookie,
  Database,
  ExternalLink,
  FileText,
  Link2,
  MessageSquareText,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { requestFeedback } from '../components/FeedbackWidget'

const UPDATED_AT = 'November 28, 2026'

const NAV_ITEMS = [
  ['guest-reviews', 'Guest resume builder'],
  ['accounts', 'Accounts and saved work'],
  ['career-tools', 'Career Vault, letters and outreach'],
  ['sharing', 'Report sharing'],
  ['feedback', 'Feedback'],
  ['browser-and-telemetry', 'Cookies and diagnostics'],
  ['providers', 'Who processes your data'],
  ['retention', 'Retention and deletion'],
  ['choices', 'Account deletion and other controls'],
] as const

function PrivacySection({
  id,
  title,
  icon: Icon,
  children,
}: {
  id: string
  title: string
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-b border-slate-200 py-8 first:pt-0 last:border-0 dark:border-slate-800">
      <div className="flex items-center gap-3">
        <Icon className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
        <h2 id={`${id}-heading`} className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h2>
      </div>
      <div className="mt-4 grid gap-4 text-sm leading-7 text-slate-600 dark:text-slate-300">{children}</div>
    </section>
  )
}

function RetentionRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-5">
      <dt className="font-medium text-slate-900 dark:text-slate-100">{label}</dt>
      <dd className="text-slate-600 dark:text-slate-300">{value}</dd>
    </div>
  )
}

function ContentsLinks() {
  return (
    <ul className="mt-2 grid text-sm lg:gap-1">
      {NAV_ITEMS.map(([id, label]) => (
        <li key={id}>
          <a href={`#${id}`} className="inline-flex min-h-11 items-center text-content-secondary hover:text-content-primary hover:underline lg:min-h-8">
            {label}
          </a>
        </li>
      ))}
    </ul>
  )
}

export default function PrivacyPage() {
  return (
    <article className="mx-auto w-full max-w-5xl py-4">
      <header className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-content-primary sm:text-4xl">Privacy</h1>
        <p className="mt-2 text-base text-content-secondary">See what happens to your resume when you build, analyze, or share it.</p>
        <p className="mt-2 text-sm text-content-muted">Last updated {UPDATED_AT}</p>
      </header>

      <nav aria-label="Common privacy questions" className="mt-6 border-y border-border-theme">
        <ul className="grid divide-y divide-border-theme sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            ['guest-reviews', 'Where is my resume saved?', 'Guest drafts stay in this tab. Saved resumes stay in your account.'],
            ['sharing', 'Who can see my report?', 'Reports are private until you create a share link.'],
            ['choices', 'How do I delete my data?', 'Open account settings to review and confirm deletion.'],
          ].map(([id, question, answer]) => (
            <li key={id}>
              <a href={`#${id}`} className="group flex h-full items-start justify-between gap-3 px-2 py-3 hover:bg-surface-subtle focus-visible:outline-brand-600 sm:p-4">
                <div>
                  <span className="block text-sm font-semibold text-content-primary group-hover:underline">{question}</span>
                  <span className="mt-1 block text-sm leading-5 text-content-secondary">{answer}</span>
                </div>
                <ArrowDown className="mt-0.5 size-4 shrink-0 text-brand-700 dark:text-brand-400" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <details className="border-b border-border-theme lg:hidden">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-content-primary">On this page</summary>
        <ContentsLinks />
      </details>

      <div className="mt-10 grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav className="hidden self-start lg:block lg:sticky lg:top-24" aria-label="Privacy notice sections">
          <div className="text-xs font-semibold uppercase text-slate-400 dark:text-slate-500">On this page</div>
          <ContentsLinks />
        </nav>

        <div className="min-w-0">
          <PrivacySection id="guest-reviews" title="Guest resume builder" icon={FileText}>
            <p>
              You can build a resume from scratch and download a PDF without signing in. AI import and job analysis require an account. TryResumeIQ processes the name you enter to start a draft and sends your current resume to its rendering service when you preview or download a PDF. The guest draft stays outside account history. You can return to it while browsing in this tab. Refreshing or closing the tab clears this in-memory copy.
            </p>
            <p>
              If you choose an action that requires sign-in, the editor can keep a copy of your draft in this tab so you can continue with it after signing in. A PDF you download stays on your device until you delete it.
            </p>
            <a href="#accounts" className="w-fit font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-400">See what your account stores</a>
          </PrivacySection>

          <PrivacySection id="accounts" title="Accounts and saved work" icon={UserRound}>
            <p>
              Sign-in is handled by Microsoft. We receive basic account details, such as your email address and display name, and there is no separate TryResumeIQ password.
            </p>
            <p>
              Job analysis requires sign-in. We process your uploaded file or pasted resume text, the job description you paste or link, and relevant Career Vault material when available. Your account stores the extracted resume text, filename, scores, recommendations, and target role and company when identified. The saved report can include excerpts from both the resume and job posting. The original upload is discarded after processing.
            </p>
            <p>
              The resume builder stores the structured resume, suggestions, review decisions, and saved edits in your account. PDF previews and downloads use temporary in-memory caches for rendering.
            </p>
          </PrivacySection>

          <PrivacySection id="career-tools" title="Career Vault, letters and outreach" icon={FileText}>
            <p>
              Career Vault saves notes, imported text, achievement records, and connected coding-profile details in your account. When you sync a profile, TryResumeIQ requests public data from that platform using the handle you supplied. Vault material can inform analysis, resume suggestions, and writing tools.
            </p>
            <p>
              Cover letters and recruiter messages use the selected resume, job details, and any Vault context included in the request. A letter generated for a report with a linked resume document is saved with that document. You can also save a letter from the resume editor. Outreach drafts appear in the studio for you to copy or send through your own email or messaging app.
            </p>
          </PrivacySection>

          <PrivacySection id="sharing" title="Report sharing" icon={Link2}>
            <p>
              Saved reports are private by default. A report becomes externally viewable only when its owner creates a share link. Anyone who has an active link can view that report, so treat the URL as sensitive.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>Share links expire after 24 hours by default.</li>
              <li>You can revoke an active link immediately from the report.</li>
              <li>Shared reports can show the candidate name, scores, and cited passages from the resume and job description. Review these before sharing.</li>
              <li>Shared reports exclude private resume-builder content, saved drafts, sign-in identity, and account controls.</li>
            </ul>
            <Link to="/reports" className="w-fit font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-400">Open saved reports</Link>
          </PrivacySection>

          <PrivacySection id="feedback" title="Feedback" icon={MessageSquareText}>
            <p>
              Feedback submissions store the category, message, optional reply email, the page where you sent it, and submission time. If you are signed in, the feedback is associated with your account and removed when that account is deleted. Your resume, job description, reports, and share links are never attached automatically. Guest feedback is not linked to a later account.
            </p>
          </PrivacySection>

          <PrivacySection id="browser-and-telemetry" title="Cookies and diagnostics" icon={Cookie}>
            <p>
              TryResumeIQ uses essential cookies to keep sign-in secure and maintain your session. This tab can keep the job text or posting URL for the report or tailored copy you opened. When you open a report in the editor, this tab can also hold suggestions, highlighted text, or edits you just applied. Signing out or deleting your account clears these job details and editor handoffs from this tab. A signed-in session lasts up to seven days unless you sign out earlier. We do not use advertising cookies or build advertising profiles.
            </p>
            <p>
              For signed-in edits, this browser can keep a recovery copy of unsaved resume content and formatting. Saving or discarding the backup clears it. When the editor next reads a backup more than seven days old, it removes it. Clear site data in your browser to remove local copies from this device.
            </p>
            <p>
              We collect limited diagnostic information about feature use, performance, and errors to operate and improve the service. We exclude submitted resume and job-description text, feedback messages, share links, email addresses, and candidate names from these records. Diagnostic records are normally retained for up to 30 days.
            </p>
          </PrivacySection>

          <PrivacySection id="providers" title="Who processes your data" icon={Bot}>
            <p>Some features require trusted external services to process data on TryResumeIQ&apos;s behalf:</p>
            <ul className="list-disc space-y-2 pl-5">
              <li>When the service uses Microsoft Azure OpenAI, it sends relevant resume text, job details, and any included Vault material to generate analysis, suggestions, or drafts. Offline demo analysis uses local rules.</li>
              <li>Microsoft and the sign-in method you choose process the information needed to authenticate your account.</li>
              <li>Microsoft Azure hosts TryResumeIQ and stores the account data you choose to save.</li>
              <li>If you submit a job-posting URL, that website receives a request to retrieve the page.</li>
            </ul>
            <p>
              Microsoft&apos;s handling of data within its services is described in the{' '}
              <a href="https://privacy.microsoft.com/privacystatement" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300">
                Microsoft Privacy Statement <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>.
            </p>
          </PrivacySection>

          <PrivacySection id="retention" title="Retention and deletion" icon={Database}>
            <dl className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              <RetentionRow label="Guest draft" value="Held in memory while you browse in this tab, with tab storage for a sign-in handoff you start." />
              <RetentionRow label="Job details in this tab" value="Scoped to the current account and document. Cleared on sign-out or account deletion in this tab." />
              <RetentionRow label="Signed-in session" value="Up to 7 days, or until logout, revocation, or account deletion." />
              <RetentionRow label="Share link" value="View access lasts 24 hours by default or until you revoke it." />
              <RetentionRow label="Reports, resumes and Vault" value="Retained while your account exists, then removed through account deletion." />
              <RetentionRow label="Generated PDF" value="Generated on demand. The rendering services can reuse an in-memory PDF for 30 minutes. Downloads are under your control." />
              <RetentionRow label="Operational records" value="Normally retained for up to 30 days." />
              <RetentionRow label="Backup copies" value="May remain for up to 7 days after deletion before aging out automatically." />
              <RetentionRow label="Feedback" value="Retained for product review with no automatic expiry; signed-in feedback is removed with the account." />
            </dl>
          </PrivacySection>

          <PrivacySection id="choices" title="Account deletion and other controls" icon={ShieldCheck}>
            <p>Deleting your account removes your profile, saved reports, resumes and letters, Career Vault, share links, sessions, and signed-in feedback.</p>
            <Link to="/account#account-deletion" className="btn-outline w-fit">
              <Trash2 className="size-4" aria-hidden="true" /> Review account deletion
            </Link>
            <p>
              Backups and diagnostic records expire on their own schedules. <a href="#retention" className="font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-400">See retention periods</a>.
              Guest feedback is separate from your account. Contact us for help locating or removing it.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>Use the guest builder to create a resume from scratch without starting a saved analysis.</li>
              <li>Review AI suggestions before applying them to a saved resume.</li>
              <li>Revoke report share links at any time before they expire.</li>
              <li>Sign out to revoke your current session.</li>
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" onClick={() => requestFeedback('other', 'privacy')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                <MessageSquareText className="h-4 w-4" aria-hidden="true" /> Ask a privacy question
              </button>
            </div>
          </PrivacySection>
        </div>
      </div>
    </article>
  )
}
