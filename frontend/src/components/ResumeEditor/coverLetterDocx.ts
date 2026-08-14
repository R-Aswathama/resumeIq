import { Document, Packer, Paragraph, TextRun } from 'docx'

// Builds a .docx from the cover-letter text: blank lines separate paragraphs,
// single newlines become line breaks within a paragraph.
export async function coverLetterDocxBlob(body: string): Promise<Blob> {
  const paragraphs = body.split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n')
    return new Paragraph({
      children: lines.map((line, index) => new TextRun(index === 0 ? line : { text: line, break: 1 })),
    })
  })
  const doc = new Document({ sections: [{ children: paragraphs }] })
  return Packer.toBlob(doc)
}
