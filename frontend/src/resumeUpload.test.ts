import { describe, expect, it } from 'vitest'
import { getResumeFileError, MAX_RESUME_BYTES, RESUME_FILE_ACCEPT } from './resumeUpload'

function fileWithSize(size: number): File {
  const file = new File(['Resume content'], 'resume.pdf')
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('resume upload validation', () => {
  it.each(['resume.pdf', 'resume.docx', 'resume.txt', 'resume.md', 'RESUME.PDF', 'Resume.DOCX'])('accepts %s based on its extension', (name) => {
    expect(getResumeFileError(new File(['Resume content'], name))).toBeNull()
  })

  it.each(['resume.exe', 'resume.doc', 'resume.pdf.exe', 'resume', 'resume.'])('rejects unsupported file %s', (name) => {
    expect(getResumeFileError(new File(['Resume content'], name))).toBe('Choose a PDF, DOCX, TXT, or MD resume.')
  })

  it('rejects an empty supported file', () => {
    expect(getResumeFileError(new File([], 'resume.txt'))).toBe('This resume file is empty. Choose a file with resume content.')
  })

  it('accepts the exact 10 MB limit and rejects one byte over', () => {
    expect(getResumeFileError(fileWithSize(MAX_RESUME_BYTES))).toBeNull()
    expect(getResumeFileError(fileWithSize(MAX_RESUME_BYTES + 1))).toBe('Resume files must be 10 MB or smaller.')
  })

  it('keeps the native file picker aligned with the supported formats', () => {
    expect(RESUME_FILE_ACCEPT).toBe('.pdf,.docx,.txt,.md')
  })
})
