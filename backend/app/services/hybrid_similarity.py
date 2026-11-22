"""Phase 1 Hybrid Lexical Similarity Engine: BM25/TF-IDF + Expanded Skill Alias Graph.

Provides fast (<2ms), deterministic, zero-dependency similarity scoring between
a job description and a resume:
1. Hard Skill + Alias Precision Gate (zero false matches across rival tools such as AWS vs GCP).
2. Okapi BM25 / IDF-weighted lexical matching so rare role-specific terms outweigh generic prose.
3. Mathematical ATS score anchor to bound extreme LLM score drift without flattening nuance.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
import math
import re
from typing import Iterable, Sequence

from app.services import knowledge

_WORD_RE = re.compile(r"[^\W_]+(?:[+#]+|[./-][^\W_]+)*", re.UNICODE)
_STOPWORDS = frozenset({
    "a", "an", "the", "and", "or", "for", "of", "in", "to", "with", "by", "on", "at",
    "is", "as", "be", "are", "was", "were", "been", "being", "this", "that", "these",
    "those", "your", "you", "our", "we", "they", "their", "them", "its", "it", "from",
    "into", "over", "under", "about", "across", "through", "between", "within", "without",
    "will", "would", "should", "could", "can", "may", "might", "must", "have", "has", "had",
    "do", "does", "did", "done", "use", "using", "used", "work", "working", "worked",
    "team", "teams", "role", "job", "position", "company", "candidate", "resume",
    "experience", "experiences", "years", "year", "strong", "ability", "skills", "skill",
    "required", "requirements", "requirement", "preferred", "qualifications", "qualification",
    "responsibilities", "including", "such", "etc", "well", "new", "more", "most", "other",
    "good", "great", "best", "high", "large", "multiple", "various", "related", "relevant",
})


def tokenize_terms(text: str) -> list[str]:
    """Extract lowercase content tokens preserving technical punctuation like C++, C#, .NET, CI/CD."""
    if not text:
        return []
    out: list[str] = []
    for raw in _WORD_RE.findall(text):
        tok = raw.lower().strip(".")
        if len(tok) <= 1 or tok in _STOPWORDS:
            continue
        out.append(tok)
    return out


class BM25Index:
    """Lightweight Okapi BM25 index over a small request-local corpus of resume and JD passages."""

    def __init__(self, documents: Sequence[str], *, k1: float = 1.5, b: float = 0.75) -> None:
        self.k1 = k1
        self.b = b
        self._doc_tokens: list[list[str]] = [tokenize_terms(doc) for doc in documents]
        self._doc_freqs: list[Counter[str]] = [Counter(toks) for toks in self._doc_tokens]
        self._doc_lens: list[int] = [len(toks) for toks in self._doc_tokens]
        self._num_docs = len(self._doc_tokens)
        self._avgdl = (sum(self._doc_lens) / self._num_docs) if self._num_docs else 1.0

        df: Counter[str] = Counter()
        for freq in self._doc_freqs:
            for term in freq:
                df[term] += 1
        self._idf: dict[str, float] = {
            term: math.log(1.0 + (self._num_docs - count + 0.5) / (count + 0.5))
            for term, count in df.items()
        }
        self._default_idf = math.log(1.0 + (self._num_docs + 0.5) / 0.5)

    def idf(self, term: str) -> float:
        return self._idf.get(term, self._default_idf)

    def score_text(self, query: str, passage_text: str) -> float:
        """Compute raw Okapi BM25 score for a query against a single passage."""
        q_terms = list(dict.fromkeys(tokenize_terms(query)))
        p_terms = tokenize_terms(passage_text)
        if not q_terms or not p_terms:
            return 0.0
        tf = Counter(p_terms)
        dl = len(p_terms)
        denom_norm = self.k1 * (1.0 - self.b + self.b * (dl / max(self._avgdl, 1.0)))
        score = 0.0
        for term in q_terms:
            freq = tf.get(term, 0)
            if freq <= 0:
                continue
            score += self.idf(term) * ((freq * (self.k1 + 1.0)) / (freq + denom_norm))
        return score

    def normalized_similarity(self, query: str, passage_text: str) -> float:
        """Return BM25 similarity normalized to [0.0, 1.0] relative to an ideal self-match."""
        q_terms = list(dict.fromkeys(tokenize_terms(query)))
        if not q_terms:
            return 0.0
        ideal = self.score_text(query, query)
        if ideal <= 0.0:
            return 0.0
        raw = self.score_text(query, passage_text)
        return max(0.0, min(1.0, raw / ideal))


