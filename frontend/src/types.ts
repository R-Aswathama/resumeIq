export interface BulletImprovement {
  original: string
  improved: string
  reason?: string | null
}

export interface ResumeAddition {
  section: string
  add: string
  reason: string
}

export interface RoadmapItem {
  skill: string
  match_gain: number
  resource: string
  resource_url?: string | null
  hours: number
  provider?: string | null
}

export interface InterviewQuestion {
  question: string
  category: string
  based_on?: string | null
  hint?: string | null
}

export interface CompanyDimension {
  name: string
  score: string
  note?: string | null
}

export interface CompanyScoring {
  company: string
  fit_score: number
  dimensions: CompanyDimension[]
  notes: string[]
}

export interface FocusTopic {
  topic: string
  priority: string
  why: string
  practice: string
}

export interface InterviewPrep {
  company_overview?: string | null
  role_overview?: string | null
  focus_topics: FocusTopic[]
  company_talking_points: string[]
  practice_plan: string[]
}

export interface AnalysisResult {
  candidate_name?: string | null
  target_company?: string | null
  target_role?: string | null
  level_fit?: string | null
  level_fit_note?: string | null
  resume_score: number
  ats_score: number
  experience_match: number
  overall_match: number
  interview_probability: number
  interview_risk: string
  referral_ready: boolean
  referral_recommendation: string
  referral_reason: string
  strengths: string[]
  missing_skills: string[]
  missing_projects: string[]
  bullet_improvements: BulletImprovement[]
  resume_additions: ResumeAddition[]
  roadmap: RoadmapItem[]
  interview_questions: InterviewQuestion[]
  company_scoring?: CompanyScoring | null
  interview_prep?: InterviewPrep | null
  summary: string
}

export interface AnalysisResponse {
  id?: string | null
  created_at: string
  provider?: string | null
  result: AnalysisResult
  persisted: boolean
  is_owner?: boolean
}

export interface ReportSummary {
  id: string
  created_at: string
  candidate_name?: string | null
  target_company?: string | null
  target_role?: string | null
  overall_match?: number | null
}

export interface ReportShareLink {
  id: string
  created_at: string
  expires_at: string
  revoked_at?: string | null
}

export interface CreatedReportShareLink extends ReportShareLink {
  token: string
}

export interface CompanyProfile {
  name: string
  dimensions: string[]
  values: string[]
}
