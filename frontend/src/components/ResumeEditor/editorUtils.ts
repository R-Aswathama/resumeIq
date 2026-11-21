import type {
  ResumeProposal,
  StructuredResume,
  StructuredResumeBullet,
} from '../../types'

function nextId(prefix: string): string {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : `${Date.now()}`
  return `${prefix}-${suffix}`
}

export function canApplyProposal(document: StructuredResume, proposal: ResumeProposal): boolean {
  const { section, entry_id: entryId, item_id: itemId, field_name: fieldName } = proposal.target
  const proposedText = proposal.proposed_text ?? ''
  const addedItemId = proposalItemId(proposal.id)
  if (section === 'summary') return true
  if (section === 'achievements' && proposal.operation === 'add' && !entryId) {
    return !document.achievements.some((item) => item.id === addedItemId)
  }
  if (section === 'skills' && proposal.operation === 'add') {
    const group = entryId
      ? document.skills.find((item) => item.id === entryId)
      : document.skills[0]
    return Boolean(group ? !group.skills.includes(proposedText) : !entryId)
  }
  if (!entryId) return false

  if (section === 'experience') {
    const entry = document.experience.find((item) => item.id === entryId)
    if (entry && proposal.operation === 'add' && fieldName === 'bullets') {
      return !entry.bullets.some((item) => item.id === addedItemId)
    }
    return Boolean(entry && (itemId ? entry.bullets.some((item) => item.id === itemId) : fieldName))
  }
  if (section === 'education') {
    const entry = document.education.find((item) => item.id === entryId)
    if (entry && proposal.operation === 'add' && fieldName === 'details') {
      return !entry.details.some((item) => item.id === addedItemId)
    }
    return Boolean(entry && (itemId ? entry.details.some((item) => item.id === itemId) : fieldName))
  }
  if (section === 'projects') {
    const entry = document.projects.find((item) => item.id === entryId)
    if (entry && proposal.operation === 'add' && fieldName === 'bullets') {
      return !entry.bullets.some((item) => item.id === addedItemId)
    }
    if (entry && proposal.operation === 'add' && fieldName === 'technologies') {
      return !entry.technologies.includes(proposedText)
    }
    return Boolean(entry && (itemId ? entry.bullets.some((item) => item.id === itemId) : fieldName))
  }
  if (section === 'achievements') return document.achievements.some((item) => item.id === entryId)
  if (section === 'skills') return document.skills.some((item) => item.id === entryId)
  return false
}

export function applyProposal(
  document: StructuredResume,
  proposal: ResumeProposal,
  replacementText?: string,
): StructuredResume {
  const next = structuredClone(document)
  const text = replacementText ?? proposal.proposed_text ?? ''
  const { section, entry_id: entryId, item_id: itemId, field_name: fieldName } = proposal.target

  if (section === 'summary') {
    next.summary = proposal.operation === 'remove' ? null : text
    return next
  }
  if (section === 'achievements' && proposal.operation === 'add' && !entryId) {
    if (!next.achievements.some((item) => item.id === proposalItemId(proposal.id))) {
      next.achievements.push({ id: proposalItemId(proposal.id), text })
    }
    return next
  }
  if (section === 'skills' && proposal.operation === 'add' && !entryId) {
    const group = next.skills[0] ?? { id: nextId('skill-group'), label: 'Additional', skills: [] }
    if (next.skills.length === 0) next.skills.push(group)
    if (!group.skills.includes(text)) group.skills.push(text)
    return next
  }

  if (section === 'experience') {
    const entry = next.experience.find((item) => item.id === entryId)
    if (!entry) return next
    if (itemId) updateBullet(entry.bullets, itemId, proposal.operation, text)
    else if (fieldName === 'bullets' && proposal.operation === 'add') entry.bullets.push(newBullet(proposalItemId(proposal.id), text))
    else updateField(entry, fieldName, proposal.operation, text)
  } else if (section === 'education') {
    const entry = next.education.find((item) => item.id === entryId)
    if (!entry) return next
    if (itemId) updateBullet(entry.details, itemId, proposal.operation, text)
    else if (fieldName === 'details' && proposal.operation === 'add') entry.details.push(newBullet(proposalItemId(proposal.id), text))
    else updateField(entry, fieldName, proposal.operation, text)
  } else if (section === 'projects') {
    const entry = next.projects.find((item) => item.id === entryId)
    if (!entry) return next
    if (itemId) updateBullet(entry.bullets, itemId, proposal.operation, text)
    else if (fieldName === 'bullets' && proposal.operation === 'add') entry.bullets.push(newBullet(proposalItemId(proposal.id), text))
    else if (fieldName === 'technologies' && proposal.operation === 'add' && !entry.technologies.includes(text)) entry.technologies.push(text)
    else updateField(entry, fieldName, proposal.operation, text)
  } else if (section === 'achievements') {
    const entry = next.achievements.find((item) => item.id === entryId)
    if (entry && fieldName === 'text') entry.text = proposal.operation === 'remove' ? '' : text
  } else if (section === 'skills') {
    const group = next.skills.find((item) => item.id === entryId)
    if (!group) return next
    if (fieldName === 'skills') {
      if (proposal.operation === 'remove') group.skills = group.skills.filter((skill) => skill !== proposal.original_text)
      else if (proposal.operation === 'replace' && proposal.original_text) {
        group.skills = group.skills.map((skill) => skill === proposal.original_text ? text : skill)
      } else if (!group.skills.includes(text)) group.skills.push(text)
    } else if (fieldName === 'label') {
      group.label = proposal.operation === 'remove' ? '' : text
    }
  }
  return next
}

