# ResumeIQ Authentication Foundation Explained

This is a beginner-friendly explanation of the authentication and privacy
foundation implemented in ResumeIQ. It explains the ideas first, then maps them
to the actual files and deployment design.

For the portal and Azure activation procedure, see
[Entra External ID activation guide](entra-external-id-activation.md).

## 1. The Big Picture

ResumeIQ has two kinds of users:

1. A **guest** who wants a free immediate resume-versus-job-description review.
2. A **signed-in candidate** who wants private saved reports, controlled sharing,
   future resume editing, and downloads.

```mermaid
flowchart LR
    Guest[Guest candidate] --> Review[Free transient review]
    Review --> Browser[Browser memory only]

    Member[Signed-in candidate] --> OIDC[Entra External ID]
    OIDC --> App[ResumeIQ FastAPI]
    App --> Postgres[(PostgreSQL)]
    App --> KeyVault[Azure Key Vault]
    App --> Share[Expiring share token]

    classDef guest fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef identity fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef app fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef data fill:#fce7f3,stroke:#db2777,color:#831843
    class Guest,Review,Browser guest
    class Member,OIDC identity
    class App,Share app
    class Postgres,KeyVault data
```

The important product rule is:

| Capability | Guest | Signed-in candidate |
| --- | --- | --- |
| Immediate resume/JD review | Yes | Yes |
| Persist report in database | No | Yes |
| Report history | No | Yes |
| Share link | No | Yes, explicit and revocable |
| Resume editing and download | No | Yes, planned next |

Guest data is deliberately transient. It is returned to the active browser view
but is not written to PostgreSQL, assigned a report ID, or made shareable.

## 2. Authentication vs Authorization

These are different jobs.

### Authentication, or AuthN

Authentication answers:

> Who is this person?

Example: Entra External ID verifies that someone completed email or Google
sign-in and returns a signed identity claim.

### Authorization, or AuthZ

Authorization answers:

> May this authenticated person access this particular resource?

Example: User A and User B are both signed in. User A may read only reports
where `analyses.user_id == UserA.id`. Knowing User B's report ID is not enough.

```mermaid
flowchart LR
    Login[Sign in with Entra] --> AuthN{Identity verified?}
    AuthN -- no --> Deny[No session]
    AuthN -- yes --> Session[ResumeIQ session]
    Session --> AuthZ{Does user own report?}
    AuthZ -- yes --> Report[Return private report]
    AuthZ -- no --> Hidden[Return 404]

    classDef allow fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef deny fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    class Session,Report allow
    class Deny,Hidden deny
```

The `404` for a foreign report is intentional. A `403 Forbidden` tells an
attacker that the report exists. A `404` makes an unknown and a foreign report
look the same, reducing report enumeration.

## 3. What Is Microsoft Entra?

Microsoft Entra is Microsoft's identity and access product family. It is not one
single identity type.

| Concept | Meaning in ResumeIQ |
| --- | --- |
| Workforce tenant | A company's employee directory, such as employees signing into Azure. |
| Customer tenant / External ID | A directory for app customers who sign in with email or Google. ResumeIQ needs this. |
| B2B guest | A person invited into a workforce tenant. The `#EXT#` user name often indicates this type. |
| Managed identity | A non-human Azure workload identity. ResumeIQ's Container App uses it for Key Vault and Azure OpenAI. |
| App registration | The identity definition for `ResumeIQ Web`: redirect URIs, client ID, secret/certificate, and token settings. |
| Enterprise application | The service-principal instance of an app inside a tenant. |
| User flow | The customer journey: sign up, sign in, email verification, Google, and claims. |
| Google identity provider | An external provider connected to the customer tenant. |

The Container App managed identity and a customer user identity are separate:

```mermaid
flowchart TB
    User[Candidate] --> Entra[Entra External ID]
    Entra --> FastAPI[ResumeIQ API]

    Container[Container App] --> MI[Managed identity]
    MI --> KV[Key Vault]
    MI --> AOAI[Azure OpenAI]

    classDef human fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef machine fill:#dcfce7,stroke:#16a34a,color:#14532d
    class User,Entra,FastAPI human
    class Container,MI,KV,AOAI machine
```

The managed identity lets the **application** read its own secrets. It does not
log a customer into ResumeIQ.

## 4. OAuth 2.0 vs OpenID Connect

### OAuth 2.0

OAuth is mainly a delegated access protocol. It answers:

> May application X obtain a token to call service Y for user Z?

### OpenID Connect, OIDC

OIDC is an identity layer on top of OAuth. It answers:

> Who signed in?

OIDC adds an **ID token** containing signed claims such as:

