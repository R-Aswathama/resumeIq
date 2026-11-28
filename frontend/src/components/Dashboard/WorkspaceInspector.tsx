import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

const narrowScreen = '(width < 64rem)'

type InspectorProps = {
  children: ReactNode
  onClose: () => void
  onBrowse: (event: KeyboardEvent<HTMLElement>) => void
}

export default function WorkspaceInspector({ children, onClose, onBrowse }: InspectorProps) {
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia?.(narrowScreen).matches ?? false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const media = window.matchMedia?.(narrowScreen)
    if (!media) return
    const update = () => setIsNarrow(media.matches)
    update()
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      closeRef.current?.focus()
      return
    }
    dialog.showModal()
    return () => dialog.close()
  }, [isNarrow])

  function dismiss() {
    dialogRef.current?.close()
    onClose()
  }

  const content = (
    <>
      <header className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-zinc-800">
        <h2 className="text-sm font-semibold">Details</h2>
        <button type="button" ref={closeRef} id="close-workspace-details" onClick={dismiss} onKeyDown={isNarrow ? undefined : onBrowse} aria-label="Close details"
          className="grid size-11 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-brand-600 dark:hover:bg-zinc-800">
          <X className="size-4" aria-hidden="true" />
        </button>
      </header>
      {children}
    </>
  )

  if (isNarrow) {
    return (
      <dialog id="workspace-inspector" ref={dialogRef} aria-label="Item details" onCancel={event => {
          event.preventDefault()
          dismiss()
        }}
        onClick={event => { if (event.target === event.currentTarget) dismiss() }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-slate-950/45">
        <div className="ml-auto h-full w-[calc(100%-1.5rem)] max-w-md overflow-y-auto overscroll-contain bg-white p-5 text-slate-900 shadow-xl dark:bg-zinc-900 dark:text-white">
          {content}
        </div>
      </dialog>
    )
  }

  return (
    <aside id="workspace-inspector" aria-label="Selected item details" className="min-w-0 overflow-y-auto bg-white p-6 text-slate-900 dark:bg-zinc-900 dark:text-white lg:col-span-5">
      {content}
    </aside>
  )
}
