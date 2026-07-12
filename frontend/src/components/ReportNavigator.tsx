import { useEffect, useState } from 'react'

export interface ReportNavItem {
  id: string
  label: string
}

export default function ReportNavigator({ items }: { items: ReportNavItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? '')
  const itemIds = items.map((item) => item.id).join('|')

  useEffect(() => {
    if (!items.length || !('IntersectionObserver' in window)) return

    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((section): section is HTMLElement => section !== null)

    if (!sections.length) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible?.target.id) setActiveId(visible.target.id)
      },
      { rootMargin: '-80px 0px -65% 0px', threshold: [0, 0.25, 0.6] },
    )

    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [itemIds])

  const linkClass = (id: string) =>
    `whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition ${
      activeId === id
        ? 'bg-brand-50 text-brand-700'
        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
    }`

  return (
    <>
      <nav className="-mx-1 w-full min-w-0 overflow-x-auto pb-1 lg:hidden" aria-label="Report sections">
        <div className="flex min-w-max items-center gap-1 px-1">
          <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Jump to</span>
          {items.map((item) => (
            <a key={item.id} href={`#${item.id}`} className={linkClass(item.id)} aria-current={activeId === item.id ? 'location' : undefined} onClick={() => setActiveId(item.id)}>
              {item.label}
            </a>
          ))}
        </div>
      </nav>

      <aside className="hidden lg:block">
        <nav className="sticky top-20 rounded-lg border border-slate-200 bg-white p-3 shadow-sm" aria-label="Report sections">
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">On this report</p>
          <div className="grid gap-1">
            {items.map((item) => (
              <a key={item.id} href={`#${item.id}`} className={linkClass(item.id)} aria-current={activeId === item.id ? 'location' : undefined} onClick={() => setActiveId(item.id)}>
                {item.label}
              </a>
            ))}
          </div>
        </nav>
      </aside>
    </>
  )
}