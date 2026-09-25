import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearAnalysisJdContext,
  getAnalysisJdContext,
  saveAnalysisJdContext,
} from './analysisJdStorage'

describe('analysisJdStorage', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
  })

  it('saves and retrieves latest analysis JD context', () => {
    const context = {
      reportId: 'rep-123',
      jdText: 'Software engineer with 5+ years of experience in React and Node',
      targetCompany: 'Acme Corp',
      targetRole: 'Senior Frontend Engineer',
    }

    expect(saveAnalysisJdContext(context)).toBe(true)
    expect(getAnalysisJdContext('rep-123')).toEqual(context)
    expect(getAnalysisJdContext()).toEqual(context)
  })

  it('retrieves specific report context when multiple exist', () => {
    saveAnalysisJdContext({
      reportId: 'rep-1',
      jdUrl: 'https://careers.google.com/jobs/1',
      targetCompany: 'Google',
      targetRole: 'SWE',
    })

    saveAnalysisJdContext({
      reportId: 'rep-2',
      jdText: 'Apple developer job description',
      targetCompany: 'Apple',
      targetRole: 'iOS Engineer',
    })

    expect(getAnalysisJdContext('rep-1')?.targetCompany).toBe('Google')
    expect(getAnalysisJdContext('rep-2')?.targetCompany).toBe('Apple')
    // Latest should be rep-2
    expect(getAnalysisJdContext()?.targetCompany).toBe('Apple')
  })

  it('clears stored context', () => {
    saveAnalysisJdContext({
      reportId: 'rep-99',
      jdText: 'Some JD',
    })

    clearAnalysisJdContext('rep-99')
    expect(getAnalysisJdContext('rep-99')).toBeNull()
  })
})
