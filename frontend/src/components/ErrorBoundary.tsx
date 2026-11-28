import { Component, type ReactNode } from 'react'
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'

interface ErrorBoundaryProps {
  children: ReactNode
  resetKey: string
  pageName: string
  guestEditor: boolean
  signedIn: boolean
  workspace: boolean
}

interface ErrorBoundaryState {
  hasError: boolean
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
  }

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  public override componentDidUpdate(previous: ErrorBoundaryProps) {
    if (this.state.hasError && previous.resetKey !== this.props.resetKey) this.retry()
  }

  private retry = () => this.setState({ hasError: false })

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          aria-live="assertive"
          className="mx-auto my-12 max-w-lg rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center shadow-lg shadow-rose-500/5 backdrop-blur-md"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
            Could not display this {this.props.pageName}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {this.props.guestEditor ? 'Try reopening the editor in this tab. Refreshing can discard guest edits.'
              : 'Try opening this view again.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.retry}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </button>
            <Link
              to={this.props.signedIn ? (this.props.workspace ? '/analyze' : '/dashboard') : '/'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700/60 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {this.props.signedIn ? (this.props.workspace ? 'Open Analyzer' : 'Go to workspace') : 'Go to home'}
            </Link>
          </div>
        </section>
      )
    }

    return this.props.children
  }
}
