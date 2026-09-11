# Hybrid evidence matching: implementation and complete flow

ResumeIQ can optionally combine lexical/skill-alias matching with semantic
embeddings to find related passages in a single submitted resume. The feature
does **not** create a vector database, search other candidates, or treat
similarity as proof of experience.

The first implementation is behind `HYBRID_EVIDENCE_MODE=off`. The existing
requirement-evidence feature remains enabled by default. No embedding resource
is provisioned by this change, and the chat model is not changed.

## Complete runtime flow

[Open the full-size visual flowchart](hybrid-evidence-flow.svg).
The editable Mermaid diagram below includes all detailed branches.

```mermaid
flowchart TD
    A["User uploads resume and supplies a job description or URL"] --> B["API: rate limits, file checks, authentication and CSRF when signed in"]
    B -->|Invalid input or access| ERR["Explicit API error; no success report"]
    B -->|Valid| C["Extract resume/JD text; sanitize untrusted content"]
    C -->|Extraction fails| ERR
    C --> D{"REQUIREMENT_EVIDENCE_ENABLED?"}
    D -->|false| LEGACY["Existing analysis context; no source map or embeddings"]
    D -->|true| E["Build bounded source passages with IDs, versions and offsets"]
    E --> F["Extract requirements and importance; build lexical/alias baseline"]
    F --> G{"HYBRID_EVIDENCE_MODE"}
    G -->|off| LEX["Keep lexical requirement matches"]
    G -->|shadow or active| H{"Resume passages and requirements available?"}
    H -->|No| SKIP["Skip embeddings; keep lexical matches and explicit skip status"]
    H -->|Yes| I["Build and deduplicate bounded passage and requirement inputs"]
    I -->|Input limit exceeded| FALLBACK["Keep lexical matches; expose unavailable status"]
    I -->|Within limits| J["One batched call to the configured Azure embedding deployment"]
    J -->|Missing deployment, timeout or provider error| FALLBACK
    J -->|Response| K["Validate indexes, count, dimensions, finite nonzero vectors and usage"]
    K -->|Invalid| FALLBACK
    K -->|Valid| M["Normalize vectors; exact in-memory cosine comparisons"]
    M --> N["Apply similarity floor and exact technical-term / credential guards"]
    N --> O["Fuse lexical and semantic rank lists using reciprocal rank fusion"]
    O --> P["Keep at most two candidate passages per requirement"]
    P --> Q{"Mode?"}
    Q -->|shadow| SHADOW["Measure ranking changes; keep original lexical prompt, matches and citation behavior"]
    Q -->|active| ACTIVE["Use hybrid candidates; mark semantic-only or duration matches for clarification"]
    LEGACY --> GEN["Existing generator produces structured recommendations and source IDs when available"]
    LEX --> GEN
    SKIP --> GEN
    FALLBACK --> GEN
    SHADOW --> GEN
    ACTIVE --> GEN
    GEN -->|Rate limit or content filter| HEURISTIC["Existing labeled heuristic fallback"]
    GEN -->|Other failure| ERR
    GEN -->|Valid output| VALIDATE["Validate report shape and resolve citation IDs against this request's sources"]
    HEURISTIC --> VALIDATE
    VALIDATE --> RULES["Deterministic checks: source relevance, original bullet, invented metrics / skills / dates, duplicate ideas"]
    RULES -->|Hard failure| REJECT["Reject unsafe advice; preserve useful report content"]
    RULES -->|Eligible| EVAL["Existing second-pass evaluator checks grounding and actionability"]
    EVAL -->|Fails or malformed| UNVERIFIED["Keep eligible advice explicitly unverified"]
    EVAL -->|Passes with ambiguity| REVIEW["Needs review; semantic-only evidence cannot become verified"]
    EVAL -->|Passes without unresolved flags| VERIFIED["Evidence checked, not independently verified employment"]
    REJECT --> REPORT["Report: source map, why-this-suggestion details, honest matching method and uncertainty"]
    UNVERIFIED --> REPORT
    REVIEW --> REPORT
    VERIFIED --> REPORT
    REPORT --> OWNER{"Signed-in owner?"}
    OWNER -->|No| GUEST["Return transient review; no database insert"]
    OWNER -->|Yes| SAVED["Persist private report using existing owner access rules"]
    SAVED --> SHARE["Sharing only through an explicit revocable report token; excerpts are included"]
    GUEST --> END["Request ends; vectors and full request-local index are not persisted"]
    SAVED --> END
    SHARE --> END
```

