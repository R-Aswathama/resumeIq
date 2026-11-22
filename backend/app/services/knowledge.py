"""Curated domain knowledge: skill vocabulary, learning resources, company profiles.

Used by the heuristic (mock) analyzer and exposed via the meta API so the frontend
can render the supported company list. Kept intentionally simple and deterministic.
"""
from __future__ import annotations

import re

# Canonical skill -> list of lowercase aliases/synonyms searched in text.
SKILL_VOCAB: dict[str, list[str]] = {
    "Python": ["python"],
    "C#": ["c#", ".net", "dotnet", "asp.net"],
    "Java": ["java"],
    "JavaScript": ["javascript", "node.js", "nodejs", "node", "es6", "ecmascript", "express.js", "nestjs"],
    "TypeScript": ["typescript", "tsx"],
    "Go": ["golang", "go"],
    "C++": ["c++", "cpp"],
    "Rust": ["rust"],
    "React": ["react", "react.js", "reactjs", "next.js", "nextjs", "redux"],
    "Angular": ["angular"],
    "Vue": ["vue", "vue.js", "vuejs", "nuxt"],
    "HTML/CSS": ["html5", "css3", "tailwind", "tailwindcss", "sass", "scss"],
    "FastAPI": ["fastapi"],
    "Django": ["django"],
    "Spring Boot": ["spring boot", "spring framework", "spring mvc"],
    "Azure": ["azure", "microsoft azure", "azure functions", "azure container apps"],
    "AWS": ["aws", "amazon web services", "ec2", "s3", "lambda", "ecs", "cloudformation"],
    "GCP": ["gcp", "google cloud", "cloud run", "gce"],
    "Docker": ["docker", "containerize", "containerization", "dockerfile"],
    "Kubernetes": ["kubernetes", "k8s", "aks", "eks", "gke", "helm", "argocd", "argo cd", "istio"],
    "CI/CD": ["ci/cd", "cicd", "continuous integration", "continuous delivery", "github actions", "gitlab ci", "circleci", "jenkins", "azure devops", "build pipeline", "deployment pipeline"],
    "REST APIs": ["rest", "restful", "web api", "web apis", "openapi", "swagger"],
    "GraphQL": ["graphql", "apollo"],
    "gRPC": ["grpc", "protobuf", "protocol buffers"],
    "SQL": ["sql", "t-sql", "postgres", "postgresql", "mysql", "sql server", "sqlite", "mariadb", "relational database", "rdbms"],
    "NoSQL": ["nosql", "cosmos db", "cosmosdb", "mongodb", "dynamodb", "cassandra", "firestore"],
    "Redis": ["redis", "memcached", "elasticache", "distributed caching"],
    "Kafka": ["kafka", "apache kafka", "confluent", "event streaming"],
    "RabbitMQ": ["rabbitmq"],
    "Azure Service Bus": ["service bus", "servicebus"],
    "Event Hubs": ["event hub", "event hubs", "eventhub"],
    "Distributed Systems": ["distributed systems", "distributed system", "high availability", "fault tolerance", "consensus"],
    "System Design": ["system design", "software architecture", "architecture design"],
    "Microservices": ["microservice", "microservices", "service-oriented architecture"],
    "Scalability": ["scalability", "scalable", "high scale", "horizontal scaling"],
    "Machine Learning": ["machine learning", "deep learning", "tensorflow", "pytorch", "scikit-learn", "xgboost", "lightgbm", "mlops", "mlflow", "keras", "nlp", "computer vision"],
    "LLM/GenAI": ["llm", "llms", "genai", "openai", "generative ai", "rag", "retrieval-augmented generation", "prompt engineering", "langchain", "langgraph", "vector database", "vector db", "pgvector", "pinecone", "agentic", "ai agents", "mcp", "fine-tuning", "hugging face"],
    "Data Engineering": ["apache spark", "pyspark", "spark", "airflow", "dbt", "snowflake", "databricks", "bigquery", "etl", "data pipeline", "data pipelines"],
    "Security & Auth": ["oauth", "oauth2", "oidc", "jwt", "rbac", "sso", "saml", "owasp", "zero trust"],
    "Terraform": ["terraform", "infrastructure as code", "iac", "opentofu", "pulumi"],
    "Bicep": ["bicep", "arm template"],
    "Observability": ["observability", "monitoring", "prometheus", "grafana", "application insights", "opentelemetry", "datadog", "new relic", "splunk", "distributed tracing"],
    "Testing": ["unit test", "integration test", "test automation", "pytest", "xunit", "jest", "vitest", "playwright", "cypress", "e2e testing", "tdd"],
    "Algorithms": ["algorithms", "data structures", "dynamic programming", "leetcode"],
    "Mobile": ["swift", "swiftui", "kotlin", "react native", "flutter", "ios development", "android development"],
    "Git": ["git", "github", "gitlab"],
    "Linux": ["linux", "unix", "bash", "shell scripting"],
}

