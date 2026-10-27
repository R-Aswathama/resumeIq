import type { BulletUpgrade, StructuredResume, VaultAddition, VaultRemediation } from '../../types'

export function applyBulletUpgradeToResume(
  draft: StructuredResume,
  upgrade: BulletUpgrade,
  customImprovedText?: string,
): StructuredResume {
  const next = structuredClone(draft)
  const replacementText = (customImprovedText || upgrade.improved).trim()
  let applied = false

  // Search experience bullets
  for (const exp of next.experience || []) {
    for (const bullet of exp.bullets || []) {
      if (
        (upgrade.bullet_id && bullet.id === upgrade.bullet_id) ||
        bullet.text.trim() === upgrade.original.trim()
      ) {
        bullet.text = replacementText
        applied = true
        break
      }
    }
    if (applied) break
  }

  // If not in experience, search projects
  if (!applied) {
    for (const proj of next.projects || []) {
      for (const bullet of proj.bullets || []) {
        if (
          (upgrade.bullet_id && bullet.id === upgrade.bullet_id) ||
          bullet.text.trim() === upgrade.original.trim()
        ) {
          bullet.text = replacementText
          applied = true
          break
        }
      }
      if (applied) break
    }
  }

  // If not in projects, search custom sections
  if (!applied && next.custom_sections) {
    for (const custom of next.custom_sections) {
      for (const entry of custom.entries || []) {
        for (const bullet of entry.bullets || []) {
          if (
            (upgrade.bullet_id && bullet.id === upgrade.bullet_id) ||
            bullet.text.trim() === upgrade.original.trim()
          ) {
            bullet.text = replacementText
            applied = true
            break
          }
        }
        if (applied) break
      }
      if (applied) break
    }
  }

  return next
}

export function applyAllUpgradesToResume(
  draft: StructuredResume,
  upgrades: BulletUpgrade[],
): StructuredResume {
  let current = draft
  for (const up of upgrades) {
    current = applyBulletUpgradeToResume(current, up)
  }
  return current
}

export function applyVaultAdditionToResume(
  draft: StructuredResume,
  addition: VaultAddition,
): StructuredResume {
  const next = structuredClone(draft)
  const newBullet = {
    id: `vault-add-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    text: addition.bullet.trim(),
  }

  if (addition.section === 'projects' || !next.experience || next.experience.length === 0) {
    if (!next.projects) next.projects = []
    const existingProject = next.projects.find(
      (p) => p.name.toLowerCase() === addition.entry_title.toLowerCase(),
    )
    if (existingProject) {
      existingProject.bullets.push(newBullet)
    } else {
      next.projects.unshift({
        id: `proj-${Date.now()}`,
        name: addition.entry_title,
        links: [],
        technologies: [],
        bullets: [newBullet],
      })
    }
  } else {
    const targetExp =
      next.experience.find(
        (e) => (e.organization || '').toLowerCase() === addition.entry_title.toLowerCase(),
      ) || next.experience[0]
    targetExp.bullets.push(newBullet)
  }

  return next
}

export function applyVaultRemediationToResume(
  draft: StructuredResume,
  remediation: VaultRemediation,
): StructuredResume {
  const next = structuredClone(draft)
  const newBullet = {
    id: `vault-rem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    text: remediation.recommended_bullet.trim(),
  }

  const targetSection = remediation.target_section?.toLowerCase() === 'projects' ? 'projects' : 'experience'
  const entryHint = (remediation.target_entry || '').trim().toLowerCase()

  if (targetSection === 'projects' || !next.experience || next.experience.length === 0) {
    if (!next.projects) next.projects = []
    const existingProject = entryHint
      ? next.projects.find((p) => p.name.toLowerCase().includes(entryHint) || entryHint.includes(p.name.toLowerCase()))
      : next.projects[0]

    if (existingProject) {
      if (!existingProject.bullets) existingProject.bullets = []
      existingProject.bullets.push(newBullet)
    } else {
      next.projects.unshift({
        id: `proj-${Date.now()}`,
        name: remediation.target_entry?.trim() || 'Projects',
        links: [],
        technologies: [],
        bullets: [newBullet],
      })
    }
  } else {
    const existingExp = entryHint
      ? next.experience.find(
          (e) =>
            (e.organization || '').toLowerCase().includes(entryHint) ||
            entryHint.includes((e.organization || '').toLowerCase()) ||
            (e.title || '').toLowerCase().includes(entryHint),
        )
      : null

    const targetExp = existingExp || next.experience[0]
    if (!targetExp.bullets) targetExp.bullets = []
    targetExp.bullets.push(newBullet)
  }

  return next
}
