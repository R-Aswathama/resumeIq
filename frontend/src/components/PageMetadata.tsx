import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { ANALYZE_LABEL, ANALYZE_PATH, isFullWorkspaceView, writingTools } from '../routes'

const HOME_METADATA = {
  title: 'TryResumeIQ | Resume Builder & Job-Specific Feedback',
  description: 'Build a resume from scratch with guided sections and a PDF preview, or check an existing resume against a job description. Free guest PDF downloads.',
}
const BUILDER_METADATA = {
  title: 'Free Resume Builder for Students | TryResumeIQ',
  description: 'Create your resume one section at a time. Add education, projects, and skills, preview your PDF, and download without an account. No work experience required.',
}

const VAULT_METADATA = {
  title: 'Career Vault | TryResumeIQ',
  description: 'Sync Codeforces, LeetCode, and GeeksforGeeks handles alongside hackathons, system design labs, and quantified project achievements.',
}
const ANALYZE_METADATA = {
  title: `${ANALYZE_LABEL} | TryResumeIQ`,
  description: 'Match your resume against a real job description and pull missing proof directly from your Career Vault.',
}

const publicMetadata: Record<string, typeof HOME_METADATA> = {
  '/': HOME_METADATA,
  '/resume-builder': BUILDER_METADATA,
  '/vault': VAULT_METADATA,
  [ANALYZE_PATH]: ANALYZE_METADATA,
}

const pageLabels: Record<string, string> = {
  '/login': 'Sign in',
  '/privacy': 'Privacy',
  '/settings': 'Account settings',
  '/account': 'Account',
  '/reports': 'Reports',
  '/resume-editor': 'Workspace',
  '/resume-editor/new': 'Create a resume',
  '/resume-editor/guest': 'Guest resume editor',
  '/review': 'Resume review',
  [writingTools.coverLetter.path]: writingTools.coverLetter.label,
  [writingTools.outreach.path]: writingTools.outreach.label,
}

function routeLabel(path: string, search: string) {
  if (path === '/dashboard') return isFullWorkspaceView(search) ? 'Workspace' : 'Recent work'
  if (/^\/resume\/[^/]+$|^\/report\/[^/]+\/resume$/.test(path)) return 'Resume editor'
  if (/^\/report\/[^/]+$/.test(path)) return 'Readiness report'
  if (/^\/(share|showcase)\/[^/]+$/.test(path)) return 'Shared report'
  return pageLabels[path] ?? 'Page not found'
}

export default function PageMetadata() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    const publicPath = pathname.replace(/\/+$/, '') || '/'
    const builderPage = publicPath === '/resume-builder'
    const metadata = publicMetadata[publicPath] ?? {
      title: `${routeLabel(publicPath, search)} | TryResumeIQ`,
      description: 'Build resumes and review job-specific feedback with TryResumeIQ.',
    }
    document.title = metadata.title
    for (const [selector, content] of [
      ['meta[name="description"]', metadata.description],
      ['meta[property="og:title"]', metadata.title],
      ['meta[property="og:description"]', metadata.description],
    ]) {
      document.querySelector(selector)?.setAttribute('content', content)
    }
    if (publicPath === '/' || builderPage) {
      const canonical = document.createElement('link')
      canonical.rel = 'canonical'
      canonical.href = `https://tryresumeiq.com${builderPage ? '/resume-builder' : '/'}`
      document.head.appendChild(canonical)
      return () => canonical.remove()
    }
  }, [pathname, search])
  return null
}