def _split_passages(text: str) -> list[str]:
    if not text:
        return []
    parts: list[str] = []
    for raw_line in text.splitlines():
        line = re.sub(r"^\s*(?:[-*•▪‣◦]|\d+[.)])\s+", "", raw_line).strip()
        if len(line) >= 12:
            parts.append(line)
    if not parts and text.strip():
        parts.append(text.strip())
    return parts[:120]


@dataclass(frozen=True)
class HybridMatchBreakdown:
    hard_skill_coverage: float
    bm25_coverage: float
    must_have_coverage: float | None
    anchored_ats_score: int
    matched_skills: tuple[str, ...]
    missing_skills: tuple[str, ...]
    jd_skill_count: int
    jd_passage_count: int

    @property
    def has_strong_signal(self) -> bool:
        return self.jd_skill_count >= 3 and self.jd_passage_count >= 2


def compute_hybrid_match(
    resume_text: str,
    jd_text: str,
    *,
    must_haves_matched: int = 0,
    must_haves_total: int = 0,
) -> HybridMatchBreakdown:
    """Compute deterministic Hybrid (Hard Skill + Alias + BM25) similarity between resume and JD."""
    jd_skills = knowledge.extract_skills(jd_text)
    resume_skills = knowledge.extract_skills(resume_text)
    matched_skills = sorted(jd_skills & resume_skills)
    missing_skills = sorted(jd_skills - resume_skills)

    hard_skill_cov = (len(matched_skills) / len(jd_skills)) if jd_skills else 0.0

    resume_passages = _split_passages(resume_text)
    jd_passages = _split_passages(jd_text)
    corpus = resume_passages + jd_passages
    bm25 = BM25Index(corpus)

    # For each informative JD passage (>= 3 content tokens), find its best BM25 match in the resume.
    passage_scores: list[float] = []
    for jd_line in jd_passages:
        q_tokens = tokenize_terms(jd_line)
        if len(q_tokens) < 3:
            continue
        best = 0.0
        for res_line in resume_passages:
            sim = bm25.normalized_similarity(jd_line, res_line)
            if sim > best:
                best = sim
        # Also evaluate against full resume text capped lightly for cross-bullet phrases
        full_sim = bm25.normalized_similarity(jd_line, resume_text)
        passage_scores.append(max(best, full_sim * 0.9))

    bm25_cov = (sum(passage_scores) / len(passage_scores)) if passage_scores else 0.0
    must_have_cov = (must_haves_matched / must_haves_total) if must_haves_total > 0 else None

    # Weighted deterministic baseline (reweighted cleanly when a signal is absent)
    weights: list[tuple[float, float]] = []
    if jd_skills:
        weights.append((0.50, hard_skill_cov))
    if passage_scores:
        weights.append((0.30, bm25_cov))
    if must_have_cov is not None:
        weights.append((0.20, must_have_cov))

    if weights:
        total_w = sum(w for w, _ in weights)
        raw_score = sum(w * val for w, val in weights) / total_w
        # Map cleanly onto a realistic ATS scale (20..98)
        anchored = int(round(max(15.0, min(98.0, 18.0 + raw_score * 80.0))))
    else:
        anchored = 50

    return HybridMatchBreakdown(
        hard_skill_coverage=round(hard_skill_cov, 3),
        bm25_coverage=round(bm25_cov, 3),
        must_have_coverage=round(must_have_cov, 3) if must_have_cov is not None else None,
        anchored_ats_score=anchored,
        matched_skills=tuple(matched_skills),
        missing_skills=tuple(missing_skills),
        jd_skill_count=len(jd_skills),
        jd_passage_count=len(passage_scores),
    )


def anchor_ats_score(
    llm_ats_score: int,
    hybrid: HybridMatchBreakdown,
    *,
    max_unanchored_drift: int = 18,
) -> int:
    """Keep LLM nuance when aligned, and gently pull extreme score drift back toward the hybrid anchor."""
    clamped_llm = max(0, min(100, int(llm_ats_score)))
    if not hybrid.has_strong_signal:
        return clamped_llm
    drift = abs(clamped_llm - hybrid.anchored_ats_score)
    if drift <= max_unanchored_drift:
        return clamped_llm
    # Pull extreme LLM outliers cleanly toward the deterministic baseline (65% anchor, 35% LLM)
    blended = round(0.65 * hybrid.anchored_ats_score + 0.35 * clamped_llm)
    return max(0, min(100, int(blended)))


def bm25_passage_boost(
    query: str,
    passage_text: str,
    bm25_index: BM25Index | None,
) -> float:
    """Return a bounded BM25 IDF bonus [0.0, 4.0] to rank rare technical terms above generic words."""
    if bm25_index is None:
        return 0.0
    return round(bm25_index.normalized_similarity(query, passage_text) * 4.0, 3)


def build_bm25_for_passages(passages: Iterable[str]) -> BM25Index:
    return BM25Index(list(passages))
