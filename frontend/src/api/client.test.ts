import { describe, expect, it, vi } from 'vitest'
import axios, { AxiosHeaders } from 'axios'
import { api, generateResumeFromVault, parseJobUrl } from './client'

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

