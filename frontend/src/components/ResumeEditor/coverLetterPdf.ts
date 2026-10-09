import { jsPDF } from 'jspdf'

export interface CoverLetterPdfOptions {
  fontSize?: number
  lineHeightFactor?: number
  margin?: number
}

/**
 * Builds a clean, professional PDF Blob from cover-letter text.
 * - Standard US Letter page format (612 x 792 pt).
 * - Standard 0.75-inch (54 pt) margins for consistent layout and professional presentation.
 * - Clean Helvetica typography matching standard business correspondence.
 * - Handles multi-paragraph spacing, line breaks, word wrapping, and automatic multi-page overflow.
 */
export async function coverLetterPdfBlob(
  body: string,
  options: CoverLetterPdfOptions = {},
): Promise<Blob> {
  const doc = new jsPDF({
    unit: 'pt',
    format: 'letter',
    orientation: 'portrait',
  })

  const fontSize = options.fontSize ?? 10.5
  const lineHeight = fontSize * (options.lineHeightFactor ?? 1.45)
  const margin = options.margin ?? 54 // 0.75 inch (54 points)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const maxLineWidth = pageWidth - margin * 2
  const maxContentY = pageHeight - margin

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(fontSize)
  doc.setTextColor(30, 41, 59) // Slate-800 (#1e293b) for crisp, professional readability

  let currentY = margin
  const paragraphs = (body || '').split(/\n\s*\n/)

  for (let i = 0; i < paragraphs.length; i++) {
    const paragraph = paragraphs[i].trim()
    if (!paragraph) continue

    const lines = paragraph.split('\n')
    for (const rawLine of lines) {
      const trimmedLine = rawLine.trim()
      if (!trimmedLine) {
        currentY += lineHeight * 0.5
        continue
      }
      const wrappedLines: string[] = doc.splitTextToSize(trimmedLine, maxLineWidth)
      for (const line of wrappedLines) {
        if (currentY + lineHeight > maxContentY) {
          doc.addPage()
          currentY = margin
        }
        doc.text(line, margin, currentY, { baseline: 'top' })
        currentY += lineHeight
      }
    }

    if (i < paragraphs.length - 1) {
      currentY += lineHeight * 0.6
    }
  }

  return doc.output('blob')
}
