export interface JdUrlHints {
  company: string | null
  role: string | null
  board: string | null
}

export interface JdUrlFallbackInfo extends JdUrlHints {
  requiresManualText: boolean
  sourceUrl: string
  reason: string
}

export interface ErrorWithJdFallback extends Error {
  jdFallback?: JdUrlHints & { requiresManualText: boolean }
}

const KNOWN_JOB_BOARDS: Array<[string, string]> = [
  ['linkedin.com', 'LinkedIn'],
  ['myworkdayjobs.com', 'Workday'],
  ['myworkdaysite.com', 'Workday'],
  ['greenhouse.io', 'Greenhouse'],
  ['lever.co', 'Lever'],
  ['ashbyhq.com', 'Ashby'],
  ['indeed.com', 'Indeed'],
  ['glassdoor.com', 'Glassdoor'],
  ['smartrecruiters.com', 'SmartRecruiters'],
  ['icims.com', 'iCIMS'],
  ['bamboohr.com', 'BambooHR'],
  ['wellfound.com', 'Wellfound'],
  ['angel.co', 'Wellfound'],
  ['taleo.net', 'Taleo'],
  ['jobvite.com', 'Jobvite'],
  ['workable.com', 'Workable'],
]

const GENERIC_URL_SEGMENTS = new Set([
  'job', 'jobs', 'career', 'careers', 'apply', 'view', 'detail', 'details',
  'posting', 'postings', 'position', 'positions', 'opening', 'openings',
  'opportunity', 'opportunities', 'role', 'roles', 'requisition', 'search',
  'en', 'en-us', 'en-gb', 'us', 'uk', 'ca', 'in', 'de', 'fr', 'global',
  'external', 'internal', 'boards', 'board', 'public', 'portal', 'authwall',
  'login', 'signin', 'signup', 'checkpoint', 'uas', 'wday', 'cxs', 'd', 'j',
])

const TECH_ACRONYMS: Record<string, string> = {
  ai: 'AI', ml: 'ML', nlp: 'NLP', llm: 'LLM', api: 'API',
  qa: 'QA', sre: 'SRE', ui: 'UI', ux: 'UX', ios: 'iOS',
  devops: 'DevOps', devsecops: 'DevSecOps', mlops: 'MLOps',
  sql: 'SQL', aws: 'AWS', gcp: 'GCP', php: 'PHP', swe: 'SWE',
  sde: 'SDE', pm: 'PM', tpm: 'TPM', vp: 'VP', cto: 'CTO',
  ceo: 'CEO', hr: 'HR', it: 'IT', bi: 'BI', etl: 'ETL',
  ii: 'II', iii: 'III', iv: 'IV',
}

const MINOR_WORDS = new Set(['of', 'and', 'in', 'for', 'at', 'to', 'the', 'a', 'an'])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HEX_OR_NUM_ID_RE = /^(?:[0-9]+|[0-9a-f]{12,}|[a-z]{0,3}[0-9]{4,})$/i
const TRAILING_REQ_ID_RE = /(?:[_-]+(?:r|jr|req|job|id)?[0-9]{3,}|[_-]+[0-9a-f]{8,})+$/i

const URL_FALLBACK_MESSAGE_RE =
  /requires a login|blocks automated|paste the (?:job description )?text instead|couldn't extract a usable job description|could not fetch the job link|took too long to load|too many redirects|compressed content|page is too large|could not resolve the job link|redirect was malformed/i

function formatSlugPhrase(raw: string): string | null {
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    decoded = raw
  }
  const withoutExt = decoded.trim().replace(/\.[a-z0-9]{2,5}$/i, '')
  if (!withoutExt || UUID_RE.test(withoutExt) || HEX_OR_NUM_ID_RE.test(withoutExt)) {
    return null
  }
  const cleaned = withoutExt
    .replace(TRAILING_REQ_ID_RE, '')
    .replace(/^[-_\s]+|[-_\s]+$/g, '')

  if (!cleaned || UUID_RE.test(cleaned) || HEX_OR_NUM_ID_RE.test(cleaned)) {
    return null
  }
  const tokens = cleaned.split(/[-_+\s]+/).filter(Boolean)
  while (tokens.length > 0 && HEX_OR_NUM_ID_RE.test(tokens[tokens.length - 1])) {
    tokens.pop()
  }
  if (tokens.length === 0) return null

  const formatted = tokens.slice(0, 12).map((tok, idx) => {
    const lower = tok.toLowerCase()
    if (lower in TECH_ACRONYMS) return TECH_ACRONYMS[lower]
    if (idx > 0 && MINOR_WORDS.has(lower)) return lower
    if (tok === tok.toLowerCase() || tok === tok.toUpperCase()) {
      return tok.charAt(0).toUpperCase() + tok.slice(1).toLowerCase()
    }
    return tok
  })

  const phrase = formatted.join(' ').trim()
  if (phrase.length < 2 || GENERIC_URL_SEGMENTS.has(phrase.toLowerCase())) {
    return null
  }
  return phrase
}

