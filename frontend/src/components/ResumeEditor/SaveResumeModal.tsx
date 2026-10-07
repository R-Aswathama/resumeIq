import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { FileText, LoaderCircle, X } from 'lucide-react'

interface SaveResumeModalProps {
  isOpen: boolean
  initialName: string
  saving: boolean
  onClose: () => void
  onSave: (name: string) => Promise<void> | void
}

export default function SaveResumeModal({
  isOpen,
  initialName,
  saving,
  onClose,
  onSave,
}: SaveResumeModalProps) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      setName(initialName)
      setError(null)
      // Focus and select the input text when modal opens
      requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus()
          inputRef.current.select()
        }
      })
    }
  }, [initialName, isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, saving])

  if (!isOpen) return null

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Please give your resume a name.')
      return
    }
    if (trimmed.length > 120) {
      setError('Resume name must be 120 characters or fewer.')
      return
    }
    setError(null)
    onSave(trimmed)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-resume-dialog-title"
        aria-describedby="save-resume-dialog-desc"
        className="max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-border-theme bg-surface p-6 shadow-2xl transition-all"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="save-resume-dialog-title" className="text-lg font-bold text-content-primary">
                Name your resume
              </h2>
              <p id="save-resume-dialog-desc" className="text-xs sm:text-sm text-content-muted">
                Give your resume a name to easily identify it in your account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            title="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border-theme-strong bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form className="mt-5 grid gap-4" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="resume-name-input" className="block text-sm font-medium text-content-secondary mb-1.5">
              Resume name
            </label>
            <input
              ref={inputRef}
              id="resume-name-input"
              type="text"
              className="input text-base sm:text-sm w-full"
              placeholder="e.g. Software Engineer 2026"
              maxLength={120}
              value={name}
              disabled={saving}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError(null)
              }}
            />
            {error && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="mt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="journey-btn-secondary !min-h-9 !py-1.5 !px-3.5 text-xs sm:text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="journey-btn-primary !min-h-9 !py-1.5 !px-4 text-xs sm:text-sm"
            >
              {saving ? (
                <>
                  <LoaderCircle className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                'Save'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
