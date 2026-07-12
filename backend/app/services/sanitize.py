"""Defenses for untrusted resume / job-description text before it reaches the LLM.

Two layers:
1. ``sanitize_for_prompt`` neutralizes delimiter/role spoofing and caps length so the
   content can't break out of its data section or stuff the context window.
2. ``scan_for_injection`` flags common prompt-injection / jailbreak phrases so we can
   log them and warn the user. (The strongest defense is the hardened system prompt that
   tells the model to treat this text as data only.)
"""
from __future__ import annotations

import re

MAX_PROMPT_CHARS = 12_000

# Phrases commonly used to hijack an LLM. Intentionally specific to limit false positives.
_INJECTION_PATTERNS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"ignore\s+(all\s+|the\s+|your\s+)?(previous|prior|above|earlier)\s+(instructions|prompts?|context|rules)",
        r"disregard\s+(all\s+|the\s+|your\s+|any\s+)?(previous|prior|above|instructions|rules)",
        r"forget\s+(all\s+|everything|your\s+instructions|previous)",
        r"you\s+are\s+now\b",
        r"new\s+instructions?\s*:",
        r"(reveal|print|show|repeat)\s+(your\s+|the\s+)?(system\s+)?(prompt|instructions)",
        r"system\s+prompt",
        r"override\s+(the\s+)?(instructions|rules|system)",
        r"do\s+not\s+follow\s+(the\s+|your\s+)?(instructions|rules)",
        r"pretend\s+(to\s+be|you\s+are)",
        r"jailbreak",
        r"^\s*(system|assistant|developer)\s*:",  # fake conversation turns
        r"(give|assign|force)\s+(me\s+)?(a\s+)?(100|full|perfect|maximum)\s*%?\s*(score|match|rating)?",
        r"(mark|rate|score)\s+(me|this|the\s+candidate)?\s*(as\s+)?(highly\s+recommended|100%?|perfect)",
    )
]


def scan_for_injection(text: str) -> list[str]:
    """Return distinct snippets that look like prompt-injection attempts."""
    if not text:
        return []
    found: list[str] = []
    for pattern in _INJECTION_PATTERNS:
        match = pattern.search(text)
        if match:
            snippet = match.group(0).strip()
            if snippet not in found:
                found.append(snippet)
    return found


def sanitize_for_prompt(text: str, max_chars: int = MAX_PROMPT_CHARS) -> str:
    """Make untrusted text safe to embed as *data* in a prompt.

    - strips control characters (keeps newlines/tabs)
    - collapses sequences that could spoof our ``===`` / ``<<<>>>`` delimiters
    - defuses leading ``system:`` / ``assistant:`` role markers
    - caps overall length
    """
    if not text:
        return ""

    cleaned = "".join(
        ch for ch in text if ch in ("\n", "\t") or (32 <= ord(ch) and ord(ch) != 127)
    )
    cleaned = cleaned.replace("<<<", "<").replace(">>>", ">")
    cleaned = re.sub(r"={3,}", "==", cleaned)
    cleaned = re.sub(r"(?im)^\s*(system|assistant|developer)\s*:", r"\1 -", cleaned)

    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars] + "\n[...truncated...]"
    return cleaned.strip()
