import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  PositionalTab,
  PositionalTabAlignment,
  PositionalTabLeader,
  PositionalTabRelativeTo,
  TextRun,
  UnderlineType,
  type IParagraphOptions,
  type ParagraphChild,
} from 'docx'
import type { ResumePresentation, StructuredResume, StructuredResumeLink } from '../../types'
import { synchronizeResumeSectionOrder } from './resumeDraft'
import { resolveEffectiveResumeStyle, type ResolvedResumeStyle } from './resumeStyleState'

// Standard US Letter dimensions in DXA (1440 DXA = 1 inch)
export const US_LETTER_PAGE_SIZE = {
  width: 12240, // 8.5 inches
  height: 15840, // 11.0 inches
}

const BULLET_NUMBERING_REF = 'resume-bullets'
const INLINE_MARKDOWN_RE = /\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`/g

export interface InlineMarkdownSegment {
  text: string
  bold?: boolean
  italics?: boolean
  code?: boolean
}

export function parseInlineMarkdownSegments(input: string): InlineMarkdownSegment[] {
  const segments: InlineMarkdownSegment[] = []
  let lastIndex = 0
  INLINE_MARKDOWN_RE.lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = INLINE_MARKDOWN_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: input.slice(lastIndex, match.index) })
    }
    if (match[1] !== undefined) {
      segments.push({ text: match[1], bold: true, italics: true })
    } else if (match[2] !== undefined) {
      segments.push({ text: match[2], bold: true })
    } else if (match[3] !== undefined) {
      segments.push({ text: match[3], italics: true })
    } else if (match[4] !== undefined) {
      segments.push({ text: match[4], code: true })
    }
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < input.length) {
    segments.push({ text: input.slice(lastIndex) })
  }

  return segments.length > 0 ? segments : [{ text: input }]
}

function mapWordFont(fontFamily: ResolvedResumeStyle['fontFamily']): string {
  if (fontFamily === 'libertinus') return 'Georgia'
  return 'Calibri'
}

function toHex(color: string): string {
  return color.replace(/^#/, '').toUpperCase()
}

function isSafeHttpUrl(url: string | null | undefined): string | null {
  const trimmed = (url ?? '').trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

function formatDateRange(start?: string | null, end?: string | null): string {
  const s = (start ?? '').trim()
  const e = (end ?? '').trim()
  if (s && e) return `${s} - ${e}`
  return s || e
}

interface SpacingScale {
  lineTwips: number
  sectionBefore: number
  sectionAfter: number
  entryBefore: number
  bulletAfter: number
  bodyAfter: number
}

function resolveSpacingScale(density: ResolvedResumeStyle['density']): SpacingScale {
  if (density === 'compact') {
    return {
      lineTwips: 248, // ~1.03x
      sectionBefore: 120,
      sectionAfter: 50,
      entryBefore: 70,
      bulletAfter: 30,
      bodyAfter: 50,
    }
  }
  if (density === 'spacious') {
    return {
      lineTwips: 288, // 1.2x
      sectionBefore: 200,
      sectionAfter: 90,
      entryBefore: 120,
      bulletAfter: 60,
      bodyAfter: 90,
    }
  }
  return {
    lineTwips: 268, // ~1.12x
    sectionBefore: 160,
    sectionAfter: 70,
    entryBefore: 90,
    bulletAfter: 45,
    bodyAfter: 70,
  }
}

function buildInlineRuns(
  text: string,
  font: string,
  sizeHalfPt: number,
  defaults?: { bold?: boolean; italics?: boolean; color?: string },
): TextRun[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const runs: TextRun[] = []

  lines.forEach((line, lineIndex) => {
    const segments = parseInlineMarkdownSegments(line)
    segments.forEach((seg, segIndex) => {
      runs.push(
        new TextRun({
          text: seg.text,
          font: seg.code ? 'Consolas' : font,
          size: seg.code ? Math.max(16, sizeHalfPt - 1) : sizeHalfPt,
          bold: seg.bold || defaults?.bold || undefined,
          italics: seg.italics || defaults?.italics || undefined,
          color: defaults?.color,
          break: lineIndex > 0 && segIndex === 0 ? 1 : undefined,
        }),
      )
    })
  })

  return runs
}

function buildRightAlignedRow(
  leftChildren: ParagraphChild[],
  rightText: string,
  font: string,
  sizeHalfPt: number,
  options: {
    rightItalics?: boolean
    rightBold?: boolean
    spacing?: IParagraphOptions['spacing']
    keepNext?: boolean
  },
): Paragraph {
  const children: ParagraphChild[] = [...leftChildren]
  const cleanRight = rightText.trim()
  if (cleanRight) {
    children.push(
      new PositionalTab({
        alignment: PositionalTabAlignment.RIGHT,
        relativeTo: PositionalTabRelativeTo.MARGIN,
        leader: PositionalTabLeader.NONE,
      }),
      new TextRun({
        text: cleanRight,
        font,
        size: sizeHalfPt,
        italics: options.rightItalics || undefined,
        bold: options.rightBold || undefined,
        color: '334155',
      }),
    )
  }
  return new Paragraph({
    keepNext: options.keepNext,
    spacing: options.spacing,
    children,
  })
}

function buildLinkChildren(
  links: StructuredResumeLink[] | undefined,
  font: string,
  sizeHalfPt: number,
  accentHex: string,
  prefixSeparator = ' | ',
): ParagraphChild[] {
  if (!links || links.length === 0) return []
  const out: ParagraphChild[] = []
  for (const link of links) {
    const safeUrl = isSafeHttpUrl(link.url)
    const label = (link.label || link.url || '').trim()
    if (!label) continue
    if (out.length > 0 || prefixSeparator) {
      out.push(
        new TextRun({
          text: out.length === 0 ? prefixSeparator : ' | ',
          font,
          size: sizeHalfPt,
          color: '64748B',
        }),
      )
    }
    if (safeUrl) {
      out.push(
        new ExternalHyperlink({
          link: safeUrl,
          children: [
            new TextRun({
              text: label,
              font,
              size: sizeHalfPt,
              color: accentHex === '000000' ? '1D4ED8' : accentHex,
              underline: { type: UnderlineType.SINGLE },
            }),
          ],
        }),
      )
    } else {
      out.push(new TextRun({ text: label, font, size: sizeHalfPt }))
    }
  }
  return out
}

function buildSectionHeading(
  title: string,
  font: string,
  headingSizeHalfPt: number,
  accentHex: string,
  style: ResolvedResumeStyle,
  spacing: SpacingScale,
): Paragraph | null {
  const cleanTitle = title.trim()
  if (!cleanTitle) return null
  const displayTitle = style.headingFace === 'small-caps' ? cleanTitle.toUpperCase() : cleanTitle
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: {
      before: spacing.sectionBefore,
      after: spacing.sectionAfter,
      line: spacing.lineTwips,
    },
    border:
      style.headingStyle === 'ruled'
        ? {
            bottom: {
              color: accentHex,
              space: 3,
              style: BorderStyle.SINGLE,
              size: 6,
            },
          }
        : undefined,
    children: [
      new TextRun({
        text: displayTitle,
        font,
        size: headingSizeHalfPt,
        bold: true,
        color: accentHex,
      }),
    ],
  })
}

function buildBulletParagraph(
  text: string,
  font: string,
  sizeHalfPt: number,
  spacing: SpacingScale,
  extraChildren: ParagraphChild[] = [],
): Paragraph {
  return new Paragraph({
    numbering: {
      reference: BULLET_NUMBERING_REF,
      level: 0,
    },
    spacing: {
      after: spacing.bulletAfter,
      line: spacing.lineTwips,
    },
    children: [...buildInlineRuns(text, font, sizeHalfPt), ...extraChildren],
  })
}

/**
 * Builds an ATS-friendly, cleanly formatted Word (.docx) resume from a StructuredResume
 * and its active ResumePresentation (margins, font size, density, accent color, section order).
 */
export function buildResumeDocxDocument(
  rawDocument: StructuredResume,
  presentation?: ResumePresentation | null,
): Document {
  const resume = synchronizeResumeSectionOrder(rawDocument)
  const style = resolveEffectiveResumeStyle(presentation)
  const font = mapWordFont(style.fontFamily)
  const bodySizeHalfPt = Math.round(style.fontSizePt * 2)
  const subSizeHalfPt = Math.max(16, bodySizeHalfPt - 1)
  const headingSizeHalfPt = bodySizeHalfPt + 2
  const nameSizeHalfPt = Math.min(44, bodySizeHalfPt + 14)
  const accentHex = toHex(style.accentHex)
  const marginDxa = Math.round(style.marginInches * 1440)
  const spacing = resolveSpacingScale(style.density)
  const headerAlign = style.headerAlignment === 'left' ? AlignmentType.LEFT : AlignmentType.CENTER

  const children: Paragraph[] = []

  // Header: Full Name (Heading 1 for Word outline navigation)
  const fullName = (resume.contact.full_name || 'Candidate').trim()
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: headerAlign,
      spacing: { after: 50, line: spacing.lineTwips },
      children: [
        new TextRun({
          text: fullName,
          font,
          size: nameSizeHalfPt,
          bold: true,
          color: accentHex,
        }),
      ],
    }),
  )

  // Contact line
  const contactChildren: ParagraphChild[] = []
  const plainContactItems = [
    resume.contact.location?.trim(),
    resume.contact.phone?.trim(),
    resume.contact.email?.trim(),
  ].filter((item): item is string => Boolean(item))

  plainContactItems.forEach((item, index) => {
    if (index > 0) {
      contactChildren.push(new TextRun({ text: '  |  ', font, size: subSizeHalfPt, color: '64748B' }))
    }
    if (item.includes('@') && !item.includes(' ')) {
      contactChildren.push(
        new ExternalHyperlink({
          link: `mailto:${item}`,
          children: [
            new TextRun({
              text: item,
              font,
              size: subSizeHalfPt,
              color: accentHex === '000000' ? '1E293B' : accentHex,
            }),
          ],
        }),
      )
    } else {
      contactChildren.push(new TextRun({ text: item, font, size: subSizeHalfPt, color: '334155' }))
    }
  })

  const linkChildren = buildLinkChildren(
    resume.contact.links,
    font,
    subSizeHalfPt,
    accentHex,
    contactChildren.length > 0 ? '  |  ' : '',
  )
  contactChildren.push(...linkChildren)

  if (contactChildren.length > 0) {
    children.push(
      new Paragraph({
        alignment: headerAlign,
        spacing: { after: 100, line: spacing.lineTwips },
        children: contactChildren,
      }),
    )
  }

  // Render sections in exact user-configured order
  const layout = resume.section_layout ?? []
  for (const layoutItem of layout) {
    if (!layoutItem.visible) continue

    if (layoutItem.section_type === 'summary') {
      const summaryText = (resume.summary ?? '').trim()
      if (!summaryText) continue
      const heading = buildSectionHeading(layoutItem.title, font, headingSizeHalfPt, accentHex, style, spacing)
      if (heading) children.push(heading)
      for (const block of summaryText.split(/\n\s*\n/)) {
        const cleanBlock = block.trim()
        if (!cleanBlock) continue
        children.push(
          new Paragraph({
            spacing: { after: spacing.bodyAfter, line: spacing.lineTwips },
            children: buildInlineRuns(cleanBlock, font, bodySizeHalfPt),
          }),
        )
      }
      continue
    }

    if (layoutItem.section_type === 'experience') {
      const entries = (resume.experience ?? []).filter(
        (entry) => entry.title?.trim() || entry.organization?.trim() || entry.bullets?.some((b) => b.text.trim()),
      )
      if (entries.length === 0) continue
      const heading = buildSectionHeading(layoutItem.title, font, headingSizeHalfPt, accentHex, style, spacing)
      if (heading) children.push(heading)

      entries.forEach((entry, idx) => {
        const org = (entry.organization ?? '').trim()
        const role = (entry.title ?? '').trim()
        const loc = (entry.location ?? '').trim()
        const dates = formatDateRange(entry.start_date, entry.end_date)

        if (org) {
          children.push(
            buildRightAlignedRow(
              [new TextRun({ text: org, font, size: bodySizeHalfPt, bold: true, color: '0F172A' })],
              dates,
              font,
              subSizeHalfPt,
              {
                rightItalics: true,
                keepNext: true,
                spacing: { before: idx === 0 ? 20 : spacing.entryBefore, after: 20, line: spacing.lineTwips },
              },
            ),
          )
          if (role || loc) {
            children.push(
              buildRightAlignedRow(
                role
                  ? [
                      new TextRun({
                        text: role,
                        font,
                        size: bodySizeHalfPt,
                        bold: Boolean(entry.title_bold) || undefined,
                        italics: !entry.title_bold || undefined,
                        color: '1E293B',
                      }),
                    ]
                  : [],
                loc,
                font,
                subSizeHalfPt,
                {
                  rightItalics: true,
                  keepNext: true,
                  spacing: { after: 35, line: spacing.lineTwips },
                },
              ),
            )
          }
        } else if (role) {
          children.push(
            buildRightAlignedRow(
              [new TextRun({ text: role, font, size: bodySizeHalfPt, bold: true, color: '0F172A' })],
              dates,
              font,
              subSizeHalfPt,
              {
                rightItalics: true,
                keepNext: true,
                spacing: { before: idx === 0 ? 20 : spacing.entryBefore, after: loc ? 20 : 35, line: spacing.lineTwips },
              },
            ),
          )
          if (loc) {
            children.push(
              new Paragraph({
                keepNext: true,
                spacing: { after: 35, line: spacing.lineTwips },
                children: [new TextRun({ text: loc, font, size: subSizeHalfPt, italics: true, color: '334155' })],
              }),
            )
          }
        }

        for (const bullet of entry.bullets ?? []) {
          const clean = bullet.text.trim()
          if (!clean) continue
          children.push(buildBulletParagraph(clean, font, bodySizeHalfPt, spacing))
        }
      })
      continue
    }

    if (layoutItem.section_type === 'education') {
      const entries = (resume.education ?? []).filter(
        (entry) => entry.institution?.trim() || entry.credential?.trim(),
      )
      if (entries.length === 0) continue
      const heading = buildSectionHeading(layoutItem.title, font, headingSizeHalfPt, accentHex, style, spacing)
      if (heading) children.push(heading)

      entries.forEach((entry, idx) => {
        const inst = (entry.institution ?? '').trim()
        const credParts = [
          entry.credential?.trim(),
          entry.gpa?.trim() ? `GPA: ${entry.gpa.trim()}` : null,
          entry.honors && entry.honors.length > 0 ? entry.honors.filter(Boolean).join(', ') : null,
        ].filter((part): part is string => Boolean(part))
        const loc = (entry.location ?? '').trim()
        const dates = formatDateRange(entry.start_date, entry.end_date)

        children.push(
          buildRightAlignedRow(
            [new TextRun({ text: inst || credParts[0] || '', font, size: bodySizeHalfPt, bold: true, color: '0F172A' })],
            dates,
            font,
            subSizeHalfPt,
            {
              rightItalics: true,
              keepNext: Boolean(credParts.length > 0 || loc),
              spacing: { before: idx === 0 ? 20 : spacing.entryBefore, after: 20, line: spacing.lineTwips },
            },
          ),
        )

        if (credParts.length > 0 || loc) {
          children.push(
            buildRightAlignedRow(
              credParts.length > 0
                ? [new TextRun({ text: credParts.join(' · '), font, size: bodySizeHalfPt, italics: true, color: '1E293B' })]
                : [],
              loc,
              font,
              subSizeHalfPt,
              {
                rightItalics: true,
                spacing: { after: 35, line: spacing.lineTwips },
              },
            ),
          )
        }

        const coursework = (entry.coursework ?? []).map((item) => item.trim()).filter(Boolean)
        if (coursework.length > 0) {
          children.push(
            new Paragraph({
              spacing: { after: 35, line: spacing.lineTwips },
              children: [
                new TextRun({ text: 'Relevant Coursework: ', font, size: subSizeHalfPt, bold: true }),
                new TextRun({ text: coursework.join(', '), font, size: subSizeHalfPt }),
              ],
            }),
          )
        }

        for (const detail of entry.details ?? []) {
          const clean = detail.text.trim()
          if (!clean) continue
          children.push(buildBulletParagraph(clean, font, bodySizeHalfPt, spacing))
        }
      })
      continue
    }

    if (layoutItem.section_type === 'projects') {
      const entries = (resume.projects ?? []).filter(
        (proj) => proj.name?.trim() || proj.bullets?.some((b) => b.text.trim()),
      )
      if (entries.length === 0) continue
      const heading = buildSectionHeading(layoutItem.title, font, headingSizeHalfPt, accentHex, style, spacing)
      if (heading) children.push(heading)

      entries.forEach((proj, idx) => {
        const leftRuns: ParagraphChild[] = [
          new TextRun({ text: (proj.name || '').trim(), font, size: bodySizeHalfPt, bold: true, color: '0F172A' }),
        ]
        const techs = (proj.technologies ?? []).map((t) => t.trim()).filter(Boolean)
        if (techs.length > 0) {
          leftRuns.push(new TextRun({ text: '  |  ', font, size: subSizeHalfPt, color: '64748B' }))
          leftRuns.push(new TextRun({ text: techs.join(', '), font, size: subSizeHalfPt, italics: true, color: '334155' }))
        }
        leftRuns.push(...buildLinkChildren(proj.links, font, subSizeHalfPt, accentHex, '  |  '))

        const dates = formatDateRange(proj.start_date, proj.end_date)
        children.push(
          buildRightAlignedRow(leftRuns, dates, font, subSizeHalfPt, {
            rightItalics: true,
            keepNext: true,
            spacing: { before: idx === 0 ? 20 : spacing.entryBefore, after: 25, line: spacing.lineTwips },
          }),
        )

        const subtitle = (proj.subtitle ?? '').trim()
        const loc = (proj.location ?? '').trim()
        if (subtitle || loc) {
          children.push(
            buildRightAlignedRow(
              subtitle ? buildInlineRuns(subtitle, font, subSizeHalfPt, { italics: true, color: '334155' }) : [],
              loc,
              font,
              subSizeHalfPt,
              {
                rightItalics: true,
                keepNext: true,
                spacing: { after: 25, line: spacing.lineTwips },
              },
            ),
          )
        }

        const summary = (proj.summary ?? '').trim()
        if (summary) {
          children.push(
            new Paragraph({
              spacing: { after: 35, line: spacing.lineTwips },
              children: buildInlineRuns(summary, font, bodySizeHalfPt),
            }),
          )
        }

        for (const bullet of proj.bullets ?? []) {
          const clean = bullet.text.trim()
          if (!clean) continue
          children.push(buildBulletParagraph(clean, font, bodySizeHalfPt, spacing))
        }
      })
      continue
    }

    if (layoutItem.section_type === 'skills') {
      const groups = (resume.skills ?? []).filter(
        (group) => (group.skills ?? []).some((s) => s.trim().length > 0),
      )
      if (groups.length === 0) continue
      const heading = buildSectionHeading(layoutItem.title, font, headingSizeHalfPt, accentHex, style, spacing)
      if (heading) children.push(heading)

      for (const group of groups) {
        const items = group.skills.map((s) => s.trim()).filter(Boolean)
        const label = group.label.trim()
        const runChildren: TextRun[] = []
        if (label) {
          runChildren.push(new TextRun({ text: `${label}: `, font, size: bodySizeHalfPt, bold: true, color: '0F172A' }))
        }
        runChildren.push(new TextRun({ text: items.join(', '), font, size: bodySizeHalfPt, color: '1E293B' }))
        children.push(
          new Paragraph({
            spacing: { after: spacing.bulletAfter, line: spacing.lineTwips },
            children: runChildren,
          }),
        )
      }
      continue
    }

    if (layoutItem.section_type === 'achievements') {
      const items = (resume.achievements ?? []).filter((item) => item.text?.trim())
      if (items.length === 0) continue
      const heading = buildSectionHeading(layoutItem.title, font, headingSizeHalfPt, accentHex, style, spacing)
      if (heading) children.push(heading)

      for (const item of items) {
        const safeUrl = isSafeHttpUrl(item.url)
        const extra: ParagraphChild[] = safeUrl
          ? [
              new TextRun({ text: ' (', font, size: subSizeHalfPt, color: '64748B' }),
              new ExternalHyperlink({
                link: safeUrl,
                children: [
                  new TextRun({
                    text: 'Link',
                    font,
                    size: subSizeHalfPt,
                    color: accentHex === '000000' ? '1D4ED8' : accentHex,
                    underline: { type: UnderlineType.SINGLE },
                  }),
                ],
              }),
              new TextRun({ text: ')', font, size: subSizeHalfPt, color: '64748B' }),
            ]
          : []
        children.push(buildBulletParagraph(item.text.trim(), font, bodySizeHalfPt, spacing, extra))
      }
      continue
    }

    if (layoutItem.section_type === 'custom') {
      const customSec = (resume.custom_sections ?? []).find((sec) => sec.id === layoutItem.section_id)
      const entries = (customSec?.entries ?? []).filter(
        (entry) => entry.heading?.trim() || entry.description?.trim() || entry.bullets?.some((b) => b.text.trim()),
      )
      if (entries.length === 0) continue
      const heading = buildSectionHeading(layoutItem.title, font, headingSizeHalfPt, accentHex, style, spacing)
      if (heading) children.push(heading)

      entries.forEach((entry, idx) => {
        const entryHeading = (entry.heading ?? '').trim()
        const entrySub = (entry.subheading ?? '').trim()
        const loc = (entry.location ?? '').trim()
        const dates = formatDateRange(entry.start_date, entry.end_date)

        if (entryHeading) {
          const leftRuns: ParagraphChild[] = [
            new TextRun({ text: entryHeading, font, size: bodySizeHalfPt, bold: true, color: '0F172A' }),
            ...buildLinkChildren(entry.links, font, subSizeHalfPt, accentHex, '  |  '),
          ]
          children.push(
            buildRightAlignedRow(leftRuns, dates, font, subSizeHalfPt, {
              rightItalics: true,
              keepNext: true,
              spacing: { before: idx === 0 ? 20 : spacing.entryBefore, after: 20, line: spacing.lineTwips },
            }),
          )
        }
        if (entrySub || loc) {
          children.push(
            buildRightAlignedRow(
              entrySub ? [new TextRun({ text: entrySub, font, size: bodySizeHalfPt, italics: true, color: '1E293B' })] : [],
              loc,
              font,
              subSizeHalfPt,
              {
                rightItalics: true,
                keepNext: true,
                spacing: { after: 30, line: spacing.lineTwips },
              },
            ),
          )
        }
        const desc = (entry.description ?? '').trim()
        if (desc) {
          children.push(
            new Paragraph({
              spacing: { after: spacing.bulletAfter, line: spacing.lineTwips },
              children: buildInlineRuns(desc, font, bodySizeHalfPt),
            }),
          )
        }
        for (const bullet of entry.bullets ?? []) {
          const clean = bullet.text.trim()
          if (!clean) continue
          children.push(buildBulletParagraph(clean, font, bodySizeHalfPt, spacing))
        }
      })
    }
  }

  return new Document({
    creator: 'TryResumeIQ',
    title: `${fullName} - Resume`,
    numbering: {
      config: [
        {
          reference: BULLET_NUMBERING_REF,
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '\u2022',
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: {
                  indent: {
                    left: 320,
                    hanging: 180,
                  },
                },
              },
            },
          ],
        },
      ],
    },
    styles: {
      default: {
        document: {
          run: {
            font,
            size: bodySizeHalfPt,
            color: '0F172A',
          },
          paragraph: {
            spacing: {
              line: spacing.lineTwips,
            },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: US_LETTER_PAGE_SIZE,
            margin: {
              top: marginDxa,
              bottom: marginDxa,
              left: marginDxa,
              right: marginDxa,
            },
          },
        },
        children,
      },
    ],
  })
}

export async function resumeDocxBlob(
  document: StructuredResume,
  presentation?: ResumePresentation | null,
): Promise<Blob> {
  const doc = buildResumeDocxDocument(document, presentation)
  return Packer.toBlob(doc)
}
