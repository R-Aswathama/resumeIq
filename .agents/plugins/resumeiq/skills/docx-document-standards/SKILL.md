---
name: docx-document-standards
description: >-
  Strict standards and best practices for creating and editing Word documents (.docx) in ResumeIQ.
  Use when modifying or creating Word document generators (such as coverLetterDocx.ts or future resume DOCX exports),
  handling docx-js formatting, table alignments, DXA measurements, and font hierarchies.
---

# DOCX Document Standards for ResumeIQ

ResumeIQ exports documents in `.docx` format (e.g., Cover Letters in `frontend/src/components/ResumeEditor/coverLetterDocx.ts`) using the `docx` npm library (`docx-js`). This skill defines strict guidelines to ensure flawless cross-platform rendering across Microsoft Word, Google Docs, and Apple Pages.

---

## 1. Dimensional Units: DXA Required

Word XML calculates page geometry, margins, and column widths in **DXA** (twips, 1/20th of a point; 1440 DXA = 1 inch):

- **US Letter Dimensions**:
  ```ts
  page: {
    size: {
      width: 12240,  // 8.5 inches
      height: 15840, // 11.0 inches
    },
    margin: {
      top: 1440,     // 1.0 inch
      bottom: 1440,
      left: 1440,
      right: 1440,
    },
  }
  ```
- **Never use percentages (`%`) for table or column widths**: Percentages break or produce zero-width columns when imported into Google Docs. Always use explicit `WidthType.DXA`.

---

## 2. Critical `docx-js` Rules & Footguns

1. **Lists & Bullet Points**:
   - Never insert a raw Unicode bullet character (`•`) directly into `TextRun` paragraph text.
   - Use a `numbering` configuration with `LevelFormat.BULLET` or use styled indentation with hanging indents.

2. **Right-Aligned Dates & Locations (Same Line)**:
   - To place a Company Name on the left and Date on the right within the same line, **never** use space padding.
   - Use `PositionalTab` inside the paragraph:
     ```ts
     new TextRun({ text: "Company Name", bold: true }),
     new PositionalTab({
       alignment: PositionalTabAlignment.RIGHT,
       relativeTo: PositionalTabRelativeTo.MARGIN,
     }),
     new TextRun({ text: "May 2024 - Present" }),
     ```

3. **Line Breaks**:
   - Never use `\n` inside a `TextRun`.
   - Use separate `Paragraph` objects or explicitly pass `break: 1` inside a `TextRun`.

4. **Table Shading**:
   - Use `ShadingType.CLEAR`. Never use `ShadingType.SOLID` as it renders opaque solid black in several Word viewer versions.

5. **Headings**:
   - Use built-in `HeadingLevel.HEADING_1`, `HeadingLevel.HEADING_2` to maintain an accessible document outline and navigation pane.

---

## 3. Verifying DOCX Output

To verify generated `.docx` documents locally or in CI without opening desktop Microsoft Word:

```bash
# Convert DOCX to PDF using LibreOffice headless
soffice --headless --convert-to pdf output.docx

# Render pages to inspect visual alignment
pdftoppm -png -r 150 output.pdf page
```
