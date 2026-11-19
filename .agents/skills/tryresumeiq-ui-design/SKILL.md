---
name: tryresumeiq-ui-design
description: Apply TryResumeIQ-specific UI design craft, visual consistency, conversion hierarchy, and AI-native UX patterns when building, refactoring, or auditing tryresumeiq.com. Use whenever working on TryResumeIQ landing pages, the Resume Analyzer (/analyze), Resume Builder, Career Vault, Cover Letter Studio (/cover-letter), Recruiter Outreach Studio (/outreach), Privacy page (/privacy), shared navigation/footers, or any TryResumeIQ frontend components.
---
# TryResumeIQ UI Design

A product-specific UI and interaction design guide for TryResumeIQ (tryresumeiq.com). Use this skill to keep every route sharp, trustworthy, consistent, and free of generic AI-generated UI slop.

## When to Use

- Building or redesigning any TryResumeIQ page or component (Home, Analyze, Resume Builder, Career Vault, Cover Letter Studio, Recruiter Outreach Studio, Privacy)
- Fixing visual drift, inconsistent copy/casing, or cluttered layouts across routes
- Designing AI states for ATS analysis, bullet rewrites, cover letter generation, or recruiter outreach
- Polishing hover states, loading flows, mobile responsiveness, or guest-to-signed-in conversion paths

## Core Design Principles

### 1. Lock the Brand Personality and Shared Chrome

TryResumeIQ is an independent, privacy-first career tool built for students and engineers. Every screen should feel **sharp, calm, credible, and direct** - never flashy, gimmicky, or generic.

- **Enforce one shared shell across every route:** The header, navigation items, and footer on `/`, `/analyze`, `/cover-letter`, `/outreach`, and `/privacy` must use the exact same component and link structure. Do not ship route-specific footer variants.
- **Standardize product naming and casing:** Pick one term per feature and use it everywhere (for example, always "Analyze Resume" instead of mixing "Analyze", "Analyze Resume", and "Resume checker"; always "Resume Builder" instead of mixing "Create resume" and "Build a Resume"). Pick either Sentence case or Title Case for all headings, nav links, and buttons, and enforce it uniformly.
- **Lock visual tokens upfront:** Commit to one disciplined color palette (neutral surfaces, crisp ink contrast, one signature accent color such as warm orange or restrained slate) and 3 to 4 type sizes max. Avoid unprompted purple/pink neon gradients, glowing CTA buttons, emoji icons, and fake 4-color metric cards.
- **Keep copy human and jargon-free:** Speak like a helpful engineer reviewing a peer's resume. Avoid corporate buzzwords, exaggerated claims ("10x your interviews"), or negative opening hooks ("Stop getting rejected").

### 2. Nail the Landing Page Hierarchy (/)

Job seekers arrive stressed and skimming. Answer what TryResumeIQ does, who it helps, and what to do first in under 5 seconds.

- **Elevate one primary action above the fold:** Instead of four equal-weight cards competing for attention, promote the highest-intent guest-friendly action (such as **Analyze Resume** or **Build a Resume**) as the unmistakable primary CTA. Group secondary tools (**Cover Letter**, **Recruiter Outreach**, **Career Vault**) cleanly below or in a secondary tier.
- **Show real product value immediately:** Pair the hero with a crisp, zoomed-in product visual (such as a real ATS gap callout or side-by-side bullet improvement) rather than abstract illustrations or walls of cards. Abstract noisy resume filler text so it does not compete with the page headline.
- **Lead with guest-friendly trust, not walls:** Highlight that visitors can run a guest resume review immediately in their browser tab without signing up. Keep privacy assurances concise and matter-of-fact right near the action, not buried in decorative badges.
- **Let the page scroll naturally:** Never trap the hero in a 100vh lock, never hijack native scrolling, and never put delayed fade-in animations on core sections that leave blank space when scrolling fast.

### 3. Design High-Trust AI Flows Across Core Tools

TryResumeIQ's features are AI workflows ("verbs"), so clarity, verifiability, and human control matter more than decorative flair.

#### Resume Analyzer (/analyze)

