import type { ResumeTemplateId } from '../../types'

export const RESUME_DESIGN_PRESETS = {
  professional: {
    id: 'professional',
    name: 'Classic',
    description: 'Balanced spacing and structured sections',
  },
  compact: {
    id: 'compact',
    name: 'Condensed',
    description: 'Denser layout for more content',
  },
  student: {
    id: 'student',
    name: 'Open',
    description: 'Roomier spacing with strong headings',
  },
} satisfies Record<ResumeTemplateId, { id: ResumeTemplateId; name: string; description: string }>