| Claim | Meaning |
| --- | --- |
| `iss` | Which identity provider issued the token |
| `sub` | Stable subject identifier for this person |
| `aud` | Which application the token was issued for |
| `exp` | When the token expires |
| `email` | Optional email claim |
| `name` | Optional display name claim |

ResumeIQ uses `(iss, sub)` as the durable identity key. Email is useful for UI,
but can change and should not be the primary authorization identity.

## 5. The Authorization Code Flow

ResumeIQ uses the secure server-side OAuth/OIDC pattern called the
**authorization code flow**.

```mermaid
sequenceDiagram
    participant B as Browser
    participant R as ResumeIQ API
    participant E as Entra External ID
    participant DB as PostgreSQL

    B->>R: GET /api/auth/login
    R->>DB: Store encrypted short-lived login transaction
    R->>B: Redirect to Entra
    B->>E: User signs in with email or Google
    E->>B: Redirect with short-lived code and state
    B->>R: GET /api/auth/callback?code=...&state=...
    R->>DB: Validate and consume transaction
    R->>E: Exchange code server-to-server
    E->>R: Verified ID token claims
    R->>DB: Create/update user and session digest
    R->>B: Set secure cookies, redirect to safe local path
```

The browser never receives the Entra client secret. ResumeIQ also does not keep
Entra refresh tokens for its product features; it issues its own application
session after identity verification.

## 6. Why State, Nonce, and PKCE Exist

These are security controls for different attacks.

| Control | Stops | ResumeIQ implementation |
| --- | --- | --- |
| `state` | Login CSRF: an attacker injects their own callback into your browser | Random state is hashed in PostgreSQL and matched at callback. |
| `nonce` | ID-token replay or token mix-up | MSAL carries and validates it in the stored flow. |
| PKCE | An intercepted authorization code being redeemed by someone else | MSAL creates a verifier/challenge pair and redeems the code with the verifier. |
| Short expiry | Old callback replays | Login transactions expire after 10 minutes and are single-use. |
| Safe return path | Open redirect to an attacker site | Only relative paths such as `/reports` are accepted. |

The code lives in [backend/app/services/oidc.py](../backend/app/services/oidc.py).

## 7. What MSAL Does

**MSAL** means Microsoft Authentication Library. It is the official Microsoft
library that knows the protocol details for Entra.

ResumeIQ uses `ConfidentialClientApplication` because the FastAPI backend is a
confidential server application. It has a client secret stored in Key Vault.

MSAL creates the authorization URL and holds protocol values such as PKCE and
nonce. ResumeIQ encrypts that short-lived MSAL flow before storing it in
PostgreSQL, then restores it once during the callback.

We use a fake MSAL client in tests, so normal tests do not call a real tenant or
need a real customer account.

## 8. Sessions: Why ResumeIQ Does Not Put Tokens in Local Storage

After Entra identifies a customer, ResumeIQ creates its own opaque session.

The words **cookie** and **session** are related, but they are not the same
thing.

| Term | Meaning in ResumeIQ |
| --- | --- |
| Cookie | A small value the browser stores for a particular website and sends automatically with later requests. |
| Session | The server-side database record that says which user a currently valid random value represents. |
| Session cookie | The browser cookie containing the random session value. It is a temporary credential, not the user's password or Entra token. |
| Local storage | Browser storage that JavaScript can read directly. It cannot be made `HttpOnly`. |

```mermaid
flowchart LR
    BrowserCookie[Random session cookie] --> API[FastAPI]
    API --> Hash[SHA-256 digest]
    Hash --> SessionRow[(auth_sessions)]
    SessionRow --> UserRow[(users)]

    classDef browser fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef server fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef database fill:#fce7f3,stroke:#db2777,color:#831843
    class BrowserCookie browser
    class API,Hash server
    class SessionRow,UserRow database
```

### The Normal Session Lifecycle

```mermaid
sequenceDiagram
     participant B as Browser
     participant A as ResumeIQ API
     participant D as PostgreSQL

     B->>A: Entra callback completes successfully
     A->>A: Generate random session token T and CSRF token
     A->>D: Store SHA-256(T), user ID, expiry, and revocation state
     A->>B: Set-Cookie: resumeiq_session=T
     B->>A: Later request with resumeiq_session=T
     A->>A: Calculate SHA-256(T)
     A->>D: Find a matching active, unrevoked session
     D->>A: Session belongs to a ResumeIQ user
     A->>B: Return only that user's permitted data
```

The exact sequence is:

1. Entra proves the candidate's identity through OIDC.
2. ResumeIQ creates a new random `session_token` and a separate random CSRF
    token in `issue_session()`.