- **Remove blank-canvas friction:** Alongside the drag-and-drop resume zone (PDF, DOCX, TXT, MD up to 10 MB) and JD input (paste text or job link), offer a one-click "Try a sample resume + JD" preset so first-time visitors can experience an analysis in seconds.
- **Make analysis latency transparent:** Replace generic spinners or cute filler jokes with a single focused progress stepper showing real stages (for example: Extracting resume text -> Parsing job requirements -> Comparing skills and ATS fit -> Drafting evidence-based suggestions).
- **Attach inline evidence to every suggestion:** Pair every missing skill, ATS flag, or bullet rewrite with the exact phrase from the job description and the corresponding line from the user's resume. Verification builds trust and prevents hallucination anxiety.
- **Support scoped, human-in-the-loop edits:** Let users accept, dismiss, or tweak individual suggestions one by one with clear before/after diffs rather than regenerating the entire resume.

#### Resume Builder and Career Vault

- **Prioritize document clarity:** Treat the editor like a focused writing and formatting studio. Avoid "boxes inside boxes" (nested borders and shadows around every form group) and keep live PDF preview alignment crisp.
- **Keep controls discoverable:** Never hide formatting, reorder, delete, or Career Vault insert actions behind hover-only disclosures or mystery icon toggles without labels or tooltips. Ensure full usability on touch and smaller laptop screens.
- **Surface Career Vault cleanly:** Present stored career highlights as quick, filterable, one-click insertable items tailored to the active role rather than burying them in separate menus.

#### Cover Letter Studio (/cover-letter) and Recruiter Outreach Studio (/outreach)

- **Show value before the sign-in gate:** Do not show a sterile sign-in box with only bullet points. Render a realistic, scannable preview of the actual output (for example, a tailored cover letter excerpt grounded in resume highlights, or a punchy LinkedIn connection note with a live `268 / 300 chars` counter) right beside or behind the sign-in prompt.
- **Respect channel constraints visually:** For Recruiter Outreach, make character limits (such as LinkedIn's 300-character cap), tone selectors, and one-click actions (Copy, Open in Gmail) unmistakably clear and immediate.

#### Privacy and Report Sharing (/privacy and Share Links)

- **Make privacy controls obvious and calm:** Surface key controls (guest tab-only mode, 24-hour share link expiry, instant link revocation, account deletion) with scannable typography and direct action links rather than dense legal walls.

### 4. Enforce Micro-Interaction and Fit-and-Finish Standards

- **Inviting, stable hover states:** Hovering buttons or cards should confirm clickability with a crisp shade or border shift. Never fade hovered links into the background, trigger horizontal layout shifts in the nav bar, animate arrows backward, or add hover styles to static non-clickable cards.
- **Clean media and optical balance:** Keep logos, icons, and text lockups optically centered. Ensure sticky headers maintain full text contrast over every section below them and never flash duplicate headers during scroll.
- **Explicit CTA labels:** Name the exact outcome on buttons (for example, "Analyze my resume", "Export PDF", "Copy LinkedIn note") instead of vague labels ("Submit", "Continue", "Learn more").
- **Mobile parity:** Verify `/`, `/analyze`, and report views at 375px mobile width. Job seekers frequently open shared reports and quick links from LinkedIn or WhatsApp on their phones.

### 5. Run a Mandatory Pre-Ship QA Pass

Before merging any TryResumeIQ UI change, verify all five checks:

1. **5-second hero test:** Can a student or engineer instantly tell what TryResumeIQ does and what button to click first?
2. **Route consistency check:** Open `/`, `/analyze`, `/cover-letter`, `/outreach`, and `/privacy` back to back. Confirm identical header, footer, casing, and feature names.
3. **Interactive audit:** Click every tab, upload toggle (Paste text vs. Job link), sample flow, dropdown, and button to catch dead clicks or broken active states.
4. **AI state audit:** Trigger a full analysis or generation flow and verify loading steps, empty states, error recovery, and inline citations.
5. **Mobile and scroll pass:** Scroll fast from top to bottom on desktop and 375px mobile to verify zero clipped layouts, contrast drops, or scroll-jank.

## Gotchas

- **Drifting layouts across AI-coded routes:** Generating `/analyze`, `/cover-letter`, and `/outreach` in separate sessions often produces slightly different footers, button radii, and headings. Always import shared layout primitives and tokens.
- **Gating value too early:** Putting a bare sign-in screen in front of Cover Letter or Outreach without showing a real example preview kills curiosity and conversion.
- **Over-crowding the analysis report:** Dumping scores, missing keywords, and long paragraphs all at equal visual weight overwhelms users. Lead with the top 3 high-impact fixes and let users expand details on demand.
- **Competing text inside previews:** Showing full-resolution dense resumes inside marketing screenshots creates visual noise. Crop tightly onto a single before-and-after bullet improvement or ATS match callout.
