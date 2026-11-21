import { describe, expect, it } from 'vitest'
import { categorizeSectionTitle, extractVaultSnippets, parseVaultOutline } from './vaultOutline'

describe('vaultOutline parser', () => {
  it('returns an empty array for empty or whitespace-only text', () => {
    expect(parseVaultOutline('')).toEqual([])
    expect(parseVaultOutline('   \n  \n  ')).toEqual([])
  })

  it('parses markdown headings of various levels', () => {
    const text = `# Executive Summary
Some summary notes here.

## Microsoft (2022-2025)
Bullet details here.

### Search Indexer Pipeline
Architecture decisions.

#### Post-Mortem Sev1
Outage mitigation details.`

    const sections = parseVaultOutline(text)
    expect(sections).toHaveLength(4)
    expect(sections[0].title).toBe('Executive Summary')
    expect(sections[1].title).toBe('Microsoft (2022-2025)')
    expect(sections[1].category).toBe('company')
    expect(sections[2].title).toBe('Search Indexer Pipeline')
    expect(sections[2].category).toBe('project')
    expect(sections[3].title).toBe('Post-Mortem Sev1')
    expect(sections[3].category).toBe('incident')
  })

  it('parses bullet-formatted headers used in templates', () => {
    const text = `• Microsoft (2022-2025):
  - Rewrote indexing pipeline in Go.

• [Incident Response & Resilience] (Sev1):
  - Reduced MTTR from 45 min to 4 min.

• [Performance Review / Promotion]:
  - Promoted to Senior Engineer.`

    const sections = parseVaultOutline(text)
    expect(sections).toHaveLength(3)
    expect(sections[0].category).toBe('company')
    expect(sections[1].category).toBe('incident')
    expect(sections[2].category).toBe('review')
  })

  it('parses numbered sections from real-world documents', () => {
    const text = `Resume evidence inventory for Rahul Sharma
1. Current professional profile
Software Engineer at Microsoft

2. Incidents & Reliability
Managed Sev1 issues.`

    const sections = parseVaultOutline(text)
    expect(sections).toHaveLength(2)
    expect(sections[0].title).toBe('1. Current professional profile')
    expect(sections[1].title).toBe('2. Incidents & Reliability')
    expect(sections[1].category).toBe('incident')
  })

  it('correctly tracks character offsets for jumping into the textarea', () => {
    const text = `First line notes
## Second Section
More details here`

    const sections = parseVaultOutline(text)
    expect(sections).toHaveLength(1)
    expect(sections[0].title).toBe('Second Section')
    expect(sections[0].charIndex).toBe('First line notes\n'.length)
    expect(sections[0].lineIndex).toBe(1)
  })

  it('categorizes various software engineering terms correctly', () => {
    expect(categorizeSectionTitle('Sev-1 Database Outage')).toBe('incident')
    expect(categorizeSectionTitle('Annual Performance Review 2024')).toBe('review')
    expect(categorizeSectionTitle('Real-time Kafka Pipeline Migration')).toBe('project')
    expect(categorizeSectionTitle('Amazon Web Services (Senior SDE)')).toBe('company')
    expect(categorizeSectionTitle('Key Metric Highlights: QPS & Latency')).toBe('metric')
    expect(categorizeSectionTitle('Miscellaneous Thoughts')).toBe('general')
  })

  it('extracts searchable Career Vault snippets while skipping contact info, code fences, and years as metrics', () => {
    const text = `Candidate: Jane Doe
Email: jane@example.com

## Microsoft (2022-2025)
- Scaled query pipeline to 2M daily queries, cutting p99 latency by 45%.
\`\`\`sql
SELECT * FROM metrics;
\`\`\`

### System Design Simulator
- Built interactive distributed systems simulator used by 350+ engineers in 2024.`

    const snippets = extractVaultSnippets(text)
    expect(snippets).toHaveLength(2)
    expect(snippets[0].sectionTitle).toBe('Microsoft (2022-2025)')
    expect(snippets[0].category).toBe('company')
    expect(snippets[0].hasMetric).toBe(true)
    expect(snippets[0].metrics).toEqual(expect.arrayContaining(['2M', '45%']))

    expect(snippets[1].sectionTitle).toBe('System Design Simulator')
    expect(snippets[1].category).toBe('project')
    expect(snippets[1].metrics).not.toContain('2024')
  })
})
