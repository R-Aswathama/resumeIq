import type { StructuredResume, StructuredResumeLink, VaultAppendItem } from '../../types'
import { hasQuantifiedMetric } from './bulletCoach'

export interface VaultExtractedContact {
  fullName?: string
  email?: string
  phone?: string
  location?: string
  links: Array<{ label: string; url: string }>
}

export interface VaultSyncResult {
  updatedContent: string
  addedCount: number
  addedFields: string[]
}

/**
 * Extract contact information from raw Career Vault markdown text.
 */
export function extractContactFromVaultText(vaultText: string): VaultExtractedContact {
  const result: VaultExtractedContact = {
    links: [],
  }
  if (!vaultText || !vaultText.trim()) return result

  // 1. Full name
  const nameMatch = vaultText.match(/(?:^|\n)(?:Candidate|Name)\s*:\s*([^\n\r]+)/i)
  if (nameMatch && nameMatch[1].trim()) {
    result.fullName = nameMatch[1].trim()
  }

  // 2. Email
  const emailMatch = vaultText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/)
  if (emailMatch) {
    result.email = emailMatch[0].trim()
  }

  // 3. Phone
  const phoneHeaderMatch = vaultText.match(/(?:^|\n)(?:Phone|Tel|Mobile|Cell)\s*:\s*([^\n\r]+)/i)
  if (phoneHeaderMatch && phoneHeaderMatch[1].trim()) {
    result.phone = phoneHeaderMatch[1].trim()
  } else {
    const rawPhoneMatch = vaultText.match(/(?:^|[^\w])(\+?\d[\d\s\-().]{8,18}\d)/)
    if (rawPhoneMatch) {
      result.phone = rawPhoneMatch[1].trim()
    }
  }

  // 4. Location
  const locMatch = vaultText.match(/(?:^|\n)(?:Location|Based in|City)\s*:\s*([^\n\r]+)/i)
  if (locMatch && locMatch[1].trim()) {
    result.location = locMatch[1].trim()
  }

  // 5. LinkedIn
  const linkedinMatch = vaultText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i)
  if (linkedinMatch) {
    result.links.push({ label: 'LinkedIn', url: linkedinMatch[0].trim() })
  }

  // 6. GitHub
  const githubMatch = vaultText.match(/https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_-]+/i)
  if (githubMatch) {
    result.links.push({ label: 'GitHub', url: githubMatch[0].trim() })
  }

  return result
}

/**
 * Cleanly merges missing resume info into the existing sections of Career Vault notes.
 * If a matching section already exists (e.g. Contact, Summary), it appends into that section
 * instead of generating duplicate, fragmented headings.
 */
