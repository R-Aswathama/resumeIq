import { describe, expect, it } from 'vitest'
import { extractJobUrlHints, resolveJdUrlFallback, type ErrorWithJdFallback } from './jobUrlFallback'

describe('jobUrlFallback', () => {
  it('extracts company, role, and board hints from major job board URLs', () => {
    expect(extractJobUrlHints('https://jobs.lever.co/stripe/software-engineer-infrastructure')).toEqual({
      company: 'Stripe',
      role: 'Software Engineer Infrastructure',
      board: 'Lever',
    })
    expect(extractJobUrlHints('https://www.linkedin.com/jobs/view/senior-backend-engineer-at-figma-3891234567/')).toEqual({
      company: 'Figma',
      role: 'Senior Backend Engineer',
      board: 'LinkedIn',
    })
    expect(extractJobUrlHints('https://stripe.wd1.myworkdayjobs.com/en-US/External/job/Remote/Staff-ML-Engineer_JR12345')).toEqual({
      company: 'Stripe',
      role: 'Staff ML Engineer',
      board: 'Workday',
    })
    expect(extractJobUrlHints('https://boards.greenhouse.io/databricks/jobs/7123456')).toEqual({
      company: 'Databricks',
      role: null,
      board: 'Greenhouse',
    })
    expect(extractJobUrlHints('https://jobs.lever.co/airbnb/4f8e1a2b-3c4d-5e6f-7a8b-9c0d1e2f3a4b')).toEqual({
      company: 'Airbnb',
      role: null,
      board: 'Lever',
    })
  })

  it('triggers smart fallback for login wall / unreadable link errors and merges server metadata', () => {
    const err: ErrorWithJdFallback = new Error(
      'This job page requires a login or blocks automated access. Paste the job description text instead.',
    )
    const fallback = resolveJdUrlFallback(
      err,
      'https://www.linkedin.com/jobs/view/backend-engineer-at-stripe-4012345678/',
    )
    expect(fallback).not.toBeNull()
    expect(fallback?.board).toBe('LinkedIn')
    expect(fallback?.company).toBe('Stripe')
    expect(fallback?.role).toBe('Backend Engineer')
  })

  it('prefers server header fallback metadata when attached on the error', () => {
    const err: ErrorWithJdFallback = new Error('Could not fetch link.')
    err.jdFallback = {
      requiresManualText: true,
      company: 'Acme Cloud',
      role: 'Staff Engineer',
      board: 'Workday',
    }
    const fallback = resolveJdUrlFallback(err, 'https://acme.wd1.myworkdayjobs.com/job/123')
    expect(fallback?.company).toBe('Acme Cloud')
    expect(fallback?.role).toBe('Staff Engineer')
    expect(fallback?.board).toBe('Workday')
  })

  it('does not trigger fallback for unrelated errors like rate limits or SSRF blocks', () => {
    expect(resolveJdUrlFallback(new Error('Too many requests. Please wait.'), 'https://jobs.lever.co/stripe/se')).toBeNull()
    expect(resolveJdUrlFallback(new Error('This job link is not allowed.'), 'http://127.0.0.1/job')).toBeNull()
  })
})
