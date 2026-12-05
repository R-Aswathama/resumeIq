import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useWritingStudio } from '../pages/WritingStudioLayout'
import { WORKSPACE_PATH, writingTools } from '../routes'

export default function WritingStudioNav({ otherTool }: { otherTool: keyof typeof writingTools }) {
  const { documentSearch, linkState } = useWritingStudio()
  const { path, label } = writingTools[otherTool]
  return (
    <nav aria-label="Studio navigation" className="mb-3 flex flex-wrap items-center justify-between gap-x-4 border-b border-border-theme">
      <Link to={WORKSPACE_PATH} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-content-secondary hover:text-content-primary">
        <ArrowLeft className="size-4" aria-hidden="true" /> Workspace
      </Link>
      <Link to={path + documentSearch} state={linkState} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 dark:text-brand-400">
        {label} →
      </Link>
    </nav>
  )
}