# Roadmap course recommendations come from the curated credible catalog in
# app/services/courses.py (Striver/takeUforward, NeetCode, CS50, Chai aur Code,
# freeCodeCamp, Gaurav Sen, MIT, ...). See knowledge.resource_for().

# Dimensions used for company-specific scoring, mapped to relevant canonical skills.
DIMENSION_SKILLS: dict[str, set[str]] = {
    "Azure": {"Azure", "Bicep", "Azure Service Bus", "Event Hubs"},
    "Cloud": {"Azure", "AWS", "GCP", "Docker", "Kubernetes", "Terraform"},
    "System Design": {"System Design", "Distributed Systems", "Microservices", "Scalability"},
    "AI": {"Machine Learning", "LLM/GenAI"},
    "Coding": {"Python", "Java", "C#", "C++", "Go", "JavaScript", "TypeScript"},
    "DSA": {"Algorithms"},
}

# Soft/behavioral dimensions detected via keyword signals in the resume text.
SOFT_SIGNALS: dict[str, list[str]] = {
    "Leadership": ["led", "mentored", "managed", "spearheaded", "drove", "owned"],
    "Ownership": ["owned", "end-to-end", "delivered", "shipped", "responsible for"],
    "Customer Obsession": ["customer", "user", "stakeholder", "client"],
    "Bias for Action": ["shipped", "launched", "prototyped", "delivered", "fast"],
}

COMPANY_PROFILES: dict[str, dict] = {
    "Microsoft": {
        "about": "Microsoft builds cloud (Azure), productivity (Microsoft 365), developer tools, "
        "and AI products (Copilot) at global scale. Engineering culture prizes a growth mindset, "
        "customer obsession, and collaboration across a very large org.",
        "keywords": ["Azure", "C#", "System Design", "Distributed Systems", "CI/CD", "LLM/GenAI"],
        "dimensions": ["Azure", "Cloud", "System Design", "AI", "Leadership"],
        "values": ["Growth mindset", "Customer obsession", "One Microsoft", "Diversity & inclusion"],
    },
    "Google": {
        "about": "Google runs planet-scale products (Search, YouTube, Cloud, Android) on "
        "cutting-edge distributed infrastructure. Interviews lean heavily on data structures, "
        "algorithms, and large-scale system design.",
        "keywords": ["Distributed Systems", "System Design", "Algorithms", "C++", "Go"],
        "dimensions": ["DSA", "System Design", "Coding", "Leadership"],
        "values": ["Googleyness", "Data-driven decisions", "Design for scale"],
    },
    "Amazon": {
        "about": "Amazon spans e-commerce, AWS cloud, devices, and logistics. The bar-raiser "
        "interview is built around the 16 Leadership Principles, so expect deep behavioral "
        "(STAR) questions alongside coding and system design.",
        "keywords": ["System Design", "Distributed Systems", "Java", "AWS", "Microservices"],
        "dimensions": ["Ownership", "Customer Obsession", "Bias for Action", "System Design", "Coding"],
        "values": ["Ownership", "Customer Obsession", "Bias for Action", "Dive Deep", "Deliver Results"],
    },
    "Meta": {
        "about": "Meta builds social platforms (Facebook, Instagram, WhatsApp) and "
        "AR/VR at massive scale. Culture is fast-moving and impact-driven; interviews stress "
        "coding speed, product-scale system design, and behavioral signal.",
        "keywords": ["System Design", "Distributed Systems", "React", "Algorithms", "Scalability"],
        "dimensions": ["DSA", "System Design", "Coding", "Bias for Action"],
        "values": ["Move fast", "Build awesome things", "Focus on impact"],
    },
    "Netflix": {
        "about": "Netflix streams video to hundreds of millions of users on a resilient, "
        "microservices-based cloud platform. The culture is 'freedom & responsibility' with a "
        "very high performance bar and senior-level ownership expected from day one.",
        "keywords": ["Distributed Systems", "Microservices", "Java", "AWS", "Observability"],
        "dimensions": ["System Design", "Cloud", "Coding", "Ownership"],
        "values": ["Freedom & Responsibility", "High performance", "Context not control"],
    },
}


