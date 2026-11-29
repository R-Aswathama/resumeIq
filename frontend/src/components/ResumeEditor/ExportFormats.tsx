import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, LoaderCircle } from 'lucide-react'

export default function ExportFormats({ downloading, onDownload }: { downloading: boolean; onDownload: () => void }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  return (
    <div ref={container} className="relative" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        event.stopPropagation()
        setOpen(false)
        trigger.current?.focus()
      }
    }}>
      <button ref={trigger} type="button" aria-label="More export formats" title="More export formats"
        aria-expanded={open} aria-controls={id} aria-busy={downloading} onClick={() => setOpen(!open)}
        className="journey-btn-secondary !min-h-11 min-w-11 !p-2">
        {downloading ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
      </button>
      <div id={id} hidden={!open} className="absolute right-0 top-full mt-1 w-max rounded-lg border border-border-theme bg-surface p-1 shadow-lg">
        <button type="button" disabled={downloading} onClick={() => {
          setOpen(false)
          trigger.current?.focus()
          onDownload()
        }} className="min-h-11 rounded-md px-3 text-sm text-content-primary hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-brand-600">
          Download Word (.docx)
        </button>
      </div>
    </div>
  )
}
