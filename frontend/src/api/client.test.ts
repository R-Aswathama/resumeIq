import { describe, expect, it, vi } from 'vitest'
import axios, { AxiosHeaders } from 'axios'
import { analyze, api, generateResumeFromVault, getManualResumes, getOwnedReports, parseJobUrl } from './client'

describe('parseJobUrl', () => {
  it('posts to /jobs/parse-url and returns parsed job details', async () => {
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: {
        title: 'Staff Engineer',
        company: 'Stripe',
        description: 'Lead engineering infrastructure.',
        source_url: 'https://stripe.com/jobs/123',
      },
    })

    const result = await parseJobUrl('https://stripe.com/jobs/123')
    expect(result.title).toBe('Staff Engineer')
    expect(result.company).toBe('Stripe')
    expect(result.description).toBe('Lead engineering infrastructure.')
    expect(result.source_url).toBe('https://stripe.com/jobs/123')
    expect(api.post).toHaveBeenCalledWith('/jobs/parse-url', { url: 'https://stripe.com/jobs/123' })
  })

  it('throws descriptive error on failure', async () => {
    const axiosError = new axios.AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { detail: 'This job link is not allowed.' },
      }
    )
    vi.spyOn(api, 'post').mockRejectedValueOnce(axiosError)

    await expect(parseJobUrl('http://127.0.0.1:8000')).rejects.toThrow(
      'This job link is not allowed.'
    )
  })
})

describe('generateResumeFromVault', () => {
  it('posts to /vault/generate-resume and returns synthesized resume data', async () => {
    const mockResponse = {
      resume: {
        schema_version: '1',
        contact: { full_name: 'Alex Rivera', links: [] },
        experience: [
          {
            id: 'exp-1',
            organization: 'Acme Cloud',
            title: 'Staff Engineer',
            bullets: [{ id: 'b-1', text: 'Scaled backend to 50k RPS.' }],
          },
        ],
        education: [],
        skills: [],
        projects: [],
      },
      missing_fields: ['phone', 'linkedin'],
      matched_competencies: ['Distributed Systems', 'Go'],
      vault_bullets_used: 1,
    }

    vi.spyOn(api, 'post').mockResolvedValueOnce({ data: mockResponse })

    const result = await generateResumeFromVault({
      target_role: 'Staff Engineer',
      job_description: 'Looking for a distributed systems engineer.',
    })

    expect(result.resume.contact.full_name).toBe('Alex Rivera')
    expect(result.missing_fields).toEqual(['phone', 'linkedin'])
    expect(result.matched_competencies).toEqual(['Distributed Systems', 'Go'])
    expect(result.vault_bullets_used).toBe(1)
    expect(api.post).toHaveBeenCalledWith('/vault/generate-resume', {
      target_role: 'Staff Engineer',
      job_description: 'Looking for a distributed systems engineer.',
    })
  })

  it('throws descriptive error when API call fails', async () => {
    const axiosError = new axios.AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { detail: 'Your Career Vault is empty.' },
      }
    )
    vi.spyOn(api, 'post').mockRejectedValueOnce(axiosError)

    await expect(
      generateResumeFromVault({ target_role: 'Engineer' })
    ).rejects.toThrow('Your Career Vault is empty.')
  })
})



import {
  clearFlow,
  extractCorrelationId,
  getCurrentFlowId,
  getSessionId,
  startFlow,
} from './client'