## How the new part works

1. **Lexical baseline stays intact.** Existing exact-term, alias, source-version,
   and excerpt extraction logic runs first. Full bounded source context is still
   available to generation; retrieval does not replace it with two snippets.
2. **Embeddings are batched.** One request embeds deduplicated resume passages
   (with section context) and individual requirement queries (with original
   requirement wording). It uses the existing Azure endpoint and authentication
   but a separate, explicitly configured embedding deployment.
3. **Search is exact and in memory.** Normalized vectors are compared directly;
   there is no approximate index or vector store. The matcher merges ranking
   positions with `sum(1 / (60 + rank))`, rather than averaging incompatible
   lexical and cosine scores.
4. **Specific requirements stay specific.** Named technologies such as Java,
   C#, Kubernetes and AWS require the existing term/alias support; embeddings
   cannot substitute JavaScript, C++, Docker or Azure. Recognized certification
   acronyms/codes also require literal support. Conceptual skills such as
   reliability/observability may use paraphrased evidence.
5. **Retrieval is not verification.** Semantic-only candidates, recognized
   uncertain statements, and numerically stated experience durations require
   clarification. The matcher does not calculate years from dates, prove
   ownership, or verify credentials.
6. **Citations remain server-owned.** A semantic-only citation must resolve to
   a passage actually retrieved for a relevant requirement in this request.
   Such advice retains `semantic_evidence_requires_review`. This cannot relax
   the original-bullet checks or authorize new facts.

For example, a requirement to improve reliability may retrieve a resume passage
about heartbeat probes and failover. The UI labels it as possible supporting
evidence that needs review; it does not convert the match into a skill score.

## Mode behavior

| Mode | Embedding calls | Generation and citations | Report diagnostics |
| --- | --- | --- | --- |
| `off` | None | Existing lexical path | No hybrid status |
| `shadow` | One bounded batch when supported | Original lexical prompt, ranking, and citation behavior | Aggregate comparison counts; explicitly says shadow results did not influence recommendations |
| `active` | One bounded batch when supported | Hybrid candidates with semantic-review flags | Hybrid method, elapsed time, comparison counts and input-token usage |

Both shadow and active mode fall back to lexical evidence with a visible
unavailable status if embeddings are not configured, invalid, timed out, or the
provider fails. Caller cancellation is propagated rather than turned into a
successful report. Turning off `REQUIREMENT_EVIDENCE_ENABLED` also prevents
embedding calls regardless of hybrid mode.

## Configuration and rollout

```dotenv
REQUIREMENT_EVIDENCE_ENABLED=true
HYBRID_EVIDENCE_MODE=off
AZURE_OPENAI_EMBEDDING_DEPLOYMENT=
HYBRID_EVIDENCE_TIMEOUT_SECONDS=8
HYBRID_EVIDENCE_MIN_SIMILARITY=0.65
```

Use an existing compatible Azure OpenAI embedding deployment, for example a
deployment of `text-embedding-3-small`, not the chat deployment name. This change
does not select or provision a deployment automatically. The similarity floor
is only an initial experimental setting, **not calibrated confidence**; tune
against development labels, then evaluate unchanged settings on holdout cases.

Start with `shadow`, inspect the benchmark and latency/usage, then explicitly
enable `active` only if it improves evidence retrieval without increasing false
matches. Set the mode back to `off` for immediate behavior rollback on the next
configuration reload/deployment. Previously stored reports remain readable.

