"""Connectivity check for the configured AI provider.

Run from the backend/ directory (with the venv active):

    python -m scripts.check_azure_openai

Reports whether ResumeIQ is talking to Azure OpenAI (and which auth mode), then
makes one small live call to prove the connection works.
"""
from __future__ import annotations

import asyncio

from app.ai import AnalysisInput, get_provider
from app.config import settings

_RESUME = (
    "Software engineer with 5 years of experience in Python, Azure, and Docker. "
    "Built and scaled REST APIs; led a migration to microservices."
)
_JD = "Hiring a backend engineer with Python, Azure, Kubernetes, CI/CD, and distributed systems experience."


async def main() -> int:
    provider = get_provider()
    print(f"Configured LLM_PROVIDER: {settings.llm_provider}")
    print(f"Active provider:         {provider.name}")

    if provider.name != "azure_openai":
        print()
        print("Not connected to Azure OpenAI — currently using the heuristic mock.")
        print(f"  AZURE_OPENAI_ENDPOINT set: {bool(settings.azure_openai_endpoint)}")
        print("  -> Set AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_DEPLOYMENT in backend/.env, then re-run.")
        return 1

    print(f"Endpoint:   {settings.azure_openai_endpoint}")
    print(f"Deployment: {settings.azure_openai_deployment}")
    print(f"Auth mode:  {getattr(provider, 'auth_mode', settings.azure_openai_auth_mode)}")
    print()
    print("Calling Azure OpenAI ...")
    try:
        result = await provider.analyze(
            AnalysisInput(resume_text=_RESUME, jd_text=_JD, company="Microsoft", role="SDE II")
        )
    except Exception as exc:  # noqa: BLE001 - surface the real error to the user
        print(f"FAILED: {type(exc).__name__}: {exc}")
        print()
        print("Common fixes:")
        print("  - Keyless: run `az login`, then grant your identity the")
        print("    'Cognitive Services OpenAI User' role on the resource.")
        print("  - Verify AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_DEPLOYMENT match your resource.")
        print("  - Verify AZURE_OPENAI_API_VERSION is supported by your deployment.")
        return 2

    print("SUCCESS — Azure OpenAI responded and returned a valid analysis.")
    print(f"  overall_match = {result.get('overall_match')}")
    print(f"  strengths     = {result.get('strengths')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
