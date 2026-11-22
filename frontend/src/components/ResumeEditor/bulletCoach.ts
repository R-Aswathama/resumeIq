import type { InlineBulletRewriteAction } from '../../types'

export type BulletCoachIssueKind =
  | 'duplicate_bullet'
  | 'weak_opener'
  | 'long_bullet'
  | 'repeated_verb'
  | 'missing_metric'

export interface BulletCoachTip {
  kind: BulletCoachIssueKind
  message: string
  tone: 'warn' | 'info'
  aiAction?: InlineBulletRewriteAction
  aiLabel?: string
}

export interface BulletCoachAnalysis {
  tip: BulletCoachTip | null
  hasMetric: boolean
}

const WEAK_OPENER_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /^worked\s+(?:closely\s+)?(?:on|with)\b/i, label: 'Worked on' },
  { pattern: /^helped\s+(?:to\s+|with\s+)?/i, label: 'Helped' },
  { pattern: /^assisted\s+(?:in\s+|with\s+)?/i, label: 'Assisted' },
  { pattern: /^(?:was\s+)?responsible\s+for\b/i, label: 'Responsible for' },
  { pattern: /^participated\s+in\b/i, label: 'Participated in' },
  { pattern: /^involved\s+in\b/i, label: 'Involved in' },
  { pattern: /^tasked\s+with\b/i, label: 'Tasked with' },
  { pattern: /^contributed\s+to\b/i, label: 'Contributed to' },
  { pattern: /^was\s+part\s+of\b/i, label: 'Was part of' },
  { pattern: /^handled\b/i, label: 'Handled' },
  { pattern: /^supported\b/i, label: 'Supported' },
  { pattern: /^did\b/i, label: 'Did' },
]

// Matches percentages, currency, latency/duration, multipliers, k/M/B scale, SLAs, or quantified counts
// while avoiding bare calendar years like "2024".
const METRIC_SIGNAL_RE =
  /(?:\$\s*\d[\d,.]*\s*[kmb]?|\b\d+(?:\.\d+)?\s*(?:%|percent|ms|milliseconds?|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|x|k|m|b|qps|rps|req\/s|tps|gb|tb|mb)\b|\b\d[\d,]*\+?\s+(?:users?|customers?|clients?|engineers?|developers?|teams?|services?|microservices?|endpoints?|apis?|queries|requests?|events?|pipelines?|deployments?|regions?|nodes?|clusters?|models?|tickets?|bugs?|incidents?|projects?|features?|markets?|countries)\b|\b\d{2,3}\.\d{1,3}%)/i

const YEAR_ONLY_RE = /\b(?:19|20)\d{2}\b/g
const GUARD_METRIC_RE =
  /(?:\$\d[\d,.]*(?:[kmb])?|\d+(?:\.\d+)?\s*(?:%|ms|s\b|x\b|[kmb]\+?\b|\+)|\b\d[\d,]+\+?\b)/gi

const DUPLICATE_STOPWORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of',
  'on', 'or', 'over', 'that', 'the', 'to', 'using', 'via', 'with',
])

