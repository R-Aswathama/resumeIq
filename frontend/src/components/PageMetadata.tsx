import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const HOME_METADATA = {
  title: 'TryResumeIQ | Resume Builder & Job-Specific Feedback',
  description: 'Build a resume from scratch with guided sections and a PDF preview, or check an existing resume against a job description. Free guest PDF downloads.',
}
const BUILDER_METADATA = {
  title: 'Free Resume Builder for Students | TryResumeIQ',
  description: 'Create your resume one section at a time. Add education, projects, and skills, preview your PDF, and download without an account. No work experience required.',
}

export default function PageMetadata() {
  const { pathname } = useLocation()
  useEffect(() => {
    const publicPath = pathname.replace(/\/+$/, '') || '/'
    const builderPage = publicPath === '/resume-builder'
    const metadata = builderPage ? BUILDER_METADATA : HOME_METADATA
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
  }, [pathname])
  return null
}
