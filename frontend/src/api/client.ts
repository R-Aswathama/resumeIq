import axios from 'axios'
import type {
  AnalysisResponse,
  CompanyProfile,
} from '../types'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'

export const api = axios.create({ baseURL })

export interface AnalyzeParams {
  resume: File
  jdText?: string
  jdUrl?: string
  company?: string
  role?: string
  candidateName?: string
}

function extractError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (err.message) return err.message
  }
  return fallback
}

export async function analyze(params: AnalyzeParams): Promise<AnalysisResponse> {
  const form = new FormData()
  form.append('resume', params.resume)
  if (params.jdText) form.append('jd_text', params.jdText)
  if (params.jdUrl) form.append('jd_url', params.jdUrl)
  if (params.company) form.append('company', params.company)
  if (params.role) form.append('role', params.role)
  if (params.candidateName) form.append('candidate_name', params.candidateName)

  try {
    const { data } = await api.post<AnalysisResponse>('/analyze', form)
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Analysis failed. Please try again.'))
  }
}

export async function getReport(id: string): Promise<AnalysisResponse> {
  try {
    const { data } = await api.get<AnalysisResponse>(`/reports/${id}`)
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Report not found.'))
  }
}

export async function getCompanies(): Promise<CompanyProfile[]> {
  try {
    const { data } = await api.get<CompanyProfile[]>('/companies')
    return data
  } catch {
    return []
  }
}
