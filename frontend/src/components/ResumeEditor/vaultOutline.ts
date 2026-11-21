export type VaultSectionCategory = 'company' | 'project' | 'incident' | 'review' | 'metric' | 'general'

export interface VaultSection {
  id: string
  title: string
  cleanTitle: string
  category: VaultSectionCategory
  lineIndex: number
  charIndex: number
}

export function categorizeSectionTitle(title: string): VaultSectionCategory {
  const lower = title.toLowerCase()
  if (/incident|outage|sev-?1|sev-?2|rca|mttr|on-?call|post-?mortem|resilience|recovery/.test(lower)) {
    return 'incident'
  }
  if (/review|feedback|manager|promotion|promo|appraisal|award|recognition|rating|commendation/.test(lower)) {
    return 'review'
  }
  if (/microsoft|google|amazon|meta|apple|netflix|uber|stripe|company|corp|work|experience|employment|intern|staff|senior|engineer|lead/.test(lower)) {
    return 'company'
  }
  if (/metric|qps|latency|dau|mau|savings|\$|scale|sla|throughput|performance/.test(lower)) {
    return 'metric'
  }
  if (/project|initiative|feature|rewrite|pipeline|service|system|infra|architecture|migration|indexer|hackathon/.test(lower)) {
    return 'project'
  }
  return 'general'
}


export function parseVaultOutline(text: string): VaultSection[] {
  if (!text || !text.trim()) return []

  const lines = text.split('\n')
  const sections: VaultSection[] = []
  let charAccumulator = 0

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]
    const line = rawLine.trim()
    const lineCharStart = charAccumulator
    charAccumulator += rawLine.length + 1 // +1 for the newline character

    if (!line) continue

    // 1. Markdown Heading (# Heading, ## Heading, ### Heading)
    const mdMatch = line.match(/^(#{1,4})\s+(.+)$/)
    if (mdMatch) {
      const headingText = mdMatch[2].trim()
      sections.push({
        id: `sec-${i}-${lineCharStart}`,
        title: headingText,
        cleanTitle: headingText.replace(/^[#\s•\-\*\[\]:]+/g, '').replace(/[:\]]$/g, '').trim(),
        category: categorizeSectionTitle(headingText),
        lineIndex: i,
        charIndex: lineCharStart,
      })
      continue
    }

    // 2. Numbered major section (e.g. "1. Current professional profile", "2. Incident history")
    const numMatch = line.match(/^(\d+[\.\)])\s+([A-Z0-9].{3,65})$/)
    if (numMatch && !line.endsWith('.') && !line.includes('because') && !line.includes('which')) {
      const titleText = numMatch[2].trim()
      sections.push({
        id: `sec-${i}-${lineCharStart}`,
        title: `${numMatch[1]} ${titleText}`,
        cleanTitle: titleText,
        category: categorizeSectionTitle(titleText),
        lineIndex: i,
        charIndex: lineCharStart,
      })
      continue
    }

    // 3. Bullet header (e.g. "• Microsoft (2022-2025):", "• [Project Name] (Role):", "• Sev-1 Incident:")
    const bulletMatch = line.match(/^[•\-\*]\s+([A-Z0-9\[].{2,65}[:\]])$/) ||
      line.match(/^[•\-\*]\s+([A-Z][a-zA-Z0-9\s\-_&/]{2,40}\s*\(\d{4}[^\)]*\):?)/)
    if (bulletMatch) {
      const bulletTitle = bulletMatch[1].trim()
      sections.push({
        id: `sec-${i}-${lineCharStart}`,
        title: bulletTitle,
        cleanTitle: bulletTitle.replace(/^[•\-\*\[\s]+|[\]:]+$/g, '').trim(),
        category: categorizeSectionTitle(bulletTitle),
        lineIndex: i,
        charIndex: lineCharStart,
      })
      continue
    }

    // 4. Standalone Header Line (e.g. "EXPERIENCE:", "PROJECTS", "INCIDENTS & ON-CALL:")
    if (
      line.length >= 3 &&
      line.length <= 45 &&
      (line.endsWith(':') || line === line.toUpperCase()) &&
      /^[A-Z0-9\s\-_&/]+:?$/.test(line) &&
      !line.includes('HTTP') &&
      !line.includes('ERROR')
    ) {
      const headerTitle = line.replace(/:$/, '').trim()
      sections.push({
        id: `sec-${i}-${lineCharStart}`,
        title: headerTitle,
        cleanTitle: headerTitle,
        category: categorizeSectionTitle(headerTitle),
        lineIndex: i,
        charIndex: lineCharStart,
      })
    }
  }

  return sections
}

export interface VaultSnippet {
  id: string
  text: string
  sectionTitle: string
  category: VaultSectionCategory
  metrics: string[]
  hasMetric: boolean
}

const METRIC_TOKEN_RE = /(?:\$\d[\d,.]*(?:[kKmMbB])?|\d+(?:\.\d+)?\s*(?:%|ms|s\b|x\b|[kKmMbB]\+?\b|\+\s*(?:users|engineers|clients|accounts|teams|services|regions|queries|requests|incidents|days|weeks|months|years))|\b\d[\d,]+\+?\b)/gi

const CONTACT_LINE_RE = /^(?:candidate|name|email|phone|tel|mobile|cell|location|based in|city|linkedin|github|portfolio|website)\s*:/i

export function extractVaultSnippets(rawText: string): VaultSnippet[] {
  if (!rawText || !rawText.trim()) return []

  const outline = parseVaultOutline(rawText)
  const headingLines = new Map<number, VaultSection>()
  for (const sec of outline) {
    headingLines.set(sec.lineIndex, sec)
  }

  const lines = rawText.split('\n')
  const snippets: VaultSnippet[] = []
  const seen = new Set<string>()
  let currentTitle = 'Career Notes'
  let currentCategory: VaultSectionCategory = 'general'
  let inCodeFence = false

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence
      continue
    }
    if (inCodeFence || !trimmed) continue

    const heading = headingLines.get(i)
    if (heading) {
      currentTitle = heading.cleanTitle || heading.title
      currentCategory = heading.category
      continue
    }

    if (CONTACT_LINE_RE.test(trimmed)) continue
    if (/^https?:\/\/\S+$/i.test(trimmed)) continue

    const cleanText = trimmed.replace(/^[•\-*▪‣◦]\s+/, '').trim()
    if (cleanText.length < 18) continue

    const normalizedKey = cleanText.toLowerCase().replace(/\s+/g, ' ')
    if (seen.has(normalizedKey)) continue
    seen.add(normalizedKey)

    const metrics = Array.from(
      new Set(
        Array.from(cleanText.matchAll(METRIC_TOKEN_RE))
          .map((m) => m[0].trim())
          .filter((token) => {
            // Avoid mistaking standalone 4-digit years (e.g. 2023) for impact metrics
            return !/^(19|20)\d{2}$/.test(token)
          }),
      ),
    ).slice(0, 4)

    snippets.push({
      id: `vault-snippet-${i}`,
      text: cleanText,
      sectionTitle: currentTitle,
      category: metrics.length > 0 && currentCategory === 'general' ? 'metric' : currentCategory,
      metrics,
      hasMetric: metrics.length > 0,
    })
  }

  return snippets
}
