import { describe, expect, it } from 'vitest'
import {
  calculatePendingMissingFields,
  extractContactFromVaultText,
  findUnsyncedQuantifiedBullets,
  integrateMissingIntoVault,
  isBulletInVault,
  syncVaultIntoResumeDraft,
} from './vaultSyncUtils'
import type { StructuredResume } from '../../types'

function createSampleDraft(overrides?: Partial<StructuredResume['contact']>): StructuredResume {
  return {
    schema_version: '2',
    contact: {
      full_name: 'Rahul Sharma',
      email: 'rahul@example.com',
      phone: '+91 98993 85414',
      location: 'Hyderabad, India',
      links: [{ id: 'link-1', label: 'LinkedIn', url: 'https://linkedin.com/in/rahulsharma' }],
      ...overrides,
    },
    summary: 'Experienced Software Engineer with a focus on cloud and AI platforms.',
    experience: [],
    education: [],
    skills: [],
    projects: [],
    achievements: [],
    custom_sections: [],
    section_order: ['summary', 'experience', 'education', 'skills'],
  }
}

describe('vaultSyncUtils', () => {
  describe('extractContactFromVaultText', () => {
    it('extracts name, email, phone, location, and links from vault text', () => {
      const vaultText = `
Candidate: Jane Doe
Email: jane.doe@example.com
Phone: +1 (555) 234-5678
Location: Seattle, WA
LinkedIn: https://linkedin.com/in/janedoe
GitHub: https://github.com/janedoe

## Work Experience
- Software Engineer at BigTech
`
      const result = extractContactFromVaultText(vaultText)
      expect(result.fullName).toBe('Jane Doe')
      expect(result.email).toBe('jane.doe@example.com')
      expect(result.phone).toBe('+1 (555) 234-5678')
      expect(result.location).toBe('Seattle, WA')
      expect(result.links).toEqual([
        { label: 'LinkedIn', url: 'https://linkedin.com/in/janedoe' },
        { label: 'GitHub', url: 'https://github.com/janedoe' },
      ])
    })

    it('handles empty or missing contact details gracefully', () => {
      const result = extractContactFromVaultText('Just some raw notes about Kubernetes and Go.')
      expect(result.fullName).toBeUndefined()
      expect(result.email).toBeUndefined()
      expect(result.phone).toBeUndefined()
      expect(result.location).toBeUndefined()
      expect(result.links).toEqual([])
    })
  })

  describe('integrateMissingIntoVault', () => {
    it('appends missing contact fields into an existing Contact section without creating a new section', () => {
      const currentVault = `# Contact Information
Candidate: Rahul Sharma
Email: rahul@example.com

# Experience
Software Engineer at Microsoft
`
      const draft = createSampleDraft({
        phone: '+91 98993 85414',
        location: 'Hyderabad, India',
      })

      const result = integrateMissingIntoVault(currentVault, draft)
      expect(result.addedFields).toContain('phone')
      expect(result.addedFields).toContain('location')

      // Should not contain duplicate "### Updated Profile Details" or new sections
      expect(result.updatedContent).not.toContain('### Updated Profile Details')
      expect(result.updatedContent).toContain(
        `# Contact Information\nCandidate: Rahul Sharma\nEmail: rahul@example.com\nPhone: +91 98993 85414\nLocation: Hyderabad, India`
      )
      expect(result.updatedContent).toContain('# Experience\nSoftware Engineer at Microsoft')
    })

    it('appends missing fields after existing contact lines when no markdown heading exists', () => {
      const currentVault = `Candidate: Rahul Sharma
Email: rahul@example.com

## Experience
- Microsoft Purview billing workflows
`
      const draft = createSampleDraft({
        phone: '+91 98993 85414',
      })

      const result = integrateMissingIntoVault(currentVault, draft)
      expect(result.addedFields).toContain('phone')
      expect(result.updatedContent).toContain('Email: rahul@example.com\nPhone: +91 98993 85414')
      expect(result.updatedContent).not.toContain('### Updated Profile Details')
    })

    it('prepends a clean Contact Information header if no contact section or lines exist', () => {
      const currentVault = `## Experience
- Scaled distributed database queries
`
      const draft = createSampleDraft()
      const result = integrateMissingIntoVault(currentVault, draft)

      expect(result.updatedContent.startsWith('# Contact Information')).toBe(true)
      expect(result.updatedContent).toContain('Candidate: Rahul Sharma')
      expect(result.updatedContent).toContain('Phone: +91 98993 85414')
      expect(result.updatedContent).toContain('## Experience')
    })

    it('inserts summary into existing Summary heading instead of creating duplicate section', () => {
      const currentVault = `# Contact Information
Candidate: Rahul Sharma

# Professional Summary
Old brief summary

# Experience
`
      const draft = createSampleDraft()
      draft.summary = 'New comprehensive executive summary with key accomplishments.'

      const result = integrateMissingIntoVault(currentVault, draft)
      expect(result.updatedContent).toContain('# Professional Summary\nNew comprehensive executive summary')
      expect(result.updatedContent).not.toContain('### Executive Summary')
    })
  })

  describe('syncVaultIntoResumeDraft', () => {
    it('backfills missing resume fields from Career Vault text into the draft', () => {
      const vaultText = `
Candidate: Rahul Sharma
Email: rahul@example.com
Phone: +91 98993 85414
Location: Hyderabad, India
LinkedIn: https://linkedin.com/in/rahulsharma
`
      // Draft has no phone, location, or linkedin
      const draft = createSampleDraft({
        phone: '',
        location: '',
        links: [],
      })

      const { updatedDraft, syncedFields } = syncVaultIntoResumeDraft(vaultText, draft)
      expect(syncedFields).toContain('phone')
      expect(syncedFields).toContain('location')
      expect(syncedFields).toContain('linkedin')

      expect(updatedDraft.contact.phone).toBe('+91 98993 85414')
      expect(updatedDraft.contact.location).toBe('Hyderabad, India')
      expect(updatedDraft.contact.links).toHaveLength(1)
      expect(updatedDraft.contact.links[0].url).toBe('https://linkedin.com/in/rahulsharma')
    })

    it('does not overwrite existing non-empty draft fields', () => {
      const vaultText = `Phone: +1 555-9999`
      const draft = createSampleDraft({ phone: '+91 98993 85414' })

      const { updatedDraft, syncedFields } = syncVaultIntoResumeDraft(vaultText, draft)
      expect(syncedFields).not.toContain('phone')
      expect(updatedDraft.contact.phone).toBe('+91 98993 85414')
    })
  })

  describe('calculatePendingMissingFields', () => {
    it('clears missing fields when present in either the draft or the vault', () => {
      const vaultText = 'Phone: +91 98993 85414\nEmail: rahul@example.com'
      const draft = createSampleDraft({
        phone: '', // missing in draft, but present in vault
        location: 'Hyderabad, India', // present in draft
        email: 'rahul@example.com',
        links: [{ id: '1', label: 'LinkedIn', url: 'https://linkedin.com/in/rahul' }],
      })

      const missing = calculatePendingMissingFields(vaultText, draft, ['phone', 'email', 'location', 'linkedin'])
      expect(missing).toEqual([])
    })

    it('retains fields that are truly missing in both draft and vault', () => {
      const vaultText = 'Candidate: Rahul Sharma'
      const draft = createSampleDraft({
        phone: '',
        location: '',
        links: [],
      })

      const missing = calculatePendingMissingFields(vaultText, draft, ['phone', 'location', 'linkedin'])
      expect(missing).toContain('phone')
      expect(missing).toContain('location')
      expect(missing).toContain('linkedin')
    })
  })

  describe('2-way quantified bullet sync helpers', () => {
    it('detects bullets already present in Vault ignoring markdown and punctuation', () => {
      const vaultText = '## Acme Cloud\n- Reduced **p99 latency** by 45% across 2M daily queries.'
      expect(isBulletInVault('Reduced p99 latency by 45% across 2M daily queries', vaultText)).toBe(true)
      expect(isBulletInVault('Saved $120k annually in cloud spend.', vaultText)).toBe(false)
    })

    it('finds only unsynced quantified bullets across experience and projects', () => {
      const draft: StructuredResume = {
        ...createSampleDraft(),
        experience: [
          {
            id: 'exp-1',
            organization: 'Acme Cloud',
            title: 'Engineer',
            bullets: [
              { id: 'b-1', text: 'Reduced p99 latency by 45% across 2M daily queries.' },
              { id: 'b-2', text: 'Saved $120k annually by rightsizing Kubernetes nodes.' },
              { id: 'b-3', text: 'Collaborated across teams on backend architecture.' },
            ],
          },
        ],
      }
      const vaultText = '## Acme Cloud\n- Reduced p99 latency by 45% across 2M daily queries.'
      const unsynced = findUnsyncedQuantifiedBullets(draft, vaultText)
      expect(unsynced).toEqual([
        {
          bullet: 'Saved $120k annually by rightsizing Kubernetes nodes.',
          section: 'experience',
          entry_title: 'Acme Cloud',
        },
      ])
    })
  })
})
