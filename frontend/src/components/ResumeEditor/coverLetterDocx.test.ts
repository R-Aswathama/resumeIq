import { describe, expect, it } from 'vitest'
import { coverLetterDocxBlob } from './coverLetterDocx'

describe('coverLetterDocxBlob', () => {
  it('builds a non-empty .docx blob from letter text', async () => {
    const blob = await coverLetterDocxBlob('Dear Hiring Manager,\n\nI am excited to apply.\n\nBest,\nRahul')

    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(0)
  })
})
