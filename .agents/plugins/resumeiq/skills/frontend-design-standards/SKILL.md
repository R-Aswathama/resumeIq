---
name: frontend-design-standards
description: >-
  Design principles and UI guidelines for crafting distinctive, accessible, and intentional frontend interfaces in ResumeIQ.
  Use when designing or modifying React components, editing Tailwind styling, implementing layout presets,
  or reviewing visual hierarchy, dark mode contrast, and typography.
---

# Frontend Design Standards for ResumeIQ

ResumeIQ delivers high-impact resume and cover letter tools to candidates. The interface should feel like an intentional, premium studio tool rather than an uninspired generic form builder.

---

## 1. Avoid Generic AI Design Tells

When generating or refactoring UI components, actively avoid these common generic clichés:
- **Repetitive Same-Radius Cards**: Avoid chopping content into identical rounded cards with identical padding and shadows regardless of visual hierarchy.
- **Overused Middle-Dot Meta Strings**: Avoid endless `Tag · Subtitle · Meta · Date` chains when semantic spacing or distinct tags work better.
- **Unnecessary All-Caps Eyebrows**: Do not prepend tiny tracked-out uppercase labels above every standard title.
- **Single-Word Color Accents**: Avoid coloring only one random word in a headline.
- **Random Ambient Animations**: Never add bouncy hover effects or constant floating motion that distracts from reading and typing.

---

## 2. Intentional Typography & Reading Comfort

- **Line Length**: Keep descriptive copy under 75–80 characters per line for optimal readability.
- **Hierarchy Over Quantity**: Use 1 or 2 distinct font families with deliberate weights and clear type scales rather than ad-hoc sizes.
- **Form Labels & Inputs**:
  - Always link `<label htmlFor="...">` with `<input id="...">` or wrap cleanly.
  - Form placeholders should provide actionable examples (e.g. Google XYZ formula: `Accomplished [X] as measured by [Y], by doing [Z]...`) rather than trivial repetition of the field label.

---

## 3. Dark Mode & Contrast Compliance

ResumeIQ supports seamless dark mode via Tailwind CSS:
- **Design Tokens**: Use semantic tokens where possible (`bg-surface`, `bg-surface-subtle`, `text-content-primary`, `text-content-secondary`, `border-border-theme`).
- **Contrast Ratios**:
  - Normal body text: minimum **4.5:1** contrast ratio against its background.
  - Large headings: minimum **3.0:1** contrast ratio.
  - Interactive focus rings: minimum **3.0:1** contrast ratio against surrounding surface.
- **Always provide `dark:*` variants**: Every new component with light backgrounds (`bg-white`, `bg-slate-50`) must define corresponding dark classes (`dark:bg-slate-900`, `dark:bg-slate-800`).

---

## 4. Purposeful Motion & State Feedback

- **Interactive Feedback**: Motion should respond to candidate intent (expanding an accordion, debounced typing compilation pulse, active tab underline transition).
- **Reduced Motion**: Respect `motion-reduce:transition-none` on transitions to support users with motion sensitivity.
- **Loading & Async States**:
  - Show subtle inline spinners or status badges (`Compiling...`, `Saving...`) without shifting page layout.
  - Debounce keystrokes (e.g. 750ms in the resume editor) before triggering expensive server re-renders.
