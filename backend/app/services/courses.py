"""Curated local catalog of credible, FREE courses (a small local "course DB").

Why this exists: course recommendations should point at well-known, structured
playlists/courses (Striver / takeUforward, NeetCode, CS50 / Harvard, Chai aur Code,
freeCodeCamp, Gaurav Sen, MIT, TechWorld with Nana, ...) instead of generic
keyword-search links. The heuristic analyzer reads directly from this catalog, and
the LLM is handed the relevant slice (see ``catalog_for_prompt``) so it recommends
from these credible sources — or a more specific, equally credible free/official
course if it knows a better one.

Everything here is free (official docs, OpenCourseWare, YouTube channels/playlists,
GitHub). No paid subscriptions.
"""
from __future__ import annotations

from collections.abc import Iterable

# topic -> ordered list of credible free courses. The FIRST entry is the default pick.
# Each entry: {resource (title), provider (creator), url, hours}.
COURSE_CATALOG: dict[str, list[dict]] = {
    "Algorithms": [
        {"resource": "Striver's A2Z DSA Course", "provider": "takeUforward (free)", "url": "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2/", "hours": 40.0},
        {"resource": "NeetCode 150 (roadmap + solutions)", "provider": "NeetCode (free)", "url": "https://neetcode.io/practice", "hours": 30.0},
        {"resource": "CS50: Introduction to Computer Science", "provider": "Harvard (free)", "url": "https://cs50.harvard.edu/x/", "hours": 20.0},
        {"resource": "DSA in C++ playlist", "provider": "Luv (YouTube, free)", "url": "https://www.youtube.com/results?search_query=luv+dsa+c%2B%2B+playlist", "hours": 25.0},
        {"resource": "Complete DSA Bootcamp", "provider": "Kunal Kushwaha (free)", "url": "https://www.youtube.com/@KunalKushwaha", "hours": 30.0},
    ],
    "System Design": [
        {"resource": "System Design Primer", "provider": "GitHub · donnemartin (free)", "url": "https://github.com/donnemartin/system-design-primer", "hours": 20.0},
        {"resource": "System Design playlist", "provider": "Gaurav Sen (YouTube, free)", "url": "https://www.youtube.com/@gkcs", "hours": 12.0},
        {"resource": "ByteByteGo system design basics", "provider": "ByteByteGo (free)", "url": "https://bytebytego.com/", "hours": 10.0},
    ],
    "Distributed Systems": [
        {"resource": "MIT 6.5840 Distributed Systems", "provider": "MIT OpenCourseWare (free)", "url": "https://pdos.csail.mit.edu/6.824/", "hours": 40.0},
        {"resource": "Distributed Systems lectures", "provider": "Martin Kleppmann (free)", "url": "https://www.youtube.com/playlist?list=PLeKd45zvjcDFUEv_ohr_HdUFe97RItdiB", "hours": 12.0},
    ],
    "JavaScript": [
        {"resource": "JavaScript playlist", "provider": "Chai aur Code (free)", "url": "https://www.youtube.com/@chaiaurcode", "hours": 20.0},
        {"resource": "The Odin Project (Full Stack JS)", "provider": "The Odin Project (free)", "url": "https://www.theodinproject.com/", "hours": 40.0},
        {"resource": "JavaScript Full Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 8.0},
    ],
    "TypeScript": [
        {"resource": "TypeScript playlist", "provider": "Chai aur Code (free)", "url": "https://www.youtube.com/@chaiaurcode", "hours": 6.0},
        {"resource": "Total TypeScript (free tutorials)", "provider": "Matt Pocock (free)", "url": "https://www.totaltypescript.com/", "hours": 8.0},
    ],
    "React": [
        {"resource": "React playlist", "provider": "Chai aur Code (free)", "url": "https://www.youtube.com/@chaiaurcode", "hours": 15.0},
        {"resource": "Official React docs (Learn)", "provider": "react.dev (free)", "url": "https://react.dev/learn", "hours": 10.0},
        {"resource": "React Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 10.0},
    ],
    "Python": [
        {"resource": "CS50's Introduction to Programming with Python", "provider": "Harvard (free)", "url": "https://cs50.harvard.edu/python/", "hours": 15.0},
        {"resource": "Python Full Course for Beginners", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 5.0},
    ],
    "Java": [
        {"resource": "Java + DSA Bootcamp", "provider": "Kunal Kushwaha (free)", "url": "https://www.youtube.com/@KunalKushwaha", "hours": 30.0},
        {"resource": "Java Full Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 6.0},
    ],
    "C++": [
        {"resource": "C++ Full Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 6.0},
        {"resource": "C++ DSA playlist", "provider": "CodeHelp · Love Babbar (free)", "url": "https://www.youtube.com/@CodeHelp", "hours": 30.0},
    ],
    "Go": [
        {"resource": "A Tour of Go (official)", "provider": "go.dev (free)", "url": "https://go.dev/tour/", "hours": 4.0},
        {"resource": "Go Full Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 4.0},
    ],
    "C#": [
        {"resource": "C# first steps", "provider": "Microsoft Learn (free)", "url": "https://learn.microsoft.com/training/paths/csharp-first-steps/", "hours": 6.0},
        {"resource": "C# Full Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 5.0},
    ],
    "Docker": [
        {"resource": "Docker crash course", "provider": "TechWorld with Nana (free)", "url": "https://www.youtube.com/@TechWorldwithNana", "hours": 4.0},
        {"resource": "Docker Get Started (official)", "provider": "docs.docker.com (free)", "url": "https://docs.docker.com/get-started/", "hours": 3.0},
    ],
    "Kubernetes": [
        {"resource": "Kubernetes tutorial for beginners", "provider": "TechWorld with Nana (free)", "url": "https://www.youtube.com/@TechWorldwithNana", "hours": 6.0},
        {"resource": "Kubernetes tutorials (official)", "provider": "kubernetes.io (free)", "url": "https://kubernetes.io/docs/tutorials/", "hours": 5.0},
    ],
    "Kafka": [
        {"resource": "Apache Kafka 101", "provider": "Confluent Developer (free)", "url": "https://developer.confluent.io/courses/apache-kafka/events/", "hours": 4.0},
        {"resource": "Kafka documentation", "provider": "kafka.apache.org (free)", "url": "https://kafka.apache.org/documentation/", "hours": 4.0},
    ],
    "SQL": [
        {"resource": "CS50 SQL", "provider": "Harvard (free)", "url": "https://cs50.harvard.edu/sql/", "hours": 10.0},
        {"resource": "SQL Tutorial", "provider": "Mode (free)", "url": "https://mode.com/sql-tutorial/", "hours": 4.0},
    ],
    "NoSQL": [
        {"resource": "MongoDB University (free courses)", "provider": "MongoDB (free)", "url": "https://learn.mongodb.com/", "hours": 6.0},
    ],
    "CI/CD": [
        {"resource": "GitHub Actions documentation", "provider": "GitHub Docs (free)", "url": "https://docs.github.com/actions", "hours": 3.0},
        {"resource": "CI/CD & DevOps bootcamp", "provider": "TechWorld with Nana (free)", "url": "https://www.youtube.com/@TechWorldwithNana", "hours": 5.0},
    ],
    "Terraform": [
        {"resource": "Terraform Tutorials", "provider": "HashiCorp (free)", "url": "https://developer.hashicorp.com/terraform/tutorials", "hours": 5.0},
        {"resource": "Terraform Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 3.0},
    ],
    "Bicep": [
        {"resource": "Fundamentals of Bicep", "provider": "Microsoft Learn (free)", "url": "https://learn.microsoft.com/training/paths/fundamentals-bicep/", "hours": 3.0},
    ],
    "Azure": [
        {"resource": "Azure Fundamentals learning path", "provider": "Microsoft Learn (free)", "url": "https://learn.microsoft.com/training/paths/azure-fundamentals/", "hours": 6.0},
    ],
    "AWS": [
        {"resource": "AWS Skill Builder (free tier)", "provider": "AWS (free)", "url": "https://skillbuilder.aws/", "hours": 6.0},
        {"resource": "AWS Cloud Practitioner Full Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 6.0},
    ],
    "GCP": [
        {"resource": "Google Cloud training", "provider": "Google Cloud (free)", "url": "https://cloud.google.com/learn/training", "hours": 6.0},
    ],
    "Machine Learning": [
        {"resource": "Machine Learning Crash Course", "provider": "Google (free)", "url": "https://developers.google.com/machine-learning/crash-course", "hours": 6.0},
        {"resource": "Machine Learning Full Course", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 8.0},
    ],
    "LLM/GenAI": [
        {"resource": "Generative AI for Beginners", "provider": "GitHub · Microsoft (free)", "url": "https://github.com/microsoft/generative-ai-for-beginners", "hours": 8.0},
        {"resource": "Neural Networks: Zero to Hero", "provider": "Andrej Karpathy (free)", "url": "https://www.youtube.com/@AndrejKarpathy", "hours": 12.0},
    ],
    "Observability": [
        {"resource": "OpenTelemetry documentation", "provider": "OpenTelemetry (free)", "url": "https://opentelemetry.io/docs/", "hours": 3.0},
        {"resource": "Grafana tutorials", "provider": "Grafana (free)", "url": "https://grafana.com/tutorials/", "hours": 3.0},
    ],
    "REST APIs": [
        {"resource": "API design best practices", "provider": "Microsoft (free)", "url": "https://learn.microsoft.com/azure/architecture/best-practices/api-design", "hours": 3.0},
        {"resource": "Backend & APIs playlist", "provider": "Chai aur Code (free)", "url": "https://www.youtube.com/@chaiaurcode", "hours": 8.0},
    ],
    "GraphQL": [
        {"resource": "How to GraphQL", "provider": "How to GraphQL (free)", "url": "https://www.howtographql.com/", "hours": 3.0},
    ],
    "gRPC": [
        {"resource": "Introduction to gRPC", "provider": "grpc.io (free)", "url": "https://grpc.io/docs/what-is-grpc/introduction/", "hours": 2.0},
    ],
    "Microservices": [
        {"resource": "Microservices patterns", "provider": "microservices.io (free)", "url": "https://microservices.io/patterns/", "hours": 4.0},
        {"resource": "System Design Primer", "provider": "GitHub (free)", "url": "https://github.com/donnemartin/system-design-primer", "hours": 6.0},
    ],
    "Scalability": [
        {"resource": "System Design Primer (scalability)", "provider": "GitHub (free)", "url": "https://github.com/donnemartin/system-design-primer", "hours": 5.0},
    ],
    "Testing": [
        {"resource": "Software Testing tutorial", "provider": "GeeksforGeeks (free)", "url": "https://www.geeksforgeeks.org/software-testing-tutorial/", "hours": 3.0},
    ],
    "Git": [
        {"resource": "Git & GitHub for beginners", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 2.0},
    ],
    "Linux": [
        {"resource": "Linux for beginners", "provider": "freeCodeCamp (free)", "url": "https://www.youtube.com/@freecodecamp", "hours": 3.0},
    ],
    "CS Fundamentals": [
        {"resource": "CS50: Introduction to Computer Science", "provider": "Harvard (free)", "url": "https://cs50.harvard.edu/x/", "hours": 20.0},
        {"resource": "MIT OpenCourseWare", "provider": "MIT (free)", "url": "https://ocw.mit.edu/", "hours": 20.0},
        {"resource": "Developer roadmaps", "provider": "roadmap.sh (free)", "url": "https://roadmap.sh/", "hours": 5.0},
    ],
}

# Aliases: canonical skill / free-text -> catalog topic key.
_TOPIC_ALIASES: dict[str, str] = {
    "dsa": "Algorithms",
    "data structures": "Algorithms",
    "data structures and algorithms": "Algorithms",
    "algorithms": "Algorithms",
    "leetcode": "Algorithms",
    "competitive programming": "Algorithms",
    "system design fundamentals": "System Design",
    "software architecture": "System Design",
    "genai": "LLM/GenAI",
    "llm": "LLM/GenAI",
    "generative ai": "LLM/GenAI",
    "rest": "REST APIs",
    "web api": "REST APIs",
    "node.js": "JavaScript",
    "nodejs": "JavaScript",
}

_GENERIC_FALLBACK = {
    "resource": "Developer roadmaps (structured paths)",
    "provider": "roadmap.sh (free)",
    "url": "https://roadmap.sh/",
    "hours": 6.0,
}


def _topic_for(skill: str) -> str | None:
    if not skill:
        return None
    if skill in COURSE_CATALOG:
        return skill
    low = skill.strip().lower()
    if low in _TOPIC_ALIASES:
        return _TOPIC_ALIASES[low]
    for key in COURSE_CATALOG:
        if key.lower() == low:
            return key
    if "design" in low:
        return "System Design"
    if "algorithm" in low or "dsa" in low:
        return "Algorithms"
    return None


def best_course_for(skill: str) -> dict:
    """Return the top credible course for a skill in RoadmapItem shape."""
    topic = _topic_for(skill)
    if topic and COURSE_CATALOG.get(topic):
        c = COURSE_CATALOG[topic][0]
        return {"resource": c["resource"], "url": c["url"], "hours": c["hours"], "provider": c["provider"]}
    return {
        "resource": f"{skill} — structured learning path",
        "url": _GENERIC_FALLBACK["url"],
        "hours": _GENERIC_FALLBACK["hours"],
        "provider": _GENERIC_FALLBACK["provider"],
    }


def catalog_for_prompt(skills: Iterable[str], *, max_topics: int = 8) -> str:
    """Compact text of credible courses for the given skills, to steer the LLM."""
    topics: list[str] = []
    seen: set[str] = set()
    # Always include the interview staples first.
    for skill in ["Algorithms", "System Design", *list(skills)]:
        topic = _topic_for(skill)
        if topic and topic not in seen and topic in COURSE_CATALOG:
            seen.add(topic)
            topics.append(topic)
    if not topics:
        return ""
    lines: list[str] = []
    for topic in topics[:max_topics]:
        entries = COURSE_CATALOG[topic][:4]
        joined = " ; ".join(f"{c['resource']} — {c['provider']} {c['url']}" for c in entries)
        lines.append(f"- {topic}: {joined}")
    header = (
        "CREDIBLE COURSE CATALOG — when building the roadmap, recommend resources from these "
        "well-known, structured courses/playlists (or a more specific, equally credible FREE or "
        "official course if you genuinely know a better one). NEVER output generic keyword-search "
        "links or random blogs:"
    )
    return header + "\n" + "\n".join(lines)
