export const WORKSPACE_PATH = '/dashboard?view=all'
export const ANALYZE_LABEL = 'Analyze resume'
export const ANALYZE_PATH = '/analyze'

export const writingTools = {
  coverLetter: { path: '/cover-letter', label: 'Cover letter' },
  outreach: { path: '/outreach', label: 'Recruiter outreach' },
} as const

export function isFullWorkspaceView(search: string) {
  const params = new URLSearchParams(search)
  return ['view', 'tag', 'company'].some(key => params.has(key))
}