export function extractJobUrlHints(url: string): JdUrlHints {
  const trimmed = url.trim()
  if (!trimmed) return { company: null, role: null, board: null }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { company: null, role: null, board: null }
  }

  const host = parsed.hostname.toLowerCase()
  if (!host) return { company: null, role: null, board: null }

  let board: string | null = null
  for (const [domain, label] of KNOWN_JOB_BOARDS) {
    if (host === domain || host.endsWith(`.${domain}`)) {
      board = label
      break
    }
  }

  const segments = parsed.pathname.split('/').filter(Boolean)
  let company: string | null = null
  let role: string | null = null

  if (host.endsWith('linkedin.com')) {
    const viewIdx = segments.findIndex((seg) => seg.toLowerCase() === 'view')
    if (viewIdx >= 0 && viewIdx + 1 < segments.length) {
      let slug = segments[viewIdx + 1]
      try {
        slug = decodeURIComponent(slug)
      } catch {}
      slug = slug.replace(/-\d{5,}$/, '')
      const match = slug.match(/^(.+?)-at-([a-z0-9-]+)$/i)
      if (match) {
        role = formatSlugPhrase(match[1])
        company = formatSlugPhrase(match[2])
      } else {
        role = formatSlugPhrase(slug)
      }
    }
    return { company, role, board }
  }

  if (host.endsWith('myworkdayjobs.com') || host.endsWith('myworkdaysite.com')) {
    const sub = host.split('.')[0]
    if (sub && !['www', 'wd1', 'wd2', 'wd3', 'wd5'].includes(sub)) {
      company = formatSlugPhrase(sub)
    }
    const jobIdx = segments.findIndex((seg) => seg.toLowerCase() === 'job')
    if (jobIdx >= 0) {
      const tail = segments.slice(jobIdx + 1)
      if (tail.length >= 1) {
        role = formatSlugPhrase(tail[tail.length - 1])
      }
    }
    return { company, role, board }
  }

  if (
    ['jobs.lever.co', 'jobs.ashbyhq.com', 'boards.greenhouse.io', 'job-boards.greenhouse.io', 'apply.workable.com'].includes(host)
  ) {
    if (segments.length > 0) {
      company = formatSlugPhrase(segments[0])
    }
    for (const seg of segments.slice(1)) {
      if (GENERIC_URL_SEGMENTS.has(seg.toLowerCase())) continue
      const candidate = formatSlugPhrase(seg)
      if (candidate) {
        role = candidate
        break
      }
    }
    return { company, role, board }
  }

  if (host.endsWith('smartrecruiters.com') && segments.length > 0) {
    company = formatSlugPhrase(segments[0])
    for (const seg of segments.slice(1)) {
      const candidate = formatSlugPhrase(seg.replace(/^\d+-/, ''))
      if (candidate) {
        role = candidate
        break
      }
    }
    return { company, role, board }
  }

  if (host.endsWith('bamboohr.com') || host.endsWith('icims.com')) {
    const sub = host.split('.')[0]
    if (sub && !['www', 'careers', 'jobs'].includes(sub)) {
      company = formatSlugPhrase(sub)
    }
  }

  if (!company && !board) {
    const parts = host.split('.').filter(Boolean)
    if (parts.length >= 3 && ['careers', 'jobs', 'apply', 'hire', 'work', 'www'].includes(parts[0])) {
      company = formatSlugPhrase(parts[1])
    } else if (parts.length >= 2 && parts[0] !== 'www') {
      company = formatSlugPhrase(parts[0])
    }
  }

  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const seg = segments[i]
    if (GENERIC_URL_SEGMENTS.has(seg.toLowerCase())) continue
    const candidate = formatSlugPhrase(seg)
    if (candidate && (!company || candidate.toLowerCase() !== company.toLowerCase())) {
      if (candidate.includes(' ') || candidate.length >= 4) {
        role = candidate
        break
      }
    }
  }

  return { company, role, board }
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function resolveJdUrlFallback(caught: unknown, sourceUrl: string): JdUrlFallbackInfo | null {
  const trimmedUrl = sourceUrl.trim()
  if (!trimmedUrl) return null

  const errorObj = caught instanceof Error ? (caught as ErrorWithJdFallback) : null
  const message = errorObj?.message ?? (typeof caught === 'string' ? caught : '')
  const serverFallback = errorObj?.jdFallback

  const shouldFallback = Boolean(serverFallback?.requiresManualText) || URL_FALLBACK_MESSAGE_RE.test(message)
  if (!shouldFallback) return null

  const localHints = extractJobUrlHints(trimmedUrl)
  return {
    requiresManualText: true,
    company: serverFallback?.company ?? localHints.company,
    role: serverFallback?.role ?? localHints.role,
    board: serverFallback?.board ?? localHints.board,
    sourceUrl: trimmedUrl,
    reason: message || 'Could not read that job link automatically.',
  }
}