3. ResumeIQ stores the token digests, user ID, issue time, expiry time, and
    revocation state in `auth_sessions`.
4. The callback sends the raw values once in `Set-Cookie` response headers.
5. On later requests, the browser automatically sends the session cookie to
    ResumeIQ. The API hashes the presented value and looks up an active session.
6. The API obtains the internal user ID from the database session record. It
    never trusts a browser-supplied user ID.

The session cookie contains a random value created with
`secrets.token_urlsafe(32)`. It begins with 32 random bytes, which means it has
256 bits of entropy:

$$
32 \text{ bytes} \times 8 \text{ bits per byte} = 256 \text{ bits}
$$

$$
2^{256} \text{ possible values}
$$

The URL-safe string is usually about 43 characters long. The database stores
only its SHA-256 digest, not that raw string.

### Why Store a Digest Instead of the Raw Cookie?

Let `T` be the raw cookie value held by the browser, and let `H` be the value
held by PostgreSQL:

```text
T = random session token in the browser
H = SHA-256(T) in PostgreSQL
```

When a request arrives, ResumeIQ calculates `SHA-256(T)` and compares it with
the stored `H`. A database attacker who sees only `H` cannot use it as a cookie:

```text
Sending H as a cookie makes the server calculate SHA-256(H), not H.
```

Recovering `T` from its SHA-256 digest would mean guessing one of roughly
$2^{256}$ cryptographically random values, which is computationally infeasible.
This is why a database disclosure does not directly become a session replay
incident.

### Can a Copied Cookie Be Used in Another Browser?

**Yes, if someone obtains the raw, unexpired `resumeiq_session` cookie.** They
can replay it from another browser or device that sends it to the ResumeIQ site.
The server sees a valid bearer credential and cannot tell whether it came from
the original browser or a copied browser.

This is called **session hijacking**. It is an important limitation of all normal
bearer-cookie sessions, not a flaw unique to ResumeIQ.

| What an attacker obtains | Can they impersonate the user? | Why |
| --- | --- | --- |
| A PostgreSQL digest `SHA-256(T)` | No | The digest is not the raw browser credential. |
| The raw `resumeiq_session=T` cookie | Yes, temporarily | The raw cookie is a bearer credential. |
| The raw session cookie and CSRF token | Yes, including protected writes | They possess both required values. |
| Only the raw session cookie | They can make authenticated reads; protected writes are more difficult | They do not know the separate CSRF token. |

The browser normally stores cookies in its protected cookie jar; a user does not
have to save one manually. The concern is unauthorized copying through malware,
a harmful browser extension, a stolen unlocked device, an insecure backup, or a
serious application/browser compromise.

### How ResumeIQ Reduces the Risk

ResumeIQ cannot make a stolen raw bearer token harmless, but it makes theft
harder and limits the time or scope of a replay.

| Control | What it protects | Important limit |
| --- | --- | --- |
| `HttpOnly` session cookie | JavaScript cannot read `resumeiq_session` through `document.cookie`. This reduces common XSS token theft. | Malicious same-site JavaScript may still try to make requests as the user. Malware and extensions can bypass this browser-level control. |
| `Secure` cookie in production | Browsers send the cookie only over HTTPS. | It does not protect a compromised device. |
| Host-only default | No `Domain` attribute is set, so the cookie is limited to the exact host that set it. | A copy can still be replayed against that exact host. |
| `SameSite=Lax` | Reduces automatic cross-site cookie submission. | It does not stop direct cookie theft or replay. |
| Separate CSRF token and trusted `Origin` check | Stops a different website from forging ordinary authenticated writes. | It does not stop an attacker who has both values or can execute code on ResumeIQ's origin. |
| Server-side expiry | Each lookup requires `expires_at` to be in the future. | A stolen cookie works until it expires or is revoked. |
| Server-side revocation | Logout sets `revoked_at`, invalidating every copy of that session cookie. | The server must learn about the compromise or the user must log out. |

The main session cookie is `HttpOnly`; the separate `resumeiq_csrf` cookie is
intentionally JavaScript-readable so ResumeIQ's frontend can send its value in
the `X-CSRF-Token` header for writes. The CSRF token is not a login credential.

### What Logout Actually Does

Deleting a cookie only from the current browser is not sufficient. A copied
cookie in another browser would still exist. ResumeIQ logout does two things:

1. It tells the current browser to delete its authentication cookies.
2. It sets `revoked_at` on the server-side `auth_sessions` record.

Every later request must match a session digest where `revoked_at` is empty and
`expires_at` is still in the future. Therefore, a copied cookie stops working
after the legitimate user logs out.

