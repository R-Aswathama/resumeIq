import { describe, expect, it } from 'vitest'
import { coverLetterPdfBlob } from './coverLetterPdf'

describe('coverLetterPdfBlob', () => {
  it('builds a non-empty .pdf blob from letter text', async () => {
    const text = 'Dear Hiring Manager,\n\nI am excited to apply for this position.\n\nBest regards,\nRahul'
    const blob = await coverLetterPdfBlob(text)

    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(0)
    expect(blob.type).toBe('application/pdf')
  })

  it('handles empty text gracefully without throwing', async () => {
    const blob = await coverLetterPdfBlob('')
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(0)
    expect(blob.type).toBe('application/pdf')
  })

  it('handles long multi-paragraph letters that require multiple pages', async () => {
    const longLetter = Array.from({ length: 25 }, (_, i) =>
      `Paragraph ${i + 1}: Experienced distributed systems and cloud engineer with deep knowledge of scalable architectures, microservices, containerization, database indexing, and automated CI/CD pipelines.`
    ).join('\n\n')

    const blob = await coverLetterPdfBlob(longLetter)
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(1000)
    expect(blob.type).toBe('application/pdf')
  })

  it('accepts custom typography options', async () => {
    const text = 'Dear Team,\n\nShort letter.\n\nRegards,\nRahul'
    const blob = await coverLetterPdfBlob(text, { fontSize: 12, margin: 72 })
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(0)
  })
})
