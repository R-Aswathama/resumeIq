import { Packer } from 'docx'
import { describe, expect, it } from 'vitest'
import type { ResumePresentation, StructuredResume } from '../../types'
import {
  buildResumeDocxDocument,
  parseInlineMarkdownSegments,
  resumeDocxBlob,
  US_LETTER_PAGE_SIZE,
} from './resumeDocx'

function sampleResume(): StructuredResume {
  return {
    schema_version: '2',
    contact: {
      full_name: 'Jane Doe',
      email: 'jane@example.com',
      phone: '(555) 123-4567',
      location: 'San Francisco, CA',
      links: [{ id: 'l-1', label: 'GitHub', url: 'https://github.com/janedoe' }],
    },
    summary: 'Backend engineer scaling **distributed APIs** in *Python*.',
    experience: [
      {
        id: 'exp-1',
        organization: 'Acme Cloud',
        title: 'Senior Backend Engineer',
        location: 'San Francisco, CA',
        start_date: 'Jan 2022',
        end_date: 'Present',
        bullets: [
          { id: 'b-1', text: 'Cut **p99 latency by 45%** using `Redis` across 2M daily queries.' },
        ],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'PulseCache',
        technologies: ['Go', 'Redis'],
        start_date: '2023',
        links: [{ id: 'pl-1', label: 'Repo', url: 'https://github.com/janedoe/pulsecache' }],
        bullets: [{ id: 'pb-1', text: 'Built sharded cache handling 100k ops/sec.' }],
      },
    ],
    education: [
      {
        id: 'edu-1',
        institution: 'State University',
        credential: 'B.S. in Computer Science',
        gpa: '3.9',
        start_date: '2017',
        end_date: '2021',
        location: 'Austin, TX',
        coursework: ['Distributed Systems', 'Databases'],
        details: [],
      },
    ],
    skills: [{ id: 's-1', label: 'Languages', skills: ['Python', 'Go', 'TypeScript'] }],
    achievements: [{ id: 'a-1', text: 'Winner, Cloud Hackathon 2024', url: 'https://example.com/award' }],
    custom_sections: [
      {
        id: 'custom-certs',
        entries: [
          {
            id: 'c-1',
            heading: 'AWS Solutions Architect',
            subheading: 'Amazon Web Services',
            start_date: '2024',
            links: [],
            bullets: [{ id: 'cb-1', text: 'Professional level certification.' }],
          },
        ],
      },
    ],
    section_layout: [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
      { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
      { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
      { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: false },
      { section_id: 'custom-certs', section_type: 'custom', title: 'Certifications', visible: true },
    ],
    section_order: ['summary', 'experience', 'projects', 'education', 'skills', 'achievements'],
  }
}

describe('resumeDocx', () => {
  it('defines US Letter dimensions in DXA', () => {
    expect(US_LETTER_PAGE_SIZE.width).toBe(12240)
    expect(US_LETTER_PAGE_SIZE.height).toBe(15840)
  })

  it('parses inline markdown bold, italic, bold-italic, and code segments cleanly', () => {
    expect(parseInlineMarkdownSegments('Cut **latency** by *45%* using `Redis` and ***fast*** paths.')).toEqual([
      { text: 'Cut ' },
      { text: 'latency', bold: true },
      { text: ' by ' },
      { text: '45%', italics: true },
      { text: ' using ' },
      { text: 'Redis', code: true },
      { text: ' and ' },
      { text: 'fast', bold: true, italics: true },
      { text: ' paths.' },
    ])
  })

  it('builds a valid .docx blob respecting presentation styles, PositionalTab, numbering, and hidden sections', async () => {
    const presentation: ResumePresentation = {
      template_id: 'compact',
      style_options: {
        style_revision: 'style-v2',
        font_family: 'libertinus',
        font_size: 10,
        margin: 0.5,
        accent_color: 'navy',
        density: 'compact',
        heading_style: 'ruled',
        header_alignment: 'left',
      },
    }

    const doc = buildResumeDocxDocument(sampleResume(), presentation)
    const buffer = await Packer.toBuffer(doc)
    expect(buffer.byteLength).toBeGreaterThan(4000)

    const blob = await resumeDocxBlob(sampleResume(), presentation)
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    expect(blob.size).toBeGreaterThan(4000)

    // Verify DOCX ZIP archive contains valid OOXML markers
    const { inflateRawSync } = await import('zlib')
    const bytes = new Uint8Array(buffer)
    const decoder = new TextDecoder('utf-8', { fatal: false })
    let documentXml = ''
    let offset = 0
    while (offset + 30 < bytes.length) {
      if (bytes[offset] === 0x50 && bytes[offset + 1] === 0x4b && bytes[offset + 2] === 0x03 && bytes[offset + 3] === 0x04) {
        const view = new DataView(bytes.buffer, bytes.byteOffset + offset)
        const method = view.getUint16(8, true)
        const compSize = view.getUint32(18, true)
        const nameLen = view.getUint16(26, true)
        const extraLen = view.getUint16(28, true)
        const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen))
        const dataStart = offset + 30 + nameLen + extraLen
        const rawData = bytes.subarray(dataStart, dataStart + compSize)
        if (name === 'word/document.xml') {
          documentXml = decoder.decode(method === 8 ? inflateRawSync(rawData) : rawData)
          break
        }
        offset = dataStart + compSize
      } else {
        offset += 1
      }
    }

    expect(documentXml).toContain('Jane Doe')
    expect(documentXml).toContain('Acme Cloud')
    expect(documentXml).toContain('PulseCache')
    expect(documentXml).toContain('AWS Solutions Architect')
    // Hidden section (Achievements) must not appear
    expect(documentXml).not.toContain('Cloud Hackathon 2024')
    // Must use US Letter DXA + 0.5in (720 DXA) margins
    expect(documentXml).toContain('w:w="12240"')
    expect(documentXml).toContain('w:h="15840"')
    expect(documentXml).toContain('w:top="720"')
    // Must use real Word PositionalTab for right-aligned dates & Word numbering for bullets
    expect(documentXml).toContain('w:ptab')
    expect(documentXml).toContain('w:numPr')
    expect(documentXml).toContain('Heading1')
    expect(documentXml).toContain('Heading2')
    // Must apply navy accent color (1F3A5F) and Georgia font for libertinus
    expect(documentXml).toContain('1F3A5F')
    expect(documentXml).toContain('Georgia')
  })
})
