interface ResumePreviewProps {
  url: string | null
  status: 'idle' | 'updating' | 'current' | 'error'
  pageCount: 1 | 2 | null
  warning: string | null
  error: string | null
  onRetry: () => void
}

export default function ResumePreview({ url, status, pageCount, warning, error, onRetry }: ResumePreviewProps) {
  return (
    <section className="flex min-h-[38rem] flex-col border border-slate-200 bg-slate-100 lg:sticky lg:top-20 lg:h-[calc(100vh-6rem)]">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Exact PDF preview</h2>
          <p className="text-xs text-slate-500" role="status" aria-live="polite">
            {status === 'updating' ? 'Updating preview...' : status === 'current' ? 'Preview current' : 'Waiting for preview'}
          </p>
        </div>
        {pageCount && (
          <span className={`text-xs font-semibold ${pageCount === 2 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {pageCount} {pageCount === 1 ? 'page' : 'pages'}
          </span>
        )}
      </div>
      {warning === 'two_pages' && (
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          This resume is two pages. One page is preferred, but two pages are allowed.
        </p>
      )}
      {error && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
          {error}{' '}
          <button type="button" onClick={onRetry} className="font-semibold underline">Retry</button>
        </div>
      )}
      {url ? (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-200 p-3">
          <iframe
            title="Resume PDF preview"
            src={url}
            className="aspect-[17/22] h-full max-w-full border border-slate-300 bg-white shadow-sm"
          />
        </div>
      ) : (
        <div className="grid flex-1 place-items-center px-6 text-center text-sm text-slate-500">
          The exact preview will appear after the first render completes.
        </div>
      )}
      {url && (
        <a href={url} target="_blank" rel="noreferrer" className="border-t border-slate-200 bg-white px-4 py-2 text-center text-sm font-medium text-brand-700">
          Open preview in a new tab
        </a>
      )}
    </section>
  )
}
