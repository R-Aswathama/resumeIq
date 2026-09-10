import type { ResumeTemplateId } from '../../types'
import classicImage from '../../assets/resume-presets/professional.png'
import classicPdf from '../../assets/resume-presets/professional.pdf'
import condensedImage from '../../assets/resume-presets/compact.png'
import condensedPdf from '../../assets/resume-presets/compact.pdf'
import openImage from '../../assets/resume-presets/student.png'
import openPdf from '../../assets/resume-presets/student.pdf'

export const RESUME_DESIGN_PRESETS = {
  professional: {
    id: 'professional',
    name: 'Classic',
    description: 'Balanced spacing and structured sections',
    previewImage: classicImage,
    previewPdf: classicPdf,
  },
  compact: {
    id: 'compact',
    name: 'Condensed',
    description: 'Denser layout for more content',
    previewImage: condensedImage,
    previewPdf: condensedPdf,
  },
  student: {
    id: 'student',
    name: 'Open',
    description: 'Roomier spacing with strong headings',
    previewImage: openImage,
    previewPdf: openPdf,
  },
} satisfies Record<ResumeTemplateId, {
  id: ResumeTemplateId
  name: string
  description: string
  previewImage: string
  previewPdf: string
}>
