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
    <section aria-label="Resume preview" className="card flex min-w-0 flex-col overflow-hidden">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
        <div>
          <h2 className="journey-subheading">Exact PDF preview</h2>
          <p className={`journey-copy ${status === 'error' ? 'text-rose-700' : ''}`} role="status" aria-label="PDF preview status" aria-live="polite" aria-atomic="true">
            {statusText}
          </p>
        </div>
        {pageCount && (
          <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${pageCount === 2 ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
            {pageCount} {pageCount === 1 ? 'page' : 'pages'}
          </span>
        )}
      </div>
      {showingEarlierPreview && (
        <p className="journey-copy border-b border-slate-200 bg-slate-50 px-5 py-3" role="note">
          Showing the last successful preview. It may not include your latest edits.
        </p>
      )}
      {warning === 'two_pages' && (
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          This resume is two pages. One page is preferred, but two pages are allowed.
        </p>
      )}
      {error && (
        <div className="border-b border-rose-200 bg-rose-50 px-5 py-3 text-sm leading-6 text-rose-800" role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry} className="journey-btn-secondary mt-2">Retry preview</button>
        </div>
      )}
      {url ? (
        <div className="bg-slate-100 p-4">
          <iframe
            title="Resume PDF preview"
            src={`${url}#zoom=page-fit`}
            className="aspect-[17/22] w-full border border-slate-300 bg-white shadow-sm"
          />
        </div>
      ) : (
        <div className="journey-copy grid min-h-[26rem] place-items-center bg-slate-50 px-6 text-center">
          {status === 'error'
            ? 'The preview is unavailable. Your edits are still in the editor.'
            : status === 'idle'
              ? 'Enter your full name to generate a preview.'
              : 'Preparing your exact PDF preview...'}
        </div>
      )}
      {url && (
        <div className="border-t border-slate-200 bg-white px-3 py-2 text-center">
          <a href={url} target="_blank" rel="noreferrer" className="journey-btn-quiet">
            {status === 'current' ? 'Open preview in a new tab' : 'Open last preview in a new tab'}
          </a>
        </div>
      )}
    </section>
  )
}