describe('correlation and session tracing', () => {
  it('reuses a valid sessionStorage session ID and replaces tampered PII values', () => {
    sessionStorage.clear()
    const first = getSessionId()
    expect(first).toMatch(/^tab-[A-Za-z0-9._-]+$/)
    expect(getSessionId()).toBe(first)

    sessionStorage.setItem('resumeiq_session_id', 'alice@example.com')
    const rotated = getSessionId()
    expect(rotated).not.toBe('alice@example.com')
    expect(rotated).toMatch(/^tab-[A-Za-z0-9._-]+$/)
  })

  it('attaches consistent X-Correlation-ID and X-Session-ID across multi-call flows', async () => {
    sessionStorage.clear()
    const sentHeaders: Array<Record<string, unknown>> = []
    const originalAdapter = api.defaults.adapter
    api.defaults.adapter = async (config) => {
      sentHeaders.push({ ...(config.headers as Record<string, unknown>) })
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }

    const flowId = startFlow('cover_letter')
    expect(getCurrentFlowId()).toBe(flowId)
    try {
      await api.get('/resumes')
      await api.post('/resumes/123/cover-letter', {})
    } finally {
      clearFlow(flowId)
      api.defaults.adapter = originalAdapter
    }

    expect(sentHeaders).toHaveLength(2)
    expect(sentHeaders[0]['X-Correlation-ID']).toBe(flowId)
    expect(sentHeaders[1]['X-Correlation-ID']).toBe(flowId)
    expect(sentHeaders[0]['X-Session-ID']).toBeTruthy()
    expect(sentHeaders[1]['X-Session-ID']).toBe(sentHeaders[0]['X-Session-ID'])
    expect(getCurrentFlowId()).toBeNull()
  })

  it('appends safe X-Correlation-ID reference code on API error responses', async () => {
    const axiosError = new axios.AxiosError(
      'Request failed with status code 500',
      'ERR_BAD_RESPONSE',
      undefined,
      undefined,
      {
        status: 500,
        statusText: 'Internal Server Error',
        headers: new AxiosHeaders({ 'x-correlation-id': 'analyze-abc123def456' }),
        config: { headers: new AxiosHeaders() },
        data: { detail: 'Analysis timed out.' },
      }
    )
    expect(extractCorrelationId(axiosError)).toBe('analyze-abc123def456')

    vi.spyOn(api, 'post').mockRejectedValueOnce(axiosError)
    await expect(parseJobUrl('https://example.com/job')).rejects.toThrow(
      'Analysis timed out. (Ref: analyze-abc123def456)'
    )
  })

  it('ignores malformed or PII X-Correlation-ID headers on error responses', async () => {
    const axiosError = new axios.AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: { 'x-correlation-id': 'user@email.com bad' },
        config: { headers: new AxiosHeaders() },
        data: { detail: 'Bad request.' },
      }
    )
    expect(extractCorrelationId(axiosError)).toBeNull()

    vi.spyOn(api, 'post').mockRejectedValueOnce(axiosError)
    await expect(parseJobUrl('https://example.com/job')).rejects.toThrow('Bad request.')
  })

  it('attaches X-JD-Fallback header metadata onto thrown API errors (#95)', async () => {
    const axiosError = new axios.AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: new AxiosHeaders({
          'x-jd-fallback': 'true',
          'x-jd-company': 'Stripe',
          'x-jd-role': 'Staff%20ML%20Engineer',
          'x-jd-board': 'Workday',
        }),
        config: { headers: new AxiosHeaders() },
        data: { detail: 'This job page requires a login or blocks automated access. Paste the job description text instead.' },
      },
    )
    vi.spyOn(api, 'post').mockRejectedValueOnce(axiosError)
    let caught: unknown
    try {
      await parseJobUrl('https://stripe.wd1.myworkdayjobs.com/job/Staff-ML-Engineer_JR1234')
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(Error)
    expect((caught as Error & { jdFallback?: unknown }).jdFallback).toEqual({
      requiresManualText: true,
      company: 'Stripe',
      role: 'Staff ML Engineer',
      board: 'Workday',
    })
  })
})

describe('analyze', () => {
  it('submits only the saved ID and shows the server retry time on a rate limit', async () => {
    const post = vi.spyOn(api, 'post').mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 429, data: { detail: 'Too many requests.' }, headers: { 'retry-after': '120' } },
    })
    await expect(analyze({ resumeId: 'draft-1', jdText: 'A role' })).rejects.toThrow(/Too many requests.*Try again after/)
    const form = post.mock.lastCall?.[1] as FormData
    expect(Object.fromEntries(form)).toEqual({ resume_id: 'draft-1', jd_text: 'A role' })
  })
})

describe('workspace summary requests', () => {
  const owner = { id: 'owner', email: null, display_name: null }

  it('shares pending reads by session, resource and limit, then releases them', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: [] })
    try {
      const recent = getOwnedReports(4, owner)
      expect(getOwnedReports(4, owner)).toBe(recent)
      await Promise.all([
        recent, getOwnedReports(undefined, owner), getManualResumes(4, owner),
        getOwnedReports(4, { ...owner }), getOwnedReports(4, { ...owner, id: 'other' }),
      ])
      expect(get).toHaveBeenCalledTimes(5)
      get.mockRejectedValueOnce(new Error('Offline'))
      await expect(getOwnedReports(4, owner)).rejects.toThrow()
      await expect(getOwnedReports(4, owner)).resolves.toEqual([])
      expect(get).toHaveBeenCalledTimes(7)
    } finally {
      get.mockRestore()
    }
  })

  it('starts a fresh read after a write while an earlier read is still pending', async () => {
    let finish!: (value: { data: unknown[] }) => void
    const get = vi.spyOn(api, 'get')
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
      .mockResolvedValue({ data: [{ id: 'new' }] })
    try {
      const earlier = getManualResumes(undefined, owner)
      await api.post('/resumes', {}, { adapter: async config => ({
        data: {}, status: 201, statusText: 'Created', headers: {}, config,
      }) })
      const later = getManualResumes(undefined, owner)
      expect(later).not.toBe(earlier)
      finish({ data: [] })
      await expect(earlier).resolves.toEqual([])
      await expect(later).resolves.toEqual([{ id: 'new' }])
    } finally {
      get.mockRestore()
    }
  })
})
