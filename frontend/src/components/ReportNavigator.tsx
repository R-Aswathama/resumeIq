import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'

export interface ReportNavItem {
  id: string
  label: string
}

export default function ReportNavigator({
  items,
  activeId,
  onSelect,
}: {
  items: ReportNavItem[]
  activeId: string
  onSelect: (id: string) => void
}) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const pendingFocusId = useRef<string | null>(null)
  const itemIds = items.map((item) => item.id).join('|')

  useEffect(() => {
    if (pendingFocusId.current !== activeId) return
    const index = items.findIndex((item) => item.id === activeId)
    buttonRefs.current[index]?.focus()
    pendingFocusId.current = null
  }, [activeId, itemIds])
  const linkClass = (id: string) =>
    `whitespace-nowrap rounded-md px-1.5 py-2 text-sm font-medium transition ${
      activeId === id
        ? 'bg-brand-50 text-brand-700'
        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
    }`

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = items.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    pendingFocusId.current = items[nextIndex].id
    onSelect(items[nextIndex].id)
  }

  return (
    <div className="sticky top-16 z-10 -mx-1 w-auto min-w-0 overflow-x-auto border-y border-slate-200 bg-slate-50/95 px-1 py-2 backdrop-blur" role="tablist" aria-label="Report sections">
      <div className="flex min-w-max items-center px-1">
        <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">Report view</span>
        {items.map((item, index) => (
          <button
            key={item.id}
            ref={(element) => { buttonRefs.current[index] = element }}
            id={`report-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={activeId === item.id}
            aria-controls={`report-panel-${item.id}`}
            tabIndex={activeId === item.id ? 0 : -1}
            className={linkClass(item.id)}
            onClick={() => onSelect(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}