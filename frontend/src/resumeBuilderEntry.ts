export type ResumeStartMethod = 'scratch' | 'upload' | 'vault'

export const INVALID_RESUME_START_NOTICE = "That starting option isn't supported. Choose how you want to start."

export function getResumeBuilderStartPath(signedIn: boolean, method: ResumeStartMethod = 'scratch'): string {
  return `/resume-editor/${signedIn ? 'new' : 'guest'}?start=${method}`
}

export function parseResumeStartIntent(search: string): {
  method: ResumeStartMethod | null
  invalid: boolean
  key: string
} {
  const values = new URLSearchParams(search).getAll('start')
  const value = values.length === 1 ? values[0] : null
  const method = value === 'scratch' || value === 'upload' || value === 'vault' ? value : null
  return {
    method,
    invalid: values.length > 0 && method === null,
    key: JSON.stringify(values),
  }
}
