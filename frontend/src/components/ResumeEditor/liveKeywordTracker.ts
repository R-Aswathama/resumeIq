import type { AnalysisResult, StructuredResume } from '../../types'
import { isCleanSkillLabel } from './canvasAiHighlights'

export interface LiveKeywordItem {
  keyword: string
  matched: boolean
}

export interface LiveKeywordCoverage {
  items: LiveKeywordItem[]
  matchedCount: number
  totalCount: number
  percent: number
}

export interface LiveAtsProjection {
  baseScore: number
  liveScore: number
  delta: number
  newlyMatchedKeywords: string[]
  bm25Percent: number | null
}

const MAX_TRACKED_KEYWORDS = 16

/**
 * Curated alias groups mirroring the backend hybrid engine so common abbreviations
 * match cleanly without false-matching rival tools (e.g. AWS != GCP, Postgres != MongoDB).
 */
const SKILL_ALIAS_GROUPS: string[][] = [
  ['kubernetes', 'k8s', 'eks', 'aks', 'gke', 'helm', 'argocd', 'argo cd', 'istio'],
  ['sql', 'postgresql', 'postgres', 't-sql', 'mysql', 'sql server', 'sqlite', 'mariadb', 'rdbms'],
  ['nosql', 'mongodb', 'dynamodb', 'cosmosdb', 'cosmos db', 'cassandra', 'firestore'],
  ['terraform', 'infrastructure as code', 'iac', 'opentofu', 'pulumi'],
  ['javascript', 'node.js', 'nodejs', 'node', 'ecmascript', 'express.js', 'nestjs'],
  ['typescript', 'tsx'],
  ['react', 'react.js', 'reactjs', 'next.js', 'nextjs', 'redux'],
  ['vue', 'vue.js', 'vuejs', 'nuxt'],
  ['aws', 'amazon web services'],
  ['gcp', 'google cloud'],
  ['azure', 'microsoft azure'],
  ['ci/cd', 'cicd', 'github actions', 'gitlab ci', 'circleci', 'jenkins', 'azure devops', 'continuous integration'],
  ['docker', 'containerization', 'dockerfile'],
  ['redis', 'memcached', 'elasticache', 'distributed caching'],
  ['kafka', 'apache kafka', 'confluent', 'event streaming'],
  ['grpc', 'protobuf', 'protocol buffers'],
  ['rest apis', 'restful', 'rest api', 'web api', 'openapi'],
  ['llm/genai', 'llm', 'llms', 'genai', 'generative ai', 'rag', 'retrieval-augmented generation', 'langchain', 'langgraph', 'pgvector', 'vector database', 'vector db', 'ai agents', 'agentic'],
  ['machine learning', 'deep learning', 'pytorch', 'tensorflow', 'scikit-learn', 'xgboost', 'mlops'],
  ['data engineering', 'apache spark', 'pyspark', 'airflow', 'dbt', 'snowflake', 'databricks', 'bigquery', 'etl'],
  ['security & auth', 'oauth', 'oauth2', 'oidc', 'jwt', 'rbac', 'sso', 'saml', 'owasp'],
  ['observability', 'datadog', 'prometheus', 'grafana', 'opentelemetry', 'application insights', 'distributed tracing'],
  ['c#', '.net', 'dotnet', 'asp.net'],
  ['c++', 'cpp'],
  ['go', 'golang'],
  ['testing', 'pytest', 'vitest', 'jest', 'playwright', 'cypress', 'unit test', 'integration test'],
]

const ALIAS_LOOKUP = new Map<string, string[]>()
for (const group of SKILL_ALIAS_GROUPS) {
  for (const alias of group) {
    ALIAS_LOOKUP.set(alias, group)
  }
}

