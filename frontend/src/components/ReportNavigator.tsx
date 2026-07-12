import { useEffect, useState } from 'react'

export interface ReportNavItem {
  id: string
  label: string
}

export default function ReportNavigator({ items }: { items: ReportNavItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? '')
  const itemIds = items.map((item) => item.id).join('|')

  useEffect(() => {
    if (!items.length) return

    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((section): section is HTMLElement => section !== null)

    if (!sections.length) return

    let frameId = 0
    const updateActiveId = () => {
      frameId = 0
      const passedSections = sections.filter((section) => section.getBoundingClientRect().top <= 144)
      setActiveId((passedSections[passedSections.length - 1] ?? sections[0]).id)
    }
    const handleScroll = () => {
      if (!frameId) frameId = window.requestAnimationFrame(updateActiveId)
    }

    updateActiveId()
    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', handleScroll)
    return () => {
      window.cancelAnimationFrame(frameId)
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
    }
  }, [itemIds])

  const linkClass = (id: string) =>
    `whitespace-nowrap rounded-md px-1.5 py-2 text-sm font-medium transition ${
      activeId === id
        ? 'bg-brand-50 text-brand-700'
        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
    }`

  return (
    <nav className="sticky top-16 z-10 -mx-1 w-auto min-w-0 overflow-x-auto border-y border-slate-200 bg-slate-50/95 px-1 py-2 backdrop-blur" aria-label="Report sections">
      <div className="flex min-w-max items-center px-1">
        <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">On this report</span>
        {items.map((item) => (
          <a key={item.id} href={`#${item.id}`} className={linkClass(item.id)} aria-current={activeId === item.id ? 'location' : undefined} onClick={() => setActiveId(item.id)}>
            {item.label}
          </a>
        ))}
      </div>
    </nav>
  )
}