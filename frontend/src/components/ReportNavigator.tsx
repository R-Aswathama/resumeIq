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
    <div
      className="sticky top-16 z-20 w-full min-w-0 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90"
      role="tablist"
      aria-label="Report sections"
    >
      <div className="flex min-w-max items-center gap-1 px-1">
        <span className="mr-2 hidden shrink-0 pl-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 sm:inline">
          Sections
        </span>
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
            className="journey-tab"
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