### ResumeIQ's Current Lifetime Policy

`AUTH_SESSION_TTL_HOURS` defaults to 168 hours, or seven days. Because the
cookie has `Max-Age`, it can survive a browser restart until its expiry; the term
"session cookie" here means an application-session identifier, not necessarily a
cookie erased when the browser closes.

`auth_sessions` has a `last_used_at` field for future audit and idle-timeout
work. The current `get_active_session()` lookup does not update that field, so
the implemented policy is a fixed seven-day expiry from issue time, not yet an
"expire after 30 minutes of inactivity" policy.

### Why Cookies Instead of Local Storage?

An application using `localStorage` must let JavaScript read the token before it
can attach it to requests. Any XSS bug that runs JavaScript on the ResumeIQ
origin can then read and export that token. `HttpOnly` cookies give the browser
the responsibility to attach the session value, while preventing normal
JavaScript access to the main credential.

This is not a claim that cookies solve every security problem. Strong follow-up
controls for a production account system include session lists, "sign out all
devices", short idle timeouts, token rotation after sensitive actions,
reauthentication for high-risk changes, Entra MFA, and never logging cookie
headers or putting tokens into URLs.

Finally, a valid session only proves **who** made a request. It does not prove
that person may read every report. Report routes must separately enforce
ownership:

$$
	ext{Authentication} \ne \text{Authorization}
$$

Relevant code:

- [backend/app/services/auth_sessions.py](../backend/app/services/auth_sessions.py)
- [backend/app/auth.py](../backend/app/auth.py)
- [backend/app/api/routes_auth.py](../backend/app/api/routes_auth.py)
- [backend/app/models/auth_session.py](../backend/app/models/auth_session.py)
- [backend/app/config.py](../backend/app/config.py)

## 9. Hashing vs Encryption

These terms are often confused.

| Technique | Can it be reversed? | ResumeIQ use |
| --- | --- | --- |
| Hashing | No | Session token digests and share-token digests. We only need to compare a presented value. |
| Encryption | Yes, with a key | The short-lived MSAL flow. We must recover its PKCE verifier later to exchange the authorization code. |

ResumeIQ uses SHA-256 for one-way comparison and Fernet symmetric encryption for
the recoverable OIDC transaction.

## 10. Cookies, SameSite, and CSRF

Browsers send cookies automatically. That is convenient, but another website
could try to make a logged-in browser submit a request to ResumeIQ.

ResumeIQ uses several layers:

| Control | Why it helps |
| --- | --- |
| `HttpOnly` session cookie | JavaScript cannot read the main session value. |
| `Secure` in production | Cookie travels only over HTTPS. |
| `SameSite=Lax` | Reduces unwanted cross-site cookie sending. |
| `Origin` allow-list | Rejects writes from unexpected browser origins. |
| CSRF token header | A different site cannot read the token and attach it to a forged write. |

Important: CORS and CSRF are not the same. CORS mostly controls whether browser
JavaScript can read a cross-origin response. CSRF protects against a browser
automatically sending an authenticated cookie with a forged write.

## 11. Database Model

The authentication migration adds these records:

```mermaid
erDiagram
    USERS ||--o{ AUTH_SESSIONS : owns
    USERS ||--o{ ANALYSES : owns
    ANALYSES ||--o{ REPORT_SHARE_LINKS : exposes
    AUTH_LOGIN_TRANSACTIONS }o--|| USERS : becomes_after_callback
```

| Table | Purpose |
| --- | --- |
| `users` | Maps a verified `(issuer, subject)` identity to ResumeIQ's internal user ID. |
| `auth_sessions` | Stores session and CSRF digests, expiry, last use, and revocation. |
| `auth_login_transactions` | Stores an encrypted one-time OIDC flow until callback. |
| `analyses.user_id` | Makes a persisted report belong to exactly one user. |
| `report_share_links` | Stores only hashes of independent expiring/revocable sharing capabilities. |

The migrations are:

1. `20260718_0002_add_auth_ownership_foundation`
2. `20260718_0003_encrypt_oidc_flow`

The second migration corrects an early transient login-transaction shape so
existing local SQLite databases safely reach the encrypted-flow model.

## 12. PostgreSQL vs SQLite Tradeoffs

| Concern | SQLite | PostgreSQL |
| --- | --- | --- |
| Local development | Excellent: one file, zero setup | Requires a service/container |
| Container App durability | Poor: container disk disappears with revisions | Good: lives outside the container |
| Concurrent users/writes | Limited | Designed for concurrent transactions |
| Foreign keys and sessions | Fine locally | Correct production source of truth |
| Multiple app replicas | Unsafe as a shared file model | Supported with pooled connections |

