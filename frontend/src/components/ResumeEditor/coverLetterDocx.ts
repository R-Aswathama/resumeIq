import { Document, Packer, Paragraph, TextRun } from 'docx'

// Standard US Letter dimensions in DXA (1/20th pt: 1440 DXA = 1 inch)
export const US_LETTER_PAGE_SIZE = {
  width: 12240, // 8.5 inches
  height: 15840, // 11.0 inches
}

// Builds a professional .docx from cover-letter text:
// - Standard US Letter page geometry (8.5" x 11.0")
// - Calibri 11pt typography with 1.15x line spacing and 8pt paragraph after-spacing
// - Compact margins appropriate for application documents
export async function coverLetterDocxBlob(body: string): Promise<Blob> {
  const paragraphs = body.split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n')
    return new Paragraph({
      spacing: {
        after: 160, // 8pt after paragraph
        line: 276, // 1.15x line spacing (240 * 1.15)
      },
      children: lines.map((line, index) =>
        new TextRun({
          text: line,
          font: 'Calibri',
          size: 22, // 11pt (measured in half-points)
          break: index > 0 ? 1 : undefined,
        }),
      ),
    })
  })

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Calibri',
            size: 22,
          },
          paragraph: {
            spacing: {
              after: 160,
              line: 276,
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
          },
        },
        children: paragraphs,
      },
    ],
  })

  return Packer.toBlob(doc)
}