def find_company_profile(name: str | None) -> tuple[str, dict] | None:
    """Case-insensitive lookup of a company profile by (partial) name."""
    if not name:
        return None
    n = name.strip().lower()
    for company, profile in COMPANY_PROFILES.items():
        if company.lower() in n or n in company.lower():
            return company, profile
    return None


_ALIAS_PATTERNS: dict[str, list[re.Pattern]] = {
    canonical: [
        re.compile(r"(?<![a-z0-9+#.])" + re.escape(alias) + r"(?![a-z0-9+#])")
        for alias in aliases
        if not (canonical == "Go" and alias == "go")
        and not (canonical == "REST APIs" and alias == "rest")
        and not (canonical == "React" and alias == "react")
    ]
    for canonical, aliases in SKILL_VOCAB.items()
}

# Case-sensitive pattern for "Go" so common English phrases ("Go for it!", "go to", "let's go")
# are never mistaken for the Go programming language.
_GO_CASE_SENSITIVE_PATTERN = re.compile(
    r"(?<![a-zA-Z0-9+#.])"
    r"(?<!\b[Ll]et's\s)(?<!\b[Ll]ets\s)(?<!\b[Ww]ill\s)(?<!\b[Cc]an\s)(?<!\b[Tt]o\s)"
    r"Go"
    r"(?![a-z0-9+#])"
    r"(?!\s+(?:for|to|beyond|ahead|live|further|above|through|into|from|on|out|back|up|down|"
    r"over|under|around|home|there|here|big|deep|wrong|right|well|fast|slow|far|the|a|an|"
    r"it|this|that|our|your|their|where|when|how|why|all|any|some|more|less|most|away|off)\b)"
)
_REST_PATTERN = re.compile(
    r"(?<![a-z0-9+#.])(?<!\bthe\s)rest(?![a-z0-9+#])(?!\s+(?:of|assured|easy)\b)"
)
_REACT_PATTERN = re.compile(
    r"(?<![a-z0-9+#.])react(?![a-z0-9+#])(?!\s+(?:to|quickly|fast|positively|negatively)\b)"
)


def extract_skills(text: str) -> set[str]:
    """Return the set of canonical skills mentioned in the given text."""
    if not text:
        return set()
    low = text.lower()
    found: set[str] = set()
    for canonical, patterns in _ALIAS_PATTERNS.items():
        if any(p.search(low) for p in patterns):
            found.add(canonical)
    if "Go" not in found and _GO_CASE_SENSITIVE_PATTERN.search(text):
        found.add("Go")
    if "REST APIs" not in found and _REST_PATTERN.search(low):
        found.add("REST APIs")
    if "React" not in found and _REACT_PATTERN.search(low):
        found.add("React")
    return found


def canonicalize_skill(label: str) -> str | None:
    """Resolve a single skill label or alias (e.g. 'k8s', 'Postgres', 'IaC') to its canonical skill."""
    clean = (label or "").strip()
    if not clean:
        return None
    low = clean.lower()
    for canonical, aliases in SKILL_VOCAB.items():
        if canonical.lower() == low or low in aliases:
            return canonical
    extracted = extract_skills(clean)
    if len(extracted) == 1:
        return next(iter(extracted))
    return None


def resource_for(skill: str) -> dict:
    """Return a credible FREE course for a skill from the local catalog (app/services/courses.py)."""
    from app.services import courses

    return courses.best_course_for(skill)


