import type { ReactNode } from 'react'

export default function WorkspaceInspector({ children }: { children: ReactNode }) {
  return (
    <aside id="workspace-inspector" aria-label="Selected item details"
      className="min-w-0 overflow-y-auto border-t border-border-theme bg-surface p-4 text-content-primary lg:col-span-5 lg:border-t-0 lg:p-6">
      {children}
    </aside>
  )
}
