"""Schemas for the user Career Vault and AI Resume Upgrade Engine."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl

from app.schemas.resume import StructuredResume


VaultRecordCategory = Literal[
    "DSA & Coding",
    "Hackathons",
    "System Design",
    "Projects",
    "Experience",
    "General",
]

PlatformKey = Literal[
    "codeforces",
    "leetcode",
    "atcoder",
    "codechef",
    "hackerrank",
    "hackerearth",
    "gfg",
    "github",
]


class VaultRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=64)
    category: VaultRecordCategory = "Projects"
    title: str = Field(..., min_length=1, max_length=200)
    source: str = Field(default="Manual Entry", max_length=120)
    metric: str = Field(default="", max_length=180)
    bullet: str = Field(..., min_length=3, max_length=1200)
    tags: list[str] = Field(default_factory=list, max_length=12)
    verified: bool = False
    in_resume: bool = True
    created_at: datetime | None = None


class VaultRecordCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    category: VaultRecordCategory = "Projects"
    title: str = Field(..., min_length=1, max_length=200)
    source: str = Field(default="Manual Entry", max_length=120)
    metric: str = Field(default="", max_length=180)
    bullet: str = Field(..., min_length=3, max_length=1200)
    tags: list[str] = Field(default_factory=list, max_length=12)
    in_resume: bool = True


class VaultRecordUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    category: VaultRecordCategory | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    source: str | None = Field(default=None, max_length=120)
    metric: str | None = Field(default=None, max_length=180)
    bullet: str | None = Field(default=None, min_length=3, max_length=1200)
    tags: list[str] | None = Field(default=None, max_length=12)
    in_resume: bool | None = None


class PlatformProfileStats(BaseModel):
    model_config = ConfigDict(extra="ignore")

    account_id: str = ""
    platform: PlatformKey
    name: str
    handle: str = ""
    connected: bool = False
    status: str = "Not connected"
    method: str = ""
    badge: str = ""
    last_synced_at: datetime | None = None
    rating: int | None = None
    max_rating: int | None = None
    rank: str | None = None
    solved_count: int = 0
    easy: int | None = None
    medium: int | None = None
    hard: int | None = None
    contest_rating: int | None = None
    coding_score: int | None = None
    institute_rank: int | None = None
    streak_days: int | None = None
    public_repos: int | None = None
    total_stars: int | None = None
    followers: int | None = None
    top_language: str | None = None
    badges_summary: str | None = None
    profile_url: str | None = None
    topic_counts: dict[str, int] = Field(default_factory=dict)


class PlatformSyncRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    handle: str = Field(..., min_length=1, max_length=80)
    allow_resync: bool = True
    manual_solved_count: int | None = Field(default=None, ge=0, le=20_000)
    manual_coding_score: int | None = Field(default=None, ge=0, le=500_000)
    manual_institute_rank: int | None = Field(default=None, ge=1, le=500_000)
    manual_rating: int | None = Field(default=None, ge=0, le=6_000)
    manual_stars: str | None = Field(default=None, max_length=24)


class PlatformSyncResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    profile: PlatformProfileStats
    accounts: list[PlatformProfileStats] = Field(default_factory=list)
    topic_mastery: dict[str, int] = Field(default_factory=dict)
    dsa_record: VaultRecord | None = None
    synced_records: list[VaultRecord] = Field(default_factory=list)
    synced_live: bool = True
    warning: str | None = None


VAULT_CONTENT_LIMIT = 200_000


class CareerVaultResponse(BaseModel):
    revision: str
    raw_content: str = ""
    updated_at: datetime | None = None
    records: list[VaultRecord] = Field(default_factory=list)
    accounts: list[PlatformProfileStats] = Field(default_factory=list)
    platforms: dict[str, PlatformProfileStats] = Field(default_factory=dict)
    topic_mastery: dict[str, int] = Field(default_factory=dict)


class CareerVaultUpdateRequest(BaseModel):
    raw_content: str = Field(default="", max_length=VAULT_CONTENT_LIMIT)
    expected_revision: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")


class VaultDocumentAppendResponse(BaseModel):
    raw_content: str
    updated_at: datetime | None
    already_imported: bool


class BulletUpgrade(BaseModel):
    model_config = ConfigDict(extra="ignore")

    bullet_id: str | None = None
    section: str = "experience"
    entry_title: str | None = None
    original: str
    improved: str
    metrics_added: list[str] = Field(default_factory=list)
    jd_alignment_reason: str = ""
    vault_source_excerpt: str = ""
    matched_jd_requirement: str = ""


class VaultAddition(BaseModel):
    model_config = ConfigDict(extra="ignore")

    section: str
    entry_title: str
    bullet: str
    reason: str
    matched_jd_requirement: str = ""


class MetricPrompt(BaseModel):
    model_config = ConfigDict(extra="ignore")

    project_name: str
    question: str
    suggested_metric_types: list[str] = Field(default_factory=list)


class VaultUpgradeRequest(BaseModel):
    resume: StructuredResume
    target_role: str | None = None
    job_description: str | None = None


class VaultUpgradeResponse(BaseModel):
    upgrades: list[BulletUpgrade] = Field(default_factory=list)
    recommended_additions: list[VaultAddition] = Field(default_factory=list)
    metric_prompts: list[MetricPrompt] = Field(default_factory=list)
    vault_word_count: int = 0


class VaultPolishRequest(BaseModel):
    raw_content: str = Field(default="", max_length=200_000)


class VaultPolishResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    polished_content: str
    original_word_count: int
    polished_word_count: int
    reduction_percentage: float
    removed_code_blocks_count: int
    summary: str = ""


class VaultImportResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    extracted_text: str
    filename: str
    character_count: int
    word_count: int


class VaultGenerateResumeRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    target_role: str | None = Field(default=None, max_length=160)
    job_description: str | None = Field(default=None, max_length=50_000)
    job_url: HttpUrl | None = Field(default=None)
    vault_text: str | None = Field(default=None, max_length=200_000)


class VaultGenerateResumeResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    resume: StructuredResume
    missing_fields: list[str] = Field(default_factory=list)
    matched_competencies: list[str] = Field(default_factory=list)
    vault_bullets_used: int = 0


InlineBulletRewriteAction = Literal["vault_metric", "sharpen", "shorten", "tailor"]


class InlineBulletRewriteRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    bullet_text: str = Field(..., min_length=1, max_length=1200)
    action: InlineBulletRewriteAction = "sharpen"
    section: str = Field(default="experience", max_length=60)
    entry_title: str | None = Field(default=None, max_length=200)
    entry_subtitle: str | None = Field(default=None, max_length=200)
    target_role: str | None = Field(default=None, max_length=160)
    job_description: str | None = Field(default=None, max_length=15_000)


class InlineBulletRewriteResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    original: str
    improved: str
    reason: str = ""
    vault_excerpt: str = ""
    metrics_added: list[str] = Field(default_factory=list)
    used_vault: bool = False


InlineSummaryTone = Literal["concise", "technical", "leadership"]


class InlineSummaryDraftRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    resume: StructuredResume
    target_role: str | None = Field(default=None, max_length=160)
    job_description: str | None = Field(default=None, max_length=15_000)
    tone: InlineSummaryTone = "concise"


class InlineSummaryDraftResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    summary: str
    reason: str = ""
    highlights_used: list[str] = Field(default_factory=list)
    used_vault: bool = False


class TrimBulletsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    resume: StructuredResume
    max_bullets: int = Field(default=6, ge=1, le=12)
    min_chars: int = Field(default=175, ge=100, le=500)
    include_llm_when_duplicates: bool = False


class DuplicateBulletProposal(BaseModel):
    model_config = ConfigDict(extra="ignore")

    bullet_id: str
    section: str = "experience"
    entry_id: str | None = None
    entry_title: str | None = None
    text: str
    duplicate_of_bullet_id: str
    duplicate_of_section: str = "experience"
    duplicate_of_entry_title: str | None = None
    match_type: Literal["exact", "near"] = "exact"
    similarity: float = 1.0
    estimated_lines_saved: float = 0.0
    reason: str = ""


class TrimmedBulletProposal(BaseModel):
    model_config = ConfigDict(extra="ignore")

    bullet_id: str
    section: str = "experience"
    entry_title: str | None = None
    original: str
    trimmed: str
    chars_saved: int = 0
    estimated_lines_saved: float = 0.0
    preserved_metrics: list[str] = Field(default_factory=list)
    reason: str = ""


class TrimBulletsResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    proposals: list[TrimmedBulletProposal] = Field(default_factory=list)
    duplicates: list[DuplicateBulletProposal] = Field(default_factory=list)
    duplicate_lines_saved: float = 0.0
    skipped_llm_for_duplicates: bool = False
    total_chars_saved: int = 0
    estimated_lines_saved: float = 0.0
    summary: str = ""


class VaultAppendItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    bullet: str = Field(..., min_length=3, max_length=1200)
    section: str = Field(default="experience", max_length=60)
    entry_title: str | None = Field(default=None, max_length=200)


class VaultAppendRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    items: list[VaultAppendItem] = Field(..., min_length=1, max_length=30)


class VaultAppendResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    raw_content: str = ""
    added_count: int = 0
    skipped_duplicates: int = 0
    updated_at: datetime | None = None


class SkillGroupSuggestion(BaseModel):
    model_config = ConfigDict(extra="ignore")

    label: str = Field(..., min_length=1, max_length=80)
    skills: list[str] = Field(default_factory=list)


class SuggestedVaultSkill(BaseModel):
    model_config = ConfigDict(extra="ignore")

    skill: str = Field(..., min_length=1, max_length=60)
    category: str = Field(default="Technologies", max_length=60)
    source: Literal["vault", "resume"] = "vault"
    jd_match: bool = False
    evidence: str = ""


class SuggestSkillsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    resume: StructuredResume
    target_role: str | None = Field(default=None, max_length=160)
    job_description: str | None = Field(default=None, max_length=15_000)


class SuggestSkillsResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    suggested_groups: list[SkillGroupSuggestion] = Field(default_factory=list)
    vault_skills: list[SuggestedVaultSkill] = Field(default_factory=list)
    used_vault: bool = False
    summary: str = ""


class MetricQuestionPrompt(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    question: str
    placeholder: str = ""
    metric_type: str = "impact"


class WeakVaultBullet(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    line_index: int
    section_title: str = "Career Notes"
    original: str
    reason: str = "Missing quantifiable metrics such as %, scale, latency, or dollar impact."
    questions: list[MetricQuestionPrompt] = Field(default_factory=list)


class VaultMetricScanRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    raw_content: str | None = Field(default=None, max_length=200_000)
    max_items: int = Field(default=8, ge=1, le=20)


class VaultMetricScanResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    weak_bullets: list[WeakVaultBullet] = Field(default_factory=list)
    total_bullets_scanned: int = 0
    quantified_count: int = 0
    summary: str = ""


class MetricAnswerItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    question: str = Field(..., min_length=1, max_length=400)
    answer: str = Field(..., min_length=1, max_length=400)


class VaultMetricEnrichRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    original_bullet: str = Field(..., min_length=3, max_length=1200)
    section_title: str | None = Field(default=None, max_length=200)
    answers: list[MetricAnswerItem] = Field(..., min_length=1, max_length=6)


class VaultMetricEnrichResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    original: str
    enriched: str
    metrics_incorporated: list[str] = Field(default_factory=list)
    xyz_breakdown: str = ""
    reason: str = ""