function stripFormatting(raw: string): string {
  return raw.replace(/\*{1,3}|`/g, '').replace(/^[\s\-•*▪‣◦]+/, '').replace(/\s+/g, ' ').trim()
}

function normalizeForDuplicate(raw: string): string {
  return stripFormatting(raw)
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractGuardMetrics(raw: string): Set<string> {
  const matches = stripFormatting(raw).match(GUARD_METRIC_RE) ?? []
  const result = new Set<string>()
  for (const m of matches) {
    const clean = m.trim().toLowerCase().replace(/\s+/g, '')
    if (/^(?:19|20)\d{2}$/.test(clean)) continue
    result.add(clean)
  }
  return result
}

function bigramDiceSimilarity(a: string, b: string): number {
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const counts = new Map<string, number>()
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2)
    counts.set(bg, (counts.get(bg) ?? 0) + 1)
  }
  let overlap = 0
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2)
    const count = counts.get(bg) ?? 0
    if (count > 0) {
      overlap += 1
      counts.set(bg, count - 1)
    }
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1))
}

/**
 * Deterministic exact & near-duplicate comparison between two bullets.
 * Guards against false positives when two bullets have different numeric metrics.
 */
export function compareBulletDuplicate(
  rawA: string,
  rawB: string,
): { isDuplicate: boolean; exact: boolean; similarity: number } {
  const normA = normalizeForDuplicate(rawA)
  const normB = normalizeForDuplicate(rawB)
  if (normA.length < 15 || normB.length < 15) {
    return { isDuplicate: false, exact: false, similarity: 0 }
  }
  if (normA === normB) {
    return { isDuplicate: true, exact: true, similarity: 1 }
  }

  const wordsA = normA.split(' ')
  const wordsB = normB.split(' ')
  if (wordsA.length < 6 || wordsB.length < 6) {
    return { isDuplicate: false, exact: false, similarity: 0 }
  }

  const metricsA = extractGuardMetrics(rawA)
  const metricsB = extractGuardMetrics(rawB)
  if (metricsA.size > 0 && metricsB.size > 0) {
    const sameMetrics =
      metricsA.size === metricsB.size &&
      Array.from(metricsA).every((m) => metricsB.has(m))
    if (!sameMetrics) {
      return { isDuplicate: false, exact: false, similarity: 0 }
    }
  }

  const tokensA = new Set(wordsA.filter((w) => w.length > 1 && !DUPLICATE_STOPWORDS.has(w)))
  const tokensB = new Set(wordsB.filter((w) => w.length > 1 && !DUPLICATE_STOPWORDS.has(w)))
  if (tokensA.size < 4 || tokensB.size < 4) {
    return { isDuplicate: false, exact: false, similarity: 0 }
  }

  let shared = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) shared += 1
  }
  const unionSize = tokensA.size + tokensB.size - shared
  const jaccard = unionSize > 0 ? shared / unionSize : 0
  if (jaccard < 0.72) {
    return { isDuplicate: false, exact: false, similarity: jaccard }
  }

  const dice = bigramDiceSimilarity(normA, normB)
  const isNear = (jaccard >= 0.8 && dice >= 0.85) || (jaccard >= 0.88 && dice >= 0.8)
  return {
    isDuplicate: isNear,
    exact: false,
    similarity: Number(Math.max(jaccard, dice).toFixed(2)),
  }
}

export function hasQuantifiedMetric(raw: string): boolean {
  const plain = stripFormatting(raw)
  if (!plain) return false
  if (METRIC_SIGNAL_RE.test(plain)) return true
  // Also catch explicit non-year counts with "+" or slash ratios (e.g. "500+", "3/4", "10x", "40+")
  const withoutYears = plain.replace(YEAR_ONLY_RE, '')
  return /\b\d[\d,.]*\+/.test(withoutYears) || /\b\d+(?:\.\d+)?x\b/i.test(withoutYears)
}

function extractOpeningVerb(raw: string): string | null {
  const plain = stripFormatting(raw)
  if (!plain) return null
  const match = /^([a-zA-Z]{3,})\b/.exec(plain)
  if (!match) return null
  return match[1].toLowerCase()
}

/**
 * Zero-latency local coaching check for a single resume bullet.
 * Returns at most one primary coaching nudge so hints stay calm and actionable.
 */
export function analyzeBulletCoach(
  rawText: string,
  siblingBullets: string[] = [],
  options: { skipMetricsCheck?: boolean; isLong?: boolean; earlierSiblings?: string[] } = {},
): BulletCoachAnalysis {
  const plain = stripFormatting(rawText)
  if (!plain) {
    return { tip: null, hasMetric: false }
  }

  const words = plain.split(' ').filter(Boolean)
  const hasMetric = hasQuantifiedMetric(plain)

  // 0. Exact or near-duplicate of an earlier bullet in the same entry (highest priority)
  const dupPool = options.earlierSiblings ?? siblingBullets
  for (let i = 0; i < dupPool.length; i += 1) {
    const match = compareBulletDuplicate(plain, dupPool[i])
    if (match.isDuplicate) {
      const refNum = options.earlierSiblings ? ` #${i + 1}` : ''
      const pct = Math.round(match.similarity * 100)
      return {
        hasMetric,
        tip: {
          kind: 'duplicate_bullet',
          message: match.exact
            ? `Duplicate of bullet${refNum || ' in this entry'}`
            : `Near-duplicate of bullet${refNum || ' here'} (${pct}% match)`,
          tone: 'warn',
        },
      }
    }
  }

  // 1. Weak passive opener (highest signal, works even on shorter bullets >= 4 words)
  if (words.length >= 4) {
    for (const entry of WEAK_OPENER_PATTERNS) {
      if (entry.pattern.test(plain)) {
        return {
          hasMetric,
          tip: {
            kind: 'weak_opener',
            message: `Weak opener ("${entry.label}")`,
            tone: 'warn',
            aiAction: 'sharpen',
            aiLabel: 'Sharpen with AI',
          },
        }
      }
    }
  }

  // 2. Long bullet wrapping past 2 lines
  if (options.isLong) {
    return {
      hasMetric,
      tip: {
        kind: 'long_bullet',
        message: 'Long bullet',
        tone: 'warn',
        aiAction: 'shorten',
        aiLabel: 'Shorten with AI',
      },
    }
  }

  // 3. Repeated starting verb across sibling bullets in the same entry
  const openingVerb = extractOpeningVerb(plain)
  if (openingVerb && words.length >= 4 && siblingBullets.length > 0) {
    const duplicateCount = siblingBullets.filter((other) => extractOpeningVerb(other) === openingVerb).length
    if (duplicateCount >= 1) {
      const displayVerb = openingVerb[0].toUpperCase() + openingVerb.slice(1)
      return {
        hasMetric,
        tip: {
          kind: 'repeated_verb',
          message: `Repeated opener ("${displayVerb}")`,
          tone: 'info',
          aiAction: 'sharpen',
          aiLabel: 'Vary verb with AI',
        },
      }
    }
  }

  // 4. Missing measurable impact on substantive bullets (>= 8 words)
  if (!options.skipMetricsCheck && !hasMetric && words.length >= 8) {
    return {
      hasMetric: false,
      tip: {
        kind: 'missing_metric',
        message: 'No number or scale yet',
        tone: 'info',
        aiAction: 'vault_metric',
        aiLabel: 'Add Vault metric',
      },
    }
  }

  return { tip: null, hasMetric }
}