The batch is capped at 104 unique inputs, 1,200 characters per input, and 60,000
characters total. Existing passage/requirement limits are usually tighter.
UTF-8 worst-case byte counts remain below typical embedding input limits; the
configured deployment must still support the selected workload. Requests use
float encoding, no SDK retries, and an outer 8-second default budget (maximum
configurable budget 30 seconds). Vector dimensions are bounded to 8,192 and all
values must be finite with nonzero norm.

## Benchmark flow

```mermaid
flowchart LR
    DATA["50 synthetic, hand-labeled cases"] --> SPLIT["40 development / 10 holdout"]
    SPLIT --> BASE["Run lexical retrieval"]
    SPLIT --> OPT{"Request real embeddings?"}
    OPT -->|No| NONE["Hybrid results = not run"]
    OPT -->|Yes, configured| HYB["Run actual hybrid retrieval"]
    HYB -->|Unavailable| FAIL["Fail clearly; never substitute toy vectors"]
    BASE --> LABELS["Compare returned passage IDs with independent labels"]
    HYB --> LABELS
    LABELS --> METRICS["Precision@2, recall@2, false gaps, negative retrieval, clarification misses, latency and tokens"]
    METRICS --> HUMAN["Human review plus generated-claim checks before active rollout"]
```

The fixture includes 24 paraphrase cases, 12 exact/alias cases, eight hard
negatives, and six clarification cases. It is a small, deliberately diagnostic
dataset, not a representative hiring benchmark. Labels identify passages worth
reviewing, including negative statements useful for clarification; they do not
certify the candidate's experience.

Run the baseline without any remote call:

```bash
cd backend
python -m scripts.evaluate_hybrid_evidence --provider lexical --output lexical-results.json
```

After configuring an embedding deployment, explicitly request the comparison:

```bash
python -m scripts.evaluate_hybrid_evidence --provider azure --split development --output development-results.json
python -m scripts.evaluate_hybrid_evidence --provider azure --split holdout --output holdout-results.json
```

The live option sends the selected synthetic fixture passages to the configured
Azure resource and incurs embedding usage. No candidate resumes, chat generation
calls or model judges are needed for these retrieval metrics. Results include
actual reported input tokens, not an invented currency estimate. Unit tests use
controlled vectors strictly to verify mechanics; they do not demonstrate the
quality of a real embedding model.

The benchmark's false-gap rate counts labeled-positive cases with no retrieved
candidate. Negative retrieval counts unrelated candidates returned for
hard-negative cases. Undefined metrics are `null`, not an artificial perfect
score. Retrieval scores do not measure final rewrite truthfulness: use the
existing unsupported-claim tests and human review for that separate question.

## Privacy and observability

- All vectors and ranking work are local to the current request, with no global
  cache, cross-user index, database table, or saved embeddings.
- Passage IDs, versions, ownership checks and share-token rules are unchanged.
  Guest reports remain transient. Explicit shared reports include the same
  cited excerpts the owner chose to share.
- Hybrid telemetry logs only mode, status, fixed failure reason, counts, token
  usage and elapsed time. It never logs raw passages, vectors, endpoint URLs or
  model exceptions.
- Vectors being ephemeral in ResumeIQ does not assert anything about the
  provider's service-side processing/retention. Apply your Azure resource's data
  governance policies and use consented data for any evaluation beyond the
  synthetic fixture.

## Main implementation surfaces

- [Provider embedding interface](../backend/app/ai/provider.py) and
  [Azure OpenAI integration](../backend/app/ai/azure_openai.py)
- [Hybrid ranking and fallback](../backend/app/services/hybrid_evidence.py)
- [Analysis orchestration](../backend/app/services/analysis_service.py)
- [Source citation validation](../backend/app/services/evidence_citations.py)
- [Benchmark runner](../backend/scripts/evaluate_hybrid_evidence.py) and
  [labeled cases](../backend/evaluation/hybrid_evidence_cases.json)
- [Report evidence UI](../frontend/src/components/RecommendationEvidence.tsx)
