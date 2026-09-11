# Requirement-to-evidence mapping

`REQUIREMENT_EVIDENCE_ENABLED=true` enables the first evidence-mapping stage of
resume-vs-job analysis. It is enabled by default; set it to `false` to disable
mapping for new reports. This is
lexical/skill-alias matching by default, without an external RAG index.
Optional in-memory hybrid matching is separately gated by
`HYBRID_EVIDENCE_MODE=off|shadow|active` and requires an explicitly configured
embedding deployment. See the [complete hybrid flowchart and rollout guide](hybrid-evidence.md).
The lexical path uses the existing model provider and evaluator without extra
calls; hybrid shadow/active mode adds one bounded embedding batch when available.

## Flow

1. Before generation, index passages from the supplied resume and extracted job
   description. Preserve exact text, recognized section/parent labels, line
   locations, and source character offsets.
2. Identify requirement passages and known skill topics. Infer required,
   preferred, or unspecified priority from explicit wording and section labels.
   Mixed required/preferred wording stays unspecified.
3. Rank resume passages with exact phrases, meaningful word overlap, and the
   existing curated skill aliases. Matches are candidates for review, not proof
   of capability. Skill lists, coursework, plans, and recognized negative
   statements are labeled as requiring clarification.
4. Give the existing generator the full bounded prompt context plus the source
   catalog and requirement map. Request `suggestion_citations` containing
   suggestion IDs and source IDs only.
5. Resolve IDs against the current request's catalog. Reject malformed,
   duplicate, stale, unknown, or unrelated references. Never accept source
   quotes, URLs, offsets, versions, or requirement maps supplied by the model.
6. Attach server-derived quotes to the existing normalized recommendations,
   followed by deterministic checks and the existing second-pass evaluator.
   Missing/invalid provider citations remain flagged even if the evaluator
   returns high scores. Original-bullet checks also reject new technologies,
   dates, and invented metrics; responsibility changes require review.

`missing-skill-1`, `resume-addition-1`, `resume-bullet-1`, `project-1`,
`roadmap-1`, etc. refer to the final generation arrays using one-based positions.
`job-fit-summary-1` is the report summary. This preserves the existing public
recommendation fields and feedback identities. The model's intermediate
`suggestion_citations` field is not stored in the public report.

## Source contract

- `document_version` is the SHA-256 of the exact extracted text for that input.
- `passage_id` combines source type, version prefix, and source offsets. It is
  resolved only inside the current analysis request, not via a global endpoint.
- `start` and `end` are zero-based Unicode code-point offsets, end exclusive,
  into the extracted source. `text == source[start:end]`.
- Line numbers describe extracted text, not physical PDF pages. The existing
  parser does not preserve reliable PDF coordinates, so the UI must not invent
  page numbers or downloadable source-file links.
- Only bounded excerpts and their metadata are added to the report. Complete
  source documents and the request-local index are not newly persisted.
- Quotes are shown as plain text; the UI never treats them as HTML or URLs.
- The source catalog is sanitized as data before sending it to the model.

Each input indexes at most the first 12,000 characters and 80 passages, with
500-character excerpt limits. The map includes at most 24 requirement topics
and two resume candidates per topic. The report exposes truncation indicators.
Each suggestion has at most five excerpts and three requirement references.
The evaluator's serialized recommendation context is capped at 60,000
characters; malformed/incomplete evaluation output remains unverified.

The lexical implementation ranks all indexed passages before choosing a
shortlist. Exact technical terms and aliases prevent a Docker-only passage from
being treated as Kubernetes evidence, or JavaScript from matching Java. It is
not a semantic entailment checker. Scope, seniority, dates, negation beyond the
recognized patterns, and implied experience still need user/model review.

## User experience

**Fit & gaps** includes *Job requirements and your evidence* for mapped reports.
Each requirement expands to the job passage and any possible resume evidence.
“Not found in reviewed text” never means the candidate lacks a skill. Limited
coverage and ambiguous matches are visible.

**Quality checks** includes *Why this suggestion?* for each recommendation, with
source role, excerpt, version, and location. A job requirement supports what the
employer requests; it does not prove the candidate has that experience.
Resume citations show what was submitted, not independently verified employment.
No source URL is invented for a pasted description or uploaded document.

Older reports continue using their existing excerpts without fabricated
version metadata. Reports generated while the flag is disabled have no new
mapping. Job-agnostic reviews, cover letters, live candidate clarification
capture, external resource retrieval, and score calibration are not changed by
this first stage.

## Privacy and rollout

The index and full source text stay request-local. Guest reports remain
transient and are not inserted into the database. Signed-in reports follow
existing owner access checks; explicitly shared reports include cited excerpts
for recipients of that revocable share token. The sharing UI states this.
There is no new public source endpoint, cross-user search, training data
collection, or database migration.

The application default and sample environment enable mapping. The PR test and
production image-update workflows also set the environment variable explicitly,
preserving other Container App environment settings. They use the GitHub
repository variable `REQUIREMENT_EVIDENCE_ENABLED`, defaulting to the string
`true` when it is unset. Set that repository variable to the string `false` to
disable mapping on the next workflow deployment. Changing a GitHub variable
alone does not update an already-running app.

For local or manually managed environments, an explicit
`REQUIREMENT_EVIDENCE_ENABLED=false` environment value (including an existing
`.env` setting) overrides the application default. No provisioning changes or
database migration are needed. Existing reports are not reanalyzed; new analyses
receive the mapping after the enabled version is deployed.

Use synthetic/consented examples in the test environment to compare the
flag-on and flag-off paths for false matches, missed evidence, useful
clarification prompts, and latency/cost. Local unit tests do not establish live
model citation adherence or factual accuracy; verify those before merging to
production. Turning the flag off restores the existing generation path, while
previously stored mapped reports remain readable.
