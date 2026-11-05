interface ResumePreviewProps {
  url: string | null
  status: 'idle' | 'updating' | 'current' | 'error'
  pageCount: 1 | 2 | null
  warning: string | null
  error: string | null
  onRetry: () => void
}

export default function ResumePreview({ url, status, pageCount, warning, error, onRetry }: ResumePreviewProps) {
  const statusText = status === 'updating'
    ? 'Updating preview...'
    : status === 'current'
      ? 'Preview current'
      : status === 'error'
        ? url ? 'Preview out of date' : 'Preview unavailable'
        : url ? 'Preview out of date' : 'Waiting for preview'
  const showingEarlierPreview = Boolean(url) && status !== 'current'

  return (
    <section aria-label="Resume preview" className="card flex min-w-0 flex-col overflow-hidden h-full">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 shrink-0">
        <div>
          <h2 className="journey-subheading">Exact PDF preview</h2>
          <p className={`journey-copy ${status === 'error' ? 'text-rose-700 dark:text-rose-400' : ''}`} role="status" aria-label="PDF preview status" aria-live="polite" aria-atomic="true">
            {statusText}
          </p>
        </div>
        {pageCount && (
          <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${pageCount === 2 ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-200' : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'}`}>
            {pageCount} {pageCount === 1 ? 'page' : 'pages'}
          </span>
        )}
      </div>
      {showingEarlierPreview && (
        <p className="journey-copy border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-5 py-3 shrink-0" role="note">
          Showing the last successful preview. It may not include your latest edits.
        </p>
      )}
      {warning === 'two_pages' && (
        <p className="border-b border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 px-4 py-2 text-sm text-amber-800 dark:text-amber-200 shrink-0">
          This resume is two pages. One page is preferred, but two pages are allowed.
        </p>
      )}
      {error && (
        <div className="border-b border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 px-5 py-3 text-sm leading-6 text-rose-800 dark:text-rose-200 shrink-0" role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry} className="journey-btn-secondary mt-2">Retry preview</button>
        </div>
      )}
      {url ? (
        <div className="bg-slate-100 dark:bg-slate-950 p-3 sm:p-4 transition-colors flex-1 min-h-0 flex flex-col">
          <iframe
            title="Resume PDF preview"
            src={`${url}#toolbar=0&navpanes=0`}
            className="w-full flex-1 min-h-0 border border-slate-300 dark:border-slate-800 bg-white shadow-sm"
          />
        </div>
      ) : (
        <div className="journey-copy grid flex-1 min-h-[26rem] place-items-center bg-slate-50 dark:bg-slate-950 px-6 text-center">
          {status === 'error'
            ? 'The preview is unavailable. Your edits are still in the editor.'
            : status === 'idle'
              ? 'Enter your full name to generate a preview.'
              : 'Preparing your exact PDF preview...'}
        </div>
      )}
      {url && (
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-center shrink-0">
          <a href={url} target="_blank" rel="noreferrer" className="journey-btn-quiet">
            {status === 'current' ? 'Open preview in a new tab' : 'Open last preview in a new tab'}
          </a>
        </div>
      )}
    </section>
  )
}