# --- Job-description field extraction (so we don't have to ask the user) -------------

# Words that signal a line is a job title.
_ROLE_KEYWORDS = (
    "engineer", "developer", "manager", "designer", "analyst", "scientist",
    "architect", "administrator", "consultant", "specialist", "programmer",
    "lead", "intern", "director", "researcher", "sre", "devops", "sdet",
)

# Filler words that are never a company/role on their own.
_FIELD_STOPWORDS = {
    "the", "a", "an", "we", "our", "you", "your", "is", "are", "team", "role",
    "position", "job", "company", "about", "who", "what", "this", "here", "us",
    "join", "at", "and", "for", "with",
}


def _clean_field(value: str, *, limit: int) -> str | None:
    v = value.strip()
    # Cut at the first separator (pipe, paren, dash-with-spaces, comma, double space).
    v = re.split(r"\s*[|(]\s*|\s[-–—]\s|\s{2,}|,\s", v)[0].strip(" -–—:•*.,\t")
    words = [w for w in v.split() if w]
    while words and words[-1].lower() in _FIELD_STOPWORDS:
        words.pop()
    while words and words[0].lower() in _FIELD_STOPWORDS:
        words.pop(0)
    v = " ".join(words)
    if len(v) < 2 or v.lower() in _FIELD_STOPWORDS:
        return None
    return v[:limit]


def extract_role_from_jd(text: str | None) -> str | None:
    """Best-effort extraction of the job title from a job description."""
    if not text:
        return None
    m = re.search(r"(?im)^\s*(?:job\s*title|position|role|title)\s*[:\-]\s*(.+)$", text)
    if m:
        return _clean_field(m.group(1), limit=80)
    for line in text.splitlines()[:15]:
        s = line.strip(" \t-•*|")
        low = s.lower()
        if 3 <= len(s) <= 80 and s.count(" ") <= 8 and any(k in low for k in _ROLE_KEYWORDS):
            if not s.rstrip().endswith((".", "!", "?")):
                return _clean_field(s, limit=80)
    return None


def extract_company_from_jd(text: str | None) -> str | None:
    """Best-effort extraction of the hiring company from a job description."""
    if not text:
        return None
    m = re.search(r"(?im)^\s*(?:company|employer|organi[sz]ation)\s*[:\-]\s*(.+)$", text)
    if m:
        return _clean_field(m.group(1), limit=60)
    # Strip cloud product names before checking known company names so "Microsoft Azure",
    # "Amazon Web Services", or "Google Cloud" do not misidentify the hiring company.
    scrubbed = re.sub(
        r"\b(?:microsoft\s+(?:azure|office|365|teams|sql)|amazon\s+(?:web\s+services|s3|rds|dynamodb|ecs|eks)|"
        r"google\s+(?:cloud|workspace|analytics|bigquery))\b",
        "",
        text,
        flags=re.IGNORECASE,
    )
    for company in COMPANY_PROFILES:
        if re.search(r"(?<![a-zA-Z0-9])" + re.escape(company) + r"(?![a-zA-Z0-9])", scrubbed):
            return company
    # Keep matches within a single line ([ \t], not \s) so we don't stitch words across lines.
    patterns = (
        r"(?m)^[ \t]*[Aa]bout[ \t]+([A-Z][\w&.\-]*(?:[ \t]+[A-Z][\w&.\-]*){0,3})[ \t]*$",
        r"\b[Jj]oin[ \t]+([A-Z][\w&.\-]*(?:[ \t]+[A-Z][\w&.\-]*){0,3})",
        r"\b([A-Z][\w&.\-]*(?:[ \t]+[A-Z][\w&.\-]*){0,3})[ \t]+is[ \t]+(?:a|an|the|hiring|looking|seeking|building)\b",
        r"\b[Aa]t[ \t]+([A-Z][\w&.\-]*(?:[ \t]+[A-Z][\w&.\-]*){0,2})\b",
    )
    for pat in patterns:
        m = re.search(pat, text)
        if m:
            cand = _clean_field(m.group(1), limit=60)
            if cand:
                return cand
    return None