export function revertProposal(document: StructuredResume, proposal: ResumeProposal): StructuredResume {
  if (proposal.operation === 'replace' && proposal.original_text) {
    return applyProposal(document, { ...proposal, operation: 'replace' }, proposal.original_text)
  }
  if (proposal.operation === 'add') {
    const next = structuredClone(document)
    const text = proposal.proposed_text ?? ''
    const { section, entry_id: entryId, field_name: fieldName } = proposal.target
    if (section === 'summary') next.summary = proposal.original_text ?? null
    else if (section === 'achievements' && !entryId) {
      next.achievements = next.achievements.filter((item) => item.id !== proposalItemId(proposal.id))
    } else if (section === 'skills' && !entryId) {
      if (next.skills[0]) removeLastMatchingValue(next.skills[0].skills, text)
    } else if (section === 'skills' && entryId && fieldName === 'skills') {
      const group = next.skills.find((item) => item.id === entryId)
      if (group) removeLastMatchingValue(group.skills, text)
    } else if (section === 'experience' && entryId && fieldName === 'bullets') {
      const entry = next.experience.find((item) => item.id === entryId)
      if (entry) entry.bullets = entry.bullets.filter((item) => item.id !== proposalItemId(proposal.id))
    } else if (section === 'education' && entryId && fieldName === 'details') {
      const entry = next.education.find((item) => item.id === entryId)
      if (entry) entry.details = entry.details.filter((item) => item.id !== proposalItemId(proposal.id))
    } else if (section === 'projects' && entryId) {
      const entry = next.projects.find((item) => item.id === entryId)
      if (entry && fieldName === 'bullets') entry.bullets = entry.bullets.filter((item) => item.id !== proposalItemId(proposal.id))
      if (entry && fieldName === 'technologies') removeLastMatchingValue(entry.technologies, text)
    }
    return next
  }
  if (proposal.operation === 'remove' && proposal.original_text) {
    return applyProposal(document, { ...proposal, operation: 'replace' }, proposal.original_text)
  }
  return document
}

function removeLastMatchingValue(values: string[], value: string) {
  const index = values.lastIndexOf(value)
  if (index >= 0) values.splice(index, 1)
}

function proposalItemId(proposalId: string): string {
  return `proposal-item-${proposalId}`.slice(0, 64)
}

function newBullet(itemId: string, text: string): StructuredResumeBullet {
  return { id: itemId, text }
}

function updateBullet(
  bullets: StructuredResumeBullet[],
  itemId: string,
  operation: ResumeProposal['operation'],
  text: string,
) {
  const index = bullets.findIndex((item) => item.id === itemId)
  if (index < 0) return
  if (operation === 'remove') bullets.splice(index, 1)
  else bullets[index].text = text
}

function updateField<T extends object>(entry: T, fieldName: string, operation: ResumeProposal['operation'], text: string) {
  if (!(fieldName in entry)) return
  const key = fieldName as keyof T
  if (typeof entry[key] !== 'string' && entry[key] !== null && entry[key] !== undefined) return
  entry[key] = (operation === 'remove' ? null : text) as T[keyof T]
}

export function safeLocalFilename(fullName: string, extension: 'pdf' | 'docx' = 'pdf'): string {
  const cleaned = fullName.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '').replace(/\s+/g, ' ').trim()
  return `${cleaned || 'TryResumeIQ Resume'}.${extension}`
}

export function isSectionComplete(document: StructuredResume | null | undefined, tabId: string): boolean {
  if (!document) return false

  if (tabId === 'contact') {
    const contact = document.contact
    if (!contact) return false
    const hasName = Boolean(contact.full_name && contact.full_name.trim().length > 0)
    const hasChannel = Boolean(
      (contact.email && contact.email.trim().length > 0) ||
      (contact.phone && contact.phone.trim().length > 0) ||
      (contact.location && contact.location.trim().length > 0) ||
      (contact.links && contact.links.some((l) => l.url && l.url.trim().length > 0)),
    )
    return hasName && hasChannel
  }

  if (tabId === 'experience') {
    const list = document.experience ?? []
    return list.some(
      (entry) =>
        Boolean(
          (entry.title && entry.title.trim().length > 0) ||
          (entry.organization && entry.organization.trim().length > 0),
        ) && (entry.bullets ?? []).some((b) => b.text && b.text.trim().length > 0),
    )
  }

  if (tabId === 'education') {
    const list = document.education ?? []
    return list.some(
      (entry) =>
        Boolean(
          (entry.institution && entry.institution.trim().length > 0) ||
          (entry.credential && entry.credential.trim().length > 0),
        ),
    )
  }

  if (tabId === 'skills') {
    const groups = document.skills ?? []
    return groups.some((group) => (group.skills ?? []).some((s) => s && s.trim().length > 0))
  }

  if (tabId === 'projects') {
    const list = document.projects ?? []
    return list.some((p) => Boolean(p.name && p.name.trim().length > 0))
  }

  if (tabId === 'achievements') {
    const list = document.achievements ?? []
    return list.some((a) => Boolean(a.text && a.text.trim().length > 0))
  }

  if (tabId === 'summary') {
    return Boolean(document.summary && document.summary.trim().length > 0)
  }

  if (tabId.startsWith('custom-')) {
    const custom = (document.custom_sections ?? []).find((s) => s.id === tabId)
    if (!custom || !custom.entries || custom.entries.length === 0) return false
    return custom.entries.some(
      (e) =>
        Boolean(e.heading && e.heading.trim().length > 0) ||
        Boolean(e.description && e.description.trim().length > 0) ||
        (e.bullets ?? []).some((b) => b.text && b.text.trim().length > 0),
    )
  }

  return false
}

