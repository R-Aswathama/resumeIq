import { useState } from 'react'
import { ClipboardPaste, ExternalLink, Info, Link2 } from 'lucide-react'
import { isSafeHttpUrl, type JdUrlFallbackInfo } from '../jobUrlFallback'

interface JdUrlFallbackBannerProps {
  fallback: JdUrlFallbackInfo
  onPasteText: (text: string) => void
  onTryUrlAgain?: () => void
  compact?: boolean
}

export default function JdUrlFallbackBanner({
  fallback,
  onPasteText,
  onTryUrlAgain,
  compact = false,
}: JdUrlFallbackBannerProps) {
  const [clipboardHint, setClipboardHint] = useState<string | null>(null)
  const canOpenLink = isSafeHttpUrl(fallback.sourceUrl)

  async function handlePasteClipboard() {
    setClipboardHint(null)
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      setClipboardHint('Clipboard shortcut unavailable here. Click inside the box below and press Cmd/Ctrl+V.')
      return
    }
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) {
        setClipboardHint('Your clipboard is empty. Copy the job text from the job page first, then paste below.')
        return
      }
      onPasteText(text)
    } catch {
      setClipboardHint('Browser blocked direct clipboard access. Click inside the box below and press Cmd/Ctrl+V.')
    }
  }

  const headline = fallback.board
    ? `${fallback.board} requires login or blocks automated reading.`
    : "We couldn't read that job link automatically."

  return (
    <div
      role="alert"
      aria-label="Job link switched to paste text"
      className={`rounded-xl border border-amber-300/90 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 ${
        compact ? 'p-3 text-xs' : 'p-3.5 text-xs sm:text-sm'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="font-semibold text-amber-950 dark:text-amber-100">{headline}</p>
            <p className="mt-0.5 text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
              Switched to <strong>Paste text</strong> for you. Copy the job description from the posting and paste it below. Your resume and settings are still here.
            </p>
          </div>

          {(fallback.company || fallback.role) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {fallback.company && (
                <span className="inline-flex items-center rounded-full border border-amber-300/80 dark:border-amber-700/70 bg-white/80 dark:bg-slate-900/70 px-2.5 py-0.5 text-[11px] font-medium text-amber-950 dark:text-amber-200">
                  Company: <strong className="ml-1 font-semibold">{fallback.company}</strong>
                </span>
              )}
              {fallback.role && (
                <span className="inline-flex items-center rounded-full border border-amber-300/80 dark:border-amber-700/70 bg-white/80 dark:bg-slate-900/70 px-2.5 py-0.5 text-[11px] font-medium text-amber-950 dark:text-amber-200">
                  Role: <strong className="ml-1 font-semibold">{fallback.role}</strong>
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => void handlePasteClipboard()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Paste from clipboard</span>
            </button>
            {canOpenLink && (
              <a
                href={fallback.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-white/90 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-amber-950 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open job link</span>
              </a>
            )}
            {onTryUrlAgain && (
              <button
                type="button"
                onClick={onTryUrlAgain}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-900/80 dark:text-amber-300 hover:underline cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Use a different link</span>
              </button>
            )}
          </div>

          {clipboardHint && (
            <p className="text-[11px] font-medium text-amber-900 dark:text-amber-300">{clipboardHint}</p>
          )}
        </div>
      </div>
    </div>
  )
}
