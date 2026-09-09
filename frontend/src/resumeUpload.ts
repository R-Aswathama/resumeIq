export const MAX_RESUME_BYTES = 10 * 1024 * 1024
export const RESUME_FILE_ACCEPT = '.pdf,.docx,.txt,.md'

const SUPPORTED_EXTENSIONS = RESUME_FILE_ACCEPT.split(',')

export function getResumeFileError(file: File): string | null {
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    return 'Choose a PDF, DOCX, TXT, or MD resume.'
  }
  if (file.size === 0) {
    return 'This resume file is empty. Choose a file with resume content.'
  }
  if (file.size > MAX_RESUME_BYTES) {
    return 'Resume files must be 10 MB or smaller.'
  }
  return null
}