export function integrateMissingIntoVault(currentVaultText: string, draft: StructuredResume): VaultSyncResult {
  const vaultText = currentVaultText || ''
  const addedFields: string[] = []
  const newContactLines: string[] = []

  const contact = draft.contact
  if (contact.full_name && !vaultText.includes(contact.full_name)) {
    newContactLines.push(`Candidate: ${contact.full_name}`)
    addedFields.push('name')
  }
  if (contact.email && !vaultText.includes(contact.email)) {
    newContactLines.push(`Email: ${contact.email}`)
    addedFields.push('email')
  }
  if (contact.phone && !vaultText.includes(contact.phone)) {
    newContactLines.push(`Phone: ${contact.phone}`)
    addedFields.push('phone')
  }
  if (contact.location && !vaultText.includes(contact.location)) {
    newContactLines.push(`Location: ${contact.location}`)
    addedFields.push('location')
  }
  if (contact.links?.length) {
    for (const link of contact.links) {
      if (link.url && !vaultText.includes(link.url)) {
        newContactLines.push(`${link.label || 'Link'}: ${link.url}`)
        addedFields.push(link.label?.toLowerCase() || 'link')
      }
    }
  }

  let updated = vaultText

  // 1. Insert missing contact lines into existing contact section if one exists
  if (newContactLines.length > 0) {
    const contactHeaderRegex = /^(#{1,3}\s*(?:contact|profile|personal|candidate|contact\s+information|personal\s+details|profile\s+details)[^\n]*)$/im
    const contactHeaderMatch = updated.match(contactHeaderRegex)

    if (contactHeaderMatch && contactHeaderMatch.index !== undefined) {
      const matchIndex = contactHeaderMatch.index
      const afterHeaderIndex = matchIndex + contactHeaderMatch[0].length

      // Find the end of this section (the next markdown heading or end of text)
      const restOfText = updated.slice(afterHeaderIndex)
      const nextHeadingMatch = restOfText.match(/\n(#{1,3}\s[^\n]+)/)

      if (nextHeadingMatch && nextHeadingMatch.index !== undefined) {
        const insertPos = afterHeaderIndex + nextHeadingMatch.index
        const sectionBody = updated.slice(afterHeaderIndex, insertPos).trimEnd()
        const separator = sectionBody ? '\n' : '\n'
        updated =
          updated.slice(0, afterHeaderIndex) +
          (sectionBody ? `\n${sectionBody.trim()}\n` : '\n') +
          newContactLines.join('\n') +
          '\n' +
          updated.slice(insertPos)
      } else {
        // Section extends to the end of the document
        updated = `${updated.trimEnd()}\n${newContactLines.join('\n')}\n`
      }
    } else {
      // Check if contact key-value lines exist near the top of the file
      const inlineContactRegex = /(?:^|\n)(?:Candidate|Name|Email|Phone|Location|LinkedIn|GitHub)\s*:\s*[^\n]+/gi
      const matches = Array.from(updated.matchAll(inlineContactRegex))

      if (matches.length > 0) {
        const lastMatch = matches[matches.length - 1]
        const insertPos = (lastMatch.index ?? 0) + lastMatch[0].length
        updated = `${updated.slice(0, insertPos)}\n${newContactLines.join('\n')}${updated.slice(insertPos)}`
      } else {
        // No contact section or lines exist: prepend a standard Contact Information header
        if (!updated.trim()) {
          updated = `# Contact Information\n${newContactLines.join('\n')}\n`
        } else {
          updated = `# Contact Information\n${newContactLines.join('\n')}\n\n${updated.trim()}\n`
        }
      }
    }
  }

  // 2. Summary integration into existing summary section if missing
  const summary = draft.summary?.trim()
  if (summary && !updated.includes(summary)) {
    const summaryHeaderRegex = /^(#{1,3}\s*(?:summary|executive\s+summary|professional\s+summary|about|about\s+me)[^\n]*)$/im
    const summaryHeaderMatch = updated.match(summaryHeaderRegex)

    if (summaryHeaderMatch && summaryHeaderMatch.index !== undefined) {
      const afterHeaderIndex = summaryHeaderMatch.index + summaryHeaderMatch[0].length
      const restOfText = updated.slice(afterHeaderIndex)
      const nextHeadingMatch = restOfText.match(/\n(#{1,3}\s[^\n]+)/)

      if (nextHeadingMatch && nextHeadingMatch.index !== undefined) {
        const insertPos = afterHeaderIndex + nextHeadingMatch.index
        updated = `${updated.slice(0, afterHeaderIndex)}\n${summary}\n${updated.slice(insertPos)}`
      } else {
        updated = `${updated.trimEnd()}\n${summary}\n`
      }
      addedFields.push('summary')
    } else if (newContactLines.length === 0) {
      // Only append summary if we didn't add anything else or if specifically needed
      updated = `${updated.trimEnd()}\n\n# Professional Summary\n${summary}\n`
      addedFields.push('summary')
    }
  }

  return {
    updatedContent: updated.trim(),
    addedCount: addedFields.length,
    addedFields,
  }
}

/**
 * Pulls any missing contact details from Career Vault text into the current resume draft.
 */
export function syncVaultIntoResumeDraft(
  vaultText: string,
  currentDraft: StructuredResume
): { updatedDraft: StructuredResume; syncedFields: string[] } {
  const extracted = extractContactFromVaultText(vaultText)
  const contact = { ...currentDraft.contact }
  const syncedFields: string[] = []

  // Full name
  if ((!contact.full_name || contact.full_name === 'Candidate Name') && extracted.fullName) {
    contact.full_name = extracted.fullName
    syncedFields.push('name')
  }

  // Email
  if (!contact.email && extracted.email) {
    contact.email = extracted.email
    syncedFields.push('email')
  }

  // Phone
  if (!contact.phone && extracted.phone) {
    contact.phone = extracted.phone
    syncedFields.push('phone')
  }

  // Location
  if (!contact.location && extracted.location) {
    contact.location = extracted.location
    syncedFields.push('location')
  }

  // Links
  if (extracted.links.length > 0) {
    const existingUrls = new Set(contact.links.map((l: StructuredResumeLink) => l.url.toLowerCase()))
    const newLinks = [...contact.links]
    for (const link of extracted.links) {
      if (!existingUrls.has(link.url.toLowerCase())) {
        newLinks.push({
          id: `link-vault-${newLinks.length + 1}`,
          label: link.label,
          url: link.url,
        })
        existingUrls.add(link.url.toLowerCase())
        syncedFields.push(link.label.toLowerCase())
      }
    }
    contact.links = newLinks
  }

  return {
    updatedDraft: {
      ...currentDraft,
      contact,
    },
    syncedFields,
  }
}

/**
 * Re-evaluates which fields are truly missing across both the resume draft and the vault.
 */
export function calculatePendingMissingFields(
  vaultText: string,
  draft: StructuredResume,
  previousMissing: string[] = []
): string[] {
  const extracted = extractContactFromVaultText(vaultText)

  const hasPhone = Boolean(draft.contact.phone?.trim() || extracted.phone)
  const hasEmail = Boolean(draft.contact.email?.trim() || extracted.email)
  const hasLocation = Boolean(draft.contact.location?.trim() || extracted.location)
  const hasLinkedin = Boolean(
    draft.contact.links?.some((l: StructuredResumeLink) => l.url.toLowerCase().includes('linkedin')) ||
    extracted.links.some((l) => l.url.toLowerCase().includes('linkedin'))
  )
  const hasGithub = Boolean(
    draft.contact.links?.some((l: StructuredResumeLink) => l.url.toLowerCase().includes('github')) ||
    extracted.links.some((l) => l.url.toLowerCase().includes('github'))
  )

  if (previousMissing && previousMissing.length > 0) {
    return previousMissing.filter((field) => {
      const f = field.toLowerCase()
      if (f.includes('phone') && hasPhone) return false
      if (f.includes('email') && hasEmail) return false
      if (f.includes('location') && hasLocation) return false
      if (f.includes('linkedin') && hasLinkedin) return false
      if (f.includes('github') && hasGithub) return false
      return true
    })
  }

  const missing: string[] = []
  if (!hasPhone) missing.push('phone')
  if (!hasEmail) missing.push('email')
  if (!hasLocation) missing.push('location')
  if (!hasLinkedin) missing.push('linkedin')
  return missing
}

function normalizeBulletForVaultMatch(text: string): string {
  return text
    .replace(/\*{1,3}|`/g, '')
    .replace(/^[\s\-•*▪‣◦]+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Check whether a resume bullet (ignoring markdown/punctuation) already exists in the Career Vault.
 */
export function isBulletInVault(bulletText: string, vaultText: string): boolean {
  const normBullet = normalizeBulletForVaultMatch(bulletText)
  if (!normBullet || normBullet.length < 10) return false
  if (!vaultText || !vaultText.trim()) return false
  const normVault = normalizeBulletForVaultMatch(vaultText)
  return normVault.includes(normBullet)
}

/**
 * Scan the active resume draft for quantified bullets that are not yet saved in the Career Vault.
 */
export function findUnsyncedQuantifiedBullets(
  draft: StructuredResume,
  vaultText: string,
): VaultAppendItem[] {
  const items: VaultAppendItem[] = []
  const seen = new Set<string>()

  const consider = (text: string, section: string, entryTitle?: string | null) => {
    const cleaned = text.trim()
    if (!cleaned || cleaned.length < 20) return
    if (!hasQuantifiedMetric(cleaned)) return
    const norm = normalizeBulletForVaultMatch(cleaned)
    if (!norm || seen.has(norm)) return
    if (isBulletInVault(cleaned, vaultText)) return
    seen.add(norm)
    items.push({
      bullet: cleaned,
      section,
      entry_title: entryTitle?.trim() || null,
    })
  }

  for (const exp of draft.experience ?? []) {
    for (const bullet of exp.bullets ?? []) {
      consider(bullet.text, 'experience', exp.organization || exp.title)
    }
  }
  for (const proj of draft.projects ?? []) {
    for (const bullet of proj.bullets ?? []) {
      consider(bullet.text, 'projects', proj.name)
    }
  }
  for (const custom of draft.custom_sections ?? []) {
    const layoutTitle = draft.section_layout?.find((item) => item.section_id === custom.id)?.title
    for (const entry of custom.entries ?? []) {
      for (const bullet of entry.bullets ?? []) {
        consider(bullet.text, layoutTitle || 'custom', entry.heading || layoutTitle)
      }
    }
  }

  return items
}

