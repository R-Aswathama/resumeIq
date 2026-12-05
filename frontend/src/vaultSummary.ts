import type { CareerVaultResponse } from './types'

export function connectedVaultProfiles(vault: Pick<CareerVaultResponse, 'accounts' | 'platforms'>) {
  return (vault.accounts ?? Object.values(vault.platforms ?? {}))
    .filter(profile => profile?.connected && profile.handle?.trim())
}

export function summarizeVault(vault: Pick<CareerVaultResponse, 'raw_content' | 'records' | 'accounts' | 'platforms'>) {
  const notes = (vault.raw_content ?? '').trim()
  const words = notes ? notes.split(/\s+/).length : 0
  const records = vault.records ?? []
  const profiles = connectedVaultProfiles(vault).length
  const selected = records.filter(record => record.in_resume !== false && record.bullet.trim()).length
  const counts = [[records.length, 'achievement'], [words, 'word'], [profiles, 'profile']] as const
  const label = counts.filter(([count]) => count > 0)
    .map(([count, unit]) => `${count.toLocaleString()} ${unit}${count === 1 ? '' : 's'}`).join(' · ')
  return { label: label || 'Empty', hasContent: Boolean(label), canBuild: words > 0 || selected > 0, selected }
}