ResumeIQ uses SQLite locally and PostgreSQL in production. Both now use Alembic
migrations. PostgreSQL uses an advisory lock so two new Container App replicas
cannot run the same migration at once.

## 13. Guest Review vs Saved Account Report

```mermaid
flowchart LR
    G[Guest analyze] --> AI[Run analysis]
    AI --> T[Return transient result]
    T --> R[Browser /review route]
    R --> X[No DB row, no report ID, no share link]

    S[Signed-in analyze] --> AI2[Run analysis]
    AI2 --> P[Persist owned report]
    P --> H[Private history]
    P --> L[Optional share token]

    classDef guest fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef member fill:#dcfce7,stroke:#16a34a,color:#14532d
    class G,AI,T,R,X guest
    class S,AI2,P,H,L member
```

This is both a privacy strategy and a product strategy. Guests get value before
signing up. Accounts earn their value through persistence, safe sharing, resume
editing, downloads, and later referral workflows.

## 14. Sharing Is a Capability, Not a Report ID

The old model treated `/report/:id` as an unlisted share link. The new model
uses a separate random token:

```text
/share/<random-token>
```

Only the token's hash is stored. The owner can revoke it. The token has an
expiry. A report ID alone never authorizes external viewing after the private
cutover.

This is called a capability URL: possession of the unique token grants a narrow,
time-limited read capability. It is safer because it can be revoked separately
from the report itself.

## 15. Resume Truthfulness Strategy

The next priority, [issue #5](https://github.com/R-Aswathama/resumeIq/issues/5),
uses accounts to provide resume editing and downloads.

The system must treat AI suggestions as proposals, not facts:

1. Extract a structured resume.
2. Produce suggested changes tied to the job description.
3. Label each change as source-grounded or requiring user evidence.
4. Let the candidate accept, reject, edit, or add evidence.
5. Generate preview/PDF/DOCX only from approved structured content.

The model never invents skills, employers, projects, dates, metrics, degrees, or
certifications. The candidate's confirmed facts are the source of truth.

## 16. Infrastructure as Code

**Bicep** is the readable Azure IaC source. **ARM JSON** is the compiled form
Azure Resource Manager deploys.

```mermaid
flowchart LR
    Bicep[infra/app.bicep] --> Build[build-app-arm-template.sh]
    Build --> ARM[infra/arm/resumeiq-app.json]
    Params[Non-secret parameter file] --> ARM
    KeyVault[Secrets typed directly into Key Vault] --> ARM
    ARM --> ACA[Azure Container App]

    classDef source fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef secure fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef deployment fill:#fce7f3,stroke:#db2777,color:#831843
    class Bicep,Build,Params source
    class KeyVault secure
    class ARM,ACA deployment
```

The auth module grants the Container App identity access only to:

- `auth-client-secret`
- `auth-transaction-encryption-key`

It does not grant broad read access to every Key Vault secret.

## 17. Why Some Setup Is Manual

ARM manages Azure subscription/resource-group resources. A customer tenant,
Google consent configuration, and Entra user flow are identity-provider admin
operations. They may be automated later with Microsoft Graph, but that would
need high directory permissions and careful secret/provider lifecycle handling.

For a first secure release, the correct split is:

1. Configure customer identity manually in Entra and Google.
2. Put only the two ResumeIQ application secrets into Key Vault.
3. Use Bicep/ARM for the Container App configuration and narrow RBAC.
4. Deploy in `observe` mode.
5. Test with synthetic users/data.
6. Explicitly approve the private-data enforcement cutover.

## 18. What Is Implemented vs Live

| State | Meaning |
| --- | --- |
| Implemented in `feat/auth-private-reports` | Schema, sessions, OIDC flow, sharing, deletion, guest transient review, frontend, and IaC foundation are coded and tested. |
| Disabled in production | `AUTH_ENFORCEMENT_MODE=disabled`; no customer sign-in is live yet. |
| Blocked on manual setup | Customer tenant, user flow, Google/email provider, app registration, and two Key Vault secrets. |
| Next product task | Signed-in truthful resume editor and downloadable PDF/DOCX in issue #5. |

## 19. What to Remember

1. Authentication proves identity; authorization protects data.
2. The report ID is an identifier, not permission.
3. Do not put secrets or long-lived user tokens in the browser.
4. Hash values you only need to compare; encrypt values you must recover.
5. Use the database for durable security state: users, sessions, ownership, and
   share links.
6. Guests should get value; accounts should unlock durable, private work.
7. Activate identity in `observe` mode first, then enforce after proof and a
   clear data-cutover decision.