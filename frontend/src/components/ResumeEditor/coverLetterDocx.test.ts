import { describe, expect, it } from 'vitest'
import { coverLetterDocxBlob, US_LETTER_PAGE_SIZE } from './coverLetterDocx'

describe('coverLetterDocxBlob', () => {
  it('defines US Letter dimensions in twips / DXA units', () => {
    expect(US_LETTER_PAGE_SIZE.width).toBe(12240)
    expect(US_LETTER_PAGE_SIZE.height).toBe(15840)
  })

  it('builds a non-empty .docx blob from letter text with professional formatting', async () => {
    const text = 'Dear Hiring Manager,\n\nI am excited to apply for the Software Engineer role.\nI bring strong distributed systems skills.\n\nBest regards,\nCandidate'
    const blob = await coverLetterDocxBlob(text)

    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(1000)
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  })
})
