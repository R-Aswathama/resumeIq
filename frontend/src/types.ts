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

export interface VaultRemediation {
  missing_skill: string
  section: string
  entry_title: string
  bullet: string
  vault_excerpt: string
  estimated_ats_gain?: number | null
  reason: string
}

export type ApplicationReadinessStatus = 'ready' | 'strategic_apply' | 'blocked'

export interface ApplicationReadiness {
  status: ApplicationReadinessStatus
  must_haves_total: number
  must_haves_matched: number
  preferred_total: number
  preferred_matched: number
  blockers: string[]
  preferred_gaps?: string[]
  guidance: string
}

export interface PlacementSuggestion {
  source_section: string
  target_section: string
  source_text: string
  action: 'move' | 'expand'
  recommendation: string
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

export interface SuggestionEvidence {
  source: 'resume' | 'job_description' | 'user_input' | 'inference'
  locator: string
  excerpt?: string | null
  citation?: SourceCitation | null
}

export interface SourceCitation {
  passage_id: string
  document_version: string
  start: number
  end: number
  line_start: number
  line_end: number
}

export interface SourcePassage extends SourceCitation {
  source: 'resume' | 'job_description'
  locator: string
  text: string
}

export interface RequirementEvidence {
  id: string
  topic: string
  importance: 'required' | 'preferred' | 'unspecified'
  requirement: SourcePassage
  resume_evidence: SourcePassage[]
  match_status: 'potential_support' | 'needs_clarification' | 'not_found'
}

export interface RequirementEvidenceReport {
  method: 'lexical_alias_v1'
  resume_version: string
  job_description_version: string
  resume_truncated: boolean
  job_description_truncated: boolean
  requirements_truncated: boolean
  requirements: RequirementEvidence[]
}

export interface QualitySuggestion {
  id: string
  category: 'missing_skill' | 'keyword' | 'resume_bullet' | 'summary' | 'cover_letter' | 'job_fit'
  text: string
  reason: string
  evidence: SuggestionEvidence[]
  priority: 'high' | 'medium' | 'low'
  confidence: number
  requirement_ids?: string[]
  citation_status?: 'model_selected' | 'server_matched' | 'needs_review' | 'unavailable' | null
}

export interface SuggestionEvaluation {
  groundedness: number
  role_relevance: number
  actionability: number
  clarity: number
  hallucination_risk: number
  passed: boolean
  flags: string[]
  explanation: string
}

export interface EvaluatedSuggestion {
  suggestion: QualitySuggestion
  evaluation: SuggestionEvaluation
  verification_status: 'verified' | 'needs_review' | 'rejected' | 'unverified'
}

export interface SuggestionQualitySummary {
  status: 'verified' | 'partially_verified' | 'unverified'
  evaluator: 'deterministic' | 'azure_openai' | 'unavailable'
  evaluation_latency_ms?: number | null
  evaluated_count: number
  verified_count: number
  needs_review_count: number
  rejected_count: number
  unverified_count: number
}

export interface AnalysisResult {
  candidate_name?: string | null
  target_company?: string | null
  target_role?: string | null
  level_fit?: string | null
  level_fit_note?: string | null
  resume_score: number
  ats_score: number
  potential_score?: number | null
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
  vault_remediations?: VaultRemediation[]
  placement_suggestions?: PlacementSuggestion[]
  roadmap: RoadmapItem[]
  interview_questions: InterviewQuestion[]
  company_scoring?: CompanyScoring | null
  interview_prep?: InterviewPrep | null
  evaluated_suggestions?: EvaluatedSuggestion[]
  suggestion_quality?: SuggestionQualitySummary
  requirement_evidence?: RequirementEvidenceReport | null
  application_readiness?: ApplicationReadiness | null
  summary: string
}

export interface ResumeReview {
  strengths: string[]
  fixes: ResumeAddition[]
  bullet_improvements: BulletImprovement[]
  placement_suggestions: PlacementSuggestion[]
  summary: string
}

export interface CoverLetter {
  body: string
  vault_story_used?: string | null
}

export interface OutreachKit {
  linkedin_connection_note: string
  linkedin_inmail: string
  email_subject: string
  cold_email_body: string
  follow_up_email_body: string
  search_query_linkedin: string
  vault_story_used?: string | null
}

export interface ShowcaseReport {
  demo: boolean
  result: Pick<AnalysisResult,
    'candidate_name' | 'target_role' | 'target_company' | 'level_fit' | 'level_fit_note' |
    'overall_match' | 'ats_score' | 'summary' | 'strengths' | 'requirement_evidence'>
}

export interface AnalysisResponse {
  id?: string | null
  created_at: string
  provider?: string | null
  result: AnalysisResult
  persisted: boolean
  is_owner?: boolean
  structured_resume?: StructuredResume | null
  proposals?: ResumeProposal[] | null
}

export interface ReportSummary {
  id: string
  created_at: string
  candidate_name?: string | null
  target_company?: string | null
  target_role?: string | null
  overall_match?: number | null
  tags?: string[]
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

export type ResumeSection = 'summary' | 'education' | 'experience' | 'projects' | 'achievements' | 'skills'
export type ProposalOperation = 'add' | 'replace' | 'remove'
export type ProposalGrounding = 'source_grounded' | 'requires_evidence'
export type ProposalDecisionState = 'pending' | 'applied' | 'edited' | 'rejected'

export interface StructuredResumeLink {
  id: string
  label: string
  url: string
}

export interface StructuredResumeContact {
  full_name: string
  email?: string | null
  phone?: string | null
  location?: string | null
  links: StructuredResumeLink[]
}

export interface StructuredResumeBullet {
  id: string
  text: string
}

export interface StructuredResumeExperience {
  id: string
  organization?: string | null
  title: string
  title_bold?: boolean
  location?: string | null
  start_date?: string | null
  end_date?: string | null
  bullets: StructuredResumeBullet[]
}

export interface StructuredResumeEducation {
  id: string
  institution: string
  credential: string
  location?: string | null
  start_date?: string | null
  end_date?: string | null
  gpa?: string | null
  honors?: string[]
  coursework?: string[]
  links?: StructuredResumeLink[]
  details: StructuredResumeBullet[]
}

export interface StructuredResumeProject {
  id: string
  name: string
  subtitle?: string | null
  location?: string | null
  start_date?: string | null
  end_date?: string | null
  summary?: string | null
  links: StructuredResumeLink[]
  technologies: string[]
  bullets: StructuredResumeBullet[]
}

export interface StructuredResumeAchievement {
  id: string
  text: string
  url?: string | null
}

export interface StructuredResumeSkillGroup {
  id: string
  label: string
  skills: string[]
}

export type ResumeSectionType = ResumeSection | 'custom'

export interface StructuredResumeCustomEntry {
  id: string
  heading?: string | null
  subheading?: string | null
  location?: string | null
  start_date?: string | null
  end_date?: string | null
  description?: string | null
  links: StructuredResumeLink[]
  bullets: StructuredResumeBullet[]
}

export interface StructuredResumeCustomSection {
  id: string
  entries: StructuredResumeCustomEntry[]
}

export interface StructuredResumeSectionLayout {
  section_id: string
  section_type: ResumeSectionType
  title: string
  visible: boolean
}

export type ResumeMargin = 'narrow' | 'standard' | number

export interface ResumeStyleValues {
  font_family: 'lato' | 'source-sans' | 'libertinus'
  density: 'compact' | 'balanced' | 'spacious'
  margin: ResumeMargin
  heading_style: 'ruled' | 'clean'
  accent_color: 'black' | 'navy' | 'teal' | 'slate' | 'forest'
  contact_icons: boolean
}

export type ResumeFontSize = 'small' | 'medium' | 'large' | number

export interface ResumeExtendedStyleValues extends ResumeStyleValues {
  header_alignment: 'center' | 'left'
  font_size: ResumeFontSize
}

export type ResumeStyleOverrideValues = {
  [Key in keyof ResumeExtendedStyleValues]?: ResumeExtendedStyleValues[Key] | null
}

export type ResumeStyleOverrides = ResumeStyleOverrideValues & {
  style_revision?: 'style-v2' | null
}

export type ResumeStyleOptions = ResumeStyleOverrides

export type ResumeTemplateId = 'professional' | 'compact' | 'student'

export interface ResumePresentation {
  template_id: ResumeTemplateId
  style_options: ResumeStyleOptions
}

export interface StructuredResume {
  schema_version: '2'
  contact: StructuredResumeContact
  summary?: string | null
  education: StructuredResumeEducation[]
  experience: StructuredResumeExperience[]
  projects: StructuredResumeProject[]
  achievements: StructuredResumeAchievement[]
  skills: StructuredResumeSkillGroup[]
  custom_sections?: StructuredResumeCustomSection[]
  section_layout?: StructuredResumeSectionLayout[]
  section_order: ResumeSection[]
}

export interface ResumeProposalTarget {
  section: ResumeSection
  entry_id?: string | null
  item_id?: string | null
  field_name: string
}

export interface ResumeProposal {
  id: string
  target: ResumeProposalTarget
  operation: ProposalOperation
  proposed_text?: string | null
  original_text?: string | null
  reason: string
  grounding: ProposalGrounding
  source_reference?: string | null
  job_reference?: string | null
}

export interface ResumeProposalDecision {
  proposal_id: string
  state: ProposalDecisionState
  edited_text?: string | null
  evidence_note?: string | null
  evidence_url?: string | null
}

export interface ResumeEditorDocument {
  status: 'ready' | 'source_required'
  resume_id?: string | null
  report_id?: string | null
  template_version: string
  presentation?: ResumePresentation | null
  version: number
  source_data?: StructuredResume | null
  document?: StructuredResume | null
  proposals: ResumeProposal[]
  decisions: ResumeProposalDecision[]
  cover_letter?: string | null
  display_name?: string | null
}

export interface ManualResumeSummary {
  id: string
  full_name: string
  display_name: string
  updated_at: string
  tags?: string[]
}

export interface GuestResumeDocument {
  template_version: string
  document: StructuredResume
  presentation?: ResumePresentation | null
}

export interface ResumePdfResult {
  blob?: Blob | null
  notModified?: boolean
  pageCount: 1 | 2
  warning?: 'two_pages' | null
  filename?: string | null
  etag?: string | null
}

export type VaultRecordCategory =
  | 'DSA & Coding'
  | 'Hackathons'
  | 'System Design'
  | 'Projects'
  | 'Experience'
  | 'General'

export type PlatformKey =
  | 'codeforces'
  | 'leetcode'
  | 'atcoder'
  | 'codechef'
  | 'hackerrank'
  | 'hackerearth'
  | 'gfg'
  | 'github'

export interface VaultRecord {
  id: string
  category: VaultRecordCategory
  title: string
  source: string
  metric: string
  bullet: string
  tags: string[]
  verified: boolean
  in_resume: boolean
  created_at?: string | null
}

export interface VaultRecordCreateRequest {
  category: VaultRecordCategory
  title: string
  source: string
  metric: string
  bullet: string
  tags: string[]
  in_resume?: boolean
}

export interface VaultRecordUpdateRequest {
  category?: VaultRecordCategory
  title?: string
  source?: string
  metric?: string
  bullet?: string
  tags?: string[]
  in_resume?: boolean
}

export interface PlatformProfileStats {
  account_id?: string
  platform: PlatformKey
  name: string
  handle: string
  connected: boolean
  status: string
  method: string
  badge: string
  last_synced_at?: string | null
  rating?: number | null
  max_rating?: number | null
  rank?: string | null
  solved_count: number
  easy?: number | null
  medium?: number | null
  hard?: number | null
  contest_rating?: number | null
  coding_score?: number | null
  institute_rank?: number | null
  streak_days?: number | null
  public_repos?: number | null
  total_stars?: number | null
  followers?: number | null
  top_language?: string | null
  badges_summary?: string | null
  profile_url?: string | null
  topic_counts?: Record<string, number>
}

export interface PlatformSyncRequest {
  handle: string
  allow_resync?: boolean
  manual_solved_count?: number | null
  manual_coding_score?: number | null
  manual_institute_rank?: number | null
  manual_rating?: number | null
  manual_stars?: string | null
}

export interface PlatformSyncResponse {
  profile: PlatformProfileStats
  accounts?: PlatformProfileStats[]
  topic_mastery: Record<string, number>
  dsa_record?: VaultRecord | null
  synced_records?: VaultRecord[]
  synced_live: boolean
  warning?: string | null
}

export interface CareerVaultResponse {
  revision?: string
  raw_content: string
  updated_at: string | null
  records?: VaultRecord[]
  accounts?: PlatformProfileStats[]
  platforms?: Record<string, PlatformProfileStats>
  topic_mastery?: Record<string, number>
}

export interface BulletUpgrade {
  bullet_id?: string | null
  section: string
  entry_title?: string | null
  original: string
  improved: string
  metrics_added: string[]
  jd_alignment_reason: string
  vault_source_excerpt: string
  matched_jd_requirement?: string
}

export interface VaultAddition {
  section: string
  entry_title: string
  bullet: string
  reason: string
  matched_jd_requirement?: string
}

export interface MetricPrompt {
  project_name: string
  question: string
  suggested_metric_types: string[]
}

export interface VaultUpgradeRequest {
  resume: StructuredResume
  target_role?: string | null
  job_description?: string | null
}

export interface VaultUpgradeResponse {
  upgrades: BulletUpgrade[]
  recommended_additions: VaultAddition[]
  metric_prompts: MetricPrompt[]
  vault_word_count: number
}

export type InlineBulletRewriteAction = 'vault_metric' | 'sharpen' | 'shorten' | 'tailor'

export interface InlineBulletRewriteRequest {
  bullet_text: string
  action: InlineBulletRewriteAction
  section?: string
  entry_title?: string | null
  entry_subtitle?: string | null
  target_role?: string | null
  job_description?: string | null
}

export interface InlineBulletRewriteResponse {
  original: string
  improved: string
  reason: string
  vault_excerpt: string
  metrics_added: string[]
  used_vault: boolean
}

export type InlineSummaryTone = 'concise' | 'technical' | 'leadership'

export interface InlineSummaryDraftRequest {
  resume: StructuredResume
  target_role?: string | null
  job_description?: string | null
  tone?: InlineSummaryTone
}

export interface InlineSummaryDraftResponse {
  summary: string
  reason: string
  highlights_used: string[]
  used_vault: boolean
}

export interface TrimBulletsRequest {
  resume: StructuredResume
  max_bullets?: number
  min_chars?: number
  include_llm_when_duplicates?: boolean
}

export interface DuplicateBulletProposal {
  bullet_id: string
  section: string
  entry_id?: string | null
  entry_title?: string | null
  text: string
  duplicate_of_bullet_id: string
  duplicate_of_section: string
  duplicate_of_entry_title?: string | null
  match_type: 'exact' | 'near'
  similarity: number
  estimated_lines_saved: number
  reason: string
}

export interface TrimmedBulletProposal {
  bullet_id: string
  section: string
  entry_title?: string | null
  original: string
  trimmed: string
  chars_saved: number
  estimated_lines_saved: number
  preserved_metrics: string[]
  reason: string
}

export interface TrimBulletsResponse {
  proposals: TrimmedBulletProposal[]
  duplicates?: DuplicateBulletProposal[]
  duplicate_lines_saved?: number
  skipped_llm_for_duplicates?: boolean
  total_chars_saved: number
  estimated_lines_saved: number
  summary: string
}

export interface VaultPolishResponse {
  polished_content: string
  original_word_count: number
  polished_word_count: number
  reduction_percentage: number
  removed_code_blocks_count: number
  summary: string
}

export interface VaultImportResponse {
  extracted_text: string
  filename: string
  character_count: number
  word_count: number
}

export interface ParsedJobDetails {
  title?: string | null
  company?: string | null
  description: string
  source_url: string
}

export interface VaultGenerateResumeRequest {
  target_role?: string | null
  job_description?: string | null
  job_url?: string | null
  vault_text?: string | null
}

export interface VaultGenerateResumeResponse {
  resume: StructuredResume
  missing_fields: string[]
  matched_competencies: string[]
  vault_bullets_used: number
}

export interface VaultAppendItem {
  bullet: string
  section: string
  entry_title?: string | null
}

export interface VaultAppendResponse {
  raw_content: string
  added_count: number
  skipped_duplicates: number
  updated_at?: string | null
}

export interface SkillGroupSuggestion {
  label: string
  skills: string[]
}

export interface SuggestedVaultSkill {
  skill: string
  category: string
  source: 'vault' | 'resume'
  jd_match: boolean
  evidence: string
}

export interface SuggestSkillsRequest {
  resume: StructuredResume
  target_role?: string | null
  job_description?: string | null
}

export interface SuggestSkillsResponse {
  suggested_groups: SkillGroupSuggestion[]
  vault_skills: SuggestedVaultSkill[]
  used_vault: boolean
  summary: string
}

export interface MetricQuestionPrompt {
  id: string
  question: string
  placeholder: string
  metric_type: string
}

export interface WeakVaultBullet {
  id: string
  line_index: number
  section_title: string
  original: string
  reason: string
  questions: MetricQuestionPrompt[]
}

export interface VaultMetricScanResponse {
  weak_bullets: WeakVaultBullet[]
  total_bullets_scanned: number
  quantified_count: number
  summary: string
}

export interface MetricAnswerItem {
  question: string
  answer: string
}

export interface VaultMetricEnrichRequest {
  original_bullet: string
  section_title?: string | null
  answers: MetricAnswerItem[]
}

export interface VaultMetricEnrichResponse {
  original: string
  enriched: string
  metrics_incorporated: string[]
  xyz_breakdown: string
  reason: string
}






