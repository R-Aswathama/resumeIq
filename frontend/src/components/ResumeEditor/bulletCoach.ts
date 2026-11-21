import type { InlineBulletRewriteAction } from '../../types'

export type BulletCoachIssueKind =
  | 'weak_opener'
  | 'long_bullet'
  | 'repeated_verb'
  | 'missing_metric'

export interface BulletCoachTip {
  kind: BulletCoachIssueKind
  message: string
  tone: 'warn' | 'info'
  aiAction: InlineBulletRewriteAction
  aiLabel: string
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

function stripFormatting(raw: string): string {
  return raw.replace(/\*{1,3}|`/g, '').replace(/^[\s\-•*▪‣◦]+/, '').replace(/\s+/g, ' ').trim()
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
  options: { skipMetricsCheck?: boolean; isLong?: boolean } = {},
): BulletCoachAnalysis {
  const plain = stripFormatting(rawText)
  if (!plain) {
    return { tip: null, hasMetric: false }
  }

  const words = plain.split(' ').filter(Boolean)
  const hasMetric = hasQuantifiedMetric(plain)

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