const BM25_STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'of', 'in', 'to', 'with', 'by', 'on', 'at',
  'is', 'as', 'be', 'are', 'was', 'were', 'been', 'this', 'that', 'your', 'you', 'our',
  'we', 'they', 'their', 'from', 'into', 'over', 'about', 'across', 'through', 'will',
  'would', 'should', 'could', 'can', 'must', 'have', 'has', 'had', 'use', 'using',
  'work', 'working', 'team', 'teams', 'role', 'job', 'position', 'company', 'candidate',
  'experience', 'years', 'strong', 'ability', 'skills', 'skill', 'required', 'preferred',
  'requirements', 'qualifications', 'responsibilities', 'including', 'such', 'well', 'new',
  'more', 'most', 'other', 'good', 'great', 'best', 'high', 'multiple', 'various',
])

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function buildResumeSearchCorpus(draft: StructuredResume): string {
  const parts: string[] = []
  if (draft.summary) parts.push(draft.summary)

  for (const group of draft.skills ?? []) {
    if (group.label) parts.push(group.label)
    for (const skill of group.skills ?? []) {
      if (skill) parts.push(skill)
    }
  }
  for (const exp of draft.experience ?? []) {
    if (exp.organization) parts.push(exp.organization)
    if (exp.title) parts.push(exp.title)
    for (const bullet of exp.bullets ?? []) {
      if (bullet.text) parts.push(bullet.text)
    }
  }
  for (const proj of draft.projects ?? []) {
    if (proj.name) parts.push(proj.name)
    if (proj.subtitle) parts.push(proj.subtitle)
    if (proj.summary) parts.push(proj.summary)
    for (const tech of proj.technologies ?? []) {
      if (tech) parts.push(tech)
    }
    for (const bullet of proj.bullets ?? []) {
      if (bullet.text) parts.push(bullet.text)
    }
  }
  for (const edu of draft.education ?? []) {
    if (edu.credential) parts.push(edu.credential)
    for (const course of edu.coursework ?? []) {
      if (course) parts.push(course)
    }
    for (const detail of edu.details ?? []) {
      if (detail.text) parts.push(detail.text)
    }
  }
  for (const ach of draft.achievements ?? []) {
    if (ach.text) parts.push(ach.text)
  }
  for (const sec of draft.custom_sections ?? []) {
    for (const entry of sec.entries ?? []) {
      if (entry.heading) parts.push(entry.heading)
      if (entry.subheading) parts.push(entry.subheading)
      if (entry.description) parts.push(entry.description)
      for (const bullet of entry.bullets ?? []) {
        if (bullet.text) parts.push(bullet.text)
      }
    }
  }

  return parts.join('\n').replace(/\*{1,3}|`/g, ' ')
}

function matchesRawToken(corpus: string, token: string): boolean {
  const clean = token.trim()
  if (!clean || !corpus) return false
  // Guard short ambiguous "Go" so "Google Cloud" or "go to" never false-matches Go language
  if (clean.toLowerCase() === 'go') {
    return /(?<![A-Za-z0-9+#.])Go(?![A-Za-z0-9+#])(?!\s+(?:for|to|beyond|ahead|live|from|on|out|up|down)\b)/.test(corpus)
  }
  const pattern = new RegExp(`(?<![A-Za-z0-9])${escapeRegex(clean)}(?![A-Za-z0-9])`, 'i')
  return pattern.test(corpus)
}

export function resumeMatchesKeyword(corpus: string, keyword: string): boolean {
  const clean = keyword.trim()
  if (!clean || !corpus) return false
  if (matchesRawToken(corpus, clean)) return true

  const aliases = ALIAS_LOOKUP.get(clean.toLowerCase())
  if (!aliases) return false
  return aliases.some((alias) => alias !== clean.toLowerCase() && matchesRawToken(corpus, alias))
}

function tokenizeWeightedTerms(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9][a-z0-9+#./-]{1,}/g) ?? []
  return matches
    .map((m) => m.replace(/^\.+|\.+$/g, ''))
    .filter((tok) => tok.length > 1 && !BM25_STOPWORDS.has(tok) && !/^\d+$/.test(tok))
}

/**
 * Lightweight IDF-weighted term coverage of a job description against the live resume corpus.
 * Rare/specific technical terms carry higher weight than generic words.
 */
export function computeBm25TermCoverage(
  corpus: string,
  jdText: string | null | undefined,
): number | null {
  if (!corpus || !jdText || jdText.trim().length < 30) return null
  const jdTerms = tokenizeWeightedTerms(jdText)
  if (jdTerms.length < 4) return null

  const jdFreq = new Map<string, number>()
  for (const t of jdTerms) {
    jdFreq.set(t, (jdFreq.get(t) ?? 0) + 1)
  }
  const resumeSet = new Set(tokenizeWeightedTerms(corpus))

  let matchedWeight = 0
  let totalWeight = 0
  for (const [term, freq] of jdFreq.entries()) {
    // Reward specific/technical terms (symbols, aliases, longer domain terms) and repeated JD mentions
    const isKnownSkill = ALIAS_LOOKUP.has(term) || /[+#./-]/.test(term)
    const lengthBoost = term.length >= 6 ? 1.35 : 1.0
    const freqBoost = 1 + Math.log(1 + freq) * 0.45
    const weight = (isKnownSkill ? 2.2 : 1.0) * lengthBoost * freqBoost
    totalWeight += weight
    if (resumeSet.has(term) || resumeMatchesKeyword(corpus, term)) {
      matchedWeight += weight
    }
  }

  if (totalWeight <= 0) return null
  return Math.round((matchedWeight / totalWeight) * 100)
}

/**
 * Zero-latency keyword coverage calculator driven by the live resume draft and active JD guidance.
 */
export function computeLiveKeywordCoverage(
  draft: StructuredResume | null | undefined,
  guidance: AnalysisResult | null | undefined,
): LiveKeywordCoverage | null {
  if (!draft || !guidance) return null

  const evidenceTopics = (guidance.requirement_evidence?.requirements ?? [])
    .map((req) => req.topic)
  const rawKeywords = [
    ...(guidance.strengths ?? []),
    ...evidenceTopics,
    ...(guidance.missing_skills ?? []),
  ]

  const uniqueKeywords: string[] = []
  const seen = new Set<string>()
  for (const raw of rawKeywords) {
    const trimmed = (raw ?? '').trim()
    if (!trimmed || !isCleanSkillLabel(trimmed)) continue
    const lower = trimmed.toLowerCase()
    if (seen.has(lower)) continue
    seen.add(lower)
    uniqueKeywords.push(trimmed)
    if (uniqueKeywords.length >= MAX_TRACKED_KEYWORDS) break
  }

  if (uniqueKeywords.length === 0) return null

  const corpus = buildResumeSearchCorpus(draft)
  const items: LiveKeywordItem[] = uniqueKeywords.map((keyword) => ({
    keyword,
    matched: resumeMatchesKeyword(corpus, keyword),
  }))

  // Keep missing keywords up front so candidates immediately see actionable gaps, followed by matched chips
  items.sort((a, b) => Number(a.matched) - Number(b.matched))

  const matchedCount = items.filter((item) => item.matched).length
  const totalCount = items.length
  const percent = Math.round((matchedCount / totalCount) * 100)

  return { items, matchedCount, totalCount, percent }
}

/**
 * Live climbing ATS score projection for the editor header badge.
 * Starts at the report's base ATS score and responds immediately as missing skills,
 * Career Vault highlights, AI rewrites, or JD terms are added or undone.
 */
export function computeLiveAtsProjection(
  draft: StructuredResume | null | undefined,
  guidance: AnalysisResult | null | undefined,
  options: {
    initialMatchedKeywords?: ReadonlySet<string> | null
    initialBm25Percent?: number | null
    jdText?: string | null
    acceptedDecisionsCount?: number
  } = {},
): LiveAtsProjection | null {
  if (!draft || !guidance) return null
  const rawBase = guidance.ats_score ?? guidance.overall_match
  if (rawBase == null || Number.isNaN(rawBase)) return null

  const baseScore = Math.max(0, Math.min(100, Math.round(rawBase)))
  const coverage = computeLiveKeywordCoverage(draft, guidance)
  const corpus = buildResumeSearchCorpus(draft)
  const bm25Percent = computeBm25TermCoverage(corpus, options.jdText)

  const baselineMatched = options.initialMatchedKeywords ?? new Set(
    (guidance.strengths ?? [])
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  )

  const newlyMatchedKeywords: string[] = []
  let lostCount = 0

  if (coverage) {
    for (const item of coverage.items) {
      const key = item.keyword.toLowerCase()
      if (item.matched && !baselineMatched.has(key)) {
        newlyMatchedKeywords.push(item.keyword)
      } else if (!item.matched && baselineMatched.has(key)) {
        lostCount += 1
      }
    }
  }

  // Weight each newly closed missing skill dynamically based on total gap size (4..6 pts each)
  const missingPoolSize = Math.max(
    1,
    (coverage?.items.filter((item) => !baselineMatched.has(item.keyword.toLowerCase())).length) || 1,
  )
  const headroom = Math.max(
    12,
    (guidance.potential_score && guidance.potential_score > baseScore
      ? guidance.potential_score - baseScore + 6
      : 96 - baseScore),
  )
  const perSkillGain = Math.min(6, Math.max(3, Math.round(headroom / Math.min(missingPoolSize + 1, 6))))
  const skillDelta = newlyMatchedKeywords.length * perSkillGain - lostCount * 3

  const bm25Delta =
    bm25Percent != null && options.initialBm25Percent != null
      ? Math.round((bm25Percent - options.initialBm25Percent) * 0.25)
      : 0

  const decisionDelta = (options.acceptedDecisionsCount ?? 0) * 5
  const rawDelta = Math.max(skillDelta + bm25Delta, decisionDelta)
  const liveScore = Math.max(10, Math.min(98, baseScore + rawDelta))

  return {
    baseScore,
    liveScore,
    delta: liveScore - baseScore,
    newlyMatchedKeywords,
    bm25Percent,
  }
}

function normalizeSnippet(text: string): string {
  return text
    .replace(/\*{1,3}|`/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Locate the exact section, entryId, and bulletId inside a live resume draft
 * matching a text snippet handed off from ReportView deep links.
 */
export function findBulletLocationBySnippet(
  draft: StructuredResume | null | undefined,
  snippet: string | null | undefined,
): { section: string; entryId?: string; bulletId: string } | null {
  if (!draft || !snippet) return null
  const needle = normalizeSnippet(snippet)
  if (needle.length < 8) return null
  const needleTokens = new Set(needle.split(' ').filter((w) => w.length > 2))

  type Candidate = { section: string; entryId?: string; bulletId: string; norm: string }
  const candidates: Candidate[] = []

  for (const exp of draft.experience ?? []) {
    for (const b of exp.bullets ?? []) {
      candidates.push({ section: 'experience', entryId: exp.id, bulletId: b.id, norm: normalizeSnippet(b.text) })
    }
  }
  for (const proj of draft.projects ?? []) {
    for (const b of proj.bullets ?? []) {
      candidates.push({ section: 'projects', entryId: proj.id, bulletId: b.id, norm: normalizeSnippet(b.text) })
    }
  }
  for (const edu of draft.education ?? []) {
    for (const d of edu.details ?? []) {
      candidates.push({ section: 'education', entryId: edu.id, bulletId: d.id, norm: normalizeSnippet(d.text) })
    }
  }
  for (const ach of draft.achievements ?? []) {
    candidates.push({ section: 'achievements', entryId: ach.id, bulletId: ach.id, norm: normalizeSnippet(ach.text) })
  }
  for (const sec of draft.custom_sections ?? []) {
    for (const entry of sec.entries ?? []) {
      for (const b of entry.bullets ?? []) {
        candidates.push({ section: sec.id, entryId: entry.id, bulletId: b.id, norm: normalizeSnippet(b.text) })
      }
    }
  }

  // 1. Exact or direct substring match
  for (const cand of candidates) {
    if (!cand.norm) continue
    if (cand.norm === needle || cand.norm.includes(needle) || needle.includes(cand.norm)) {
      return { section: cand.section, entryId: cand.entryId, bulletId: cand.bulletId }
    }
  }

  // 2. High token overlap fallback (>= 65%)
  let best: { cand: Candidate; score: number } | null = null
  for (const cand of candidates) {
    if (!cand.norm || needleTokens.size === 0) continue
    const candTokens = new Set(cand.norm.split(' ').filter((w) => w.length > 2))
    let shared = 0
    for (const t of needleTokens) {
      if (candTokens.has(t)) shared += 1
    }
    const score = shared / needleTokens.size
    if (score >= 0.65 && (!best || score > best.score)) {
      best = { cand, score }
    }
  }

  return best
    ? { section: best.cand.section, entryId: best.cand.entryId, bulletId: best.cand.bulletId }
    : null
}
