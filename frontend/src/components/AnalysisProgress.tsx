export default function AnalysisProgress({ loading, longWait = false }: { loading: boolean; longWait?: boolean }) {
  if (!loading) return null

  return (
    <div id="analysis-status" role="status" aria-label="Analysis progress" aria-atomic="true"
      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-sm font-semibold text-slate-900 dark:text-white">
        {longWait ? 'Still waiting for your report' : 'Preparing your readiness review'}
      </p>
      <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
        Keep this page open. Your report will open when it is ready.
      </p>
    </div>
  )
}
