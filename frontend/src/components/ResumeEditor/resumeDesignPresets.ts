import type { ResumePresentation, ResumeTemplateId } from '../../types'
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

export interface ResumeStyleRecipe {
  id: 'tech-clean' | 'executive-classic' | 'space-saver'
  name: string
  subtitle: string
  presentation: ResumePresentation
}

export const RESUME_STYLE_RECIPES: ResumeStyleRecipe[] = [
  {
    id: 'tech-clean',
    name: 'Tech Clean',
    subtitle: 'Source Sans · Left header · Navy',
    presentation: {
      template_id: 'student',
      style_options: {
        style_revision: 'style-v2',
        font_family: 'source-sans',
        header_alignment: 'left',
        accent_color: 'navy',
        heading_style: 'clean',
      },
    },
  },
  {
    id: 'executive-classic',
    name: 'Executive Classic',
    subtitle: 'Libertinus · Centered · Ruled',
    presentation: {
      template_id: 'professional',
      style_options: {
        style_revision: 'style-v2',
        font_family: 'libertinus',
        header_alignment: 'center',
        accent_color: 'black',
        heading_style: 'ruled',
      },
    },
  },
  {
    id: 'space-saver',
    name: 'Space Saver',
    subtitle: 'Condensed · 10pt · Narrow · Slate',
    presentation: {
      template_id: 'compact',
      style_options: {
        style_revision: 'style-v2',
        font_family: 'lato',
        font_size: 'small',
        density: 'compact',
        margin: 'narrow',
        accent_color: 'slate',
      },
    },
  },
]
