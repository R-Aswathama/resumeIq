# ResumeIQ Auth Debugging Learnings

This document captures what we learned while debugging ResumeIQ authentication
and signed-in analysis failures in the Azure test environment. It is written as
a learning record for future debugging, not as a full deployment guide.

For the broader auth design, see
[Authentication Foundation Explained](authentication-foundation-explained.md).
For tenant and app-registration setup, see
[Entra External ID activation guide](entra-external-id-activation.md).

## 1. What Broke

We hit multiple failures that looked related from the browser, but were caused
by different layers of the system.

### Observed symptoms

1. Sign-in completed in the Entra UI, but ResumeIQ redirected back to
   `/login?auth_error=sign-in-failed`.
2. Later, sign-in started working, but signed-in `POST /api/analyze` returned
   `403 Forbidden` with `Invalid request origin.`
3. The browser made it look like one auth issue, but the root causes changed as
   each layer was fixed.

## 2. The Root Causes

There were four distinct root causes.

### Root cause 1: invalid Entra client secret

The backend uses MSAL and a confidential-client secret to exchange the OIDC
authorization code for tokens.

The stored `auth-client-secret` value was invalid. Because of that:

1. `/api/auth/login` worked.
2. Entra redirected back to `/api/auth/callback` correctly.
3. The backend failed during the code-to-token exchange.
4. No verified `id_token_claims` were returned.
5. ResumeIQ surfaced the safe failure reason `identity_token`.

The decisive proof was a direct token-endpoint probe returning:

```text
AADSTS7000215: Invalid client secret provided.
```

### Root cause 2: Key Vault secret updated, but running Container App still used the old resolved secret

Fixing the secret in Key Vault was necessary, but not sufficient.

The running Container App revision had already resolved the older Key Vault
secret value. Updating the Key Vault secret version did not immediately change
the secret used by that already-running revision.

So the sequence was:

1. Key Vault secret value was corrected.
2. Direct token probe succeeded outside the app.
3. ResumeIQ still failed sign-in.
4. The active revision was still using the older resolved secret.
5. A fresh revision had to be created before the app started using the new
   secret value.

**Important operational learning:** with Key Vault-backed Container Apps
secrets, updating Key Vault alone may not refresh the running revision.

### Root cause 3: signed-in analyze requests started hitting CSRF protection

Guest analyze works without account state. Signed-in analyze is stricter.

Once login started working, `POST /api/analyze` began running through CSRF and
origin validation. That is correct behavior: authenticated state-changing or
stateful POSTs must verify same-origin intent.

The route behavior was:

1. guest analyze: transient, no DB write, no CSRF check
2. signed-in analyze: persistent DB write, CSRF/origin check required

That meant a second class of bug only became visible after auth started working.

### Root cause 4: origin validation was too strict for Azure Container Apps proxying

The backend originally trusted a static allowlist of origins, for example:

1. local dev
2. custom production domains

The test app host was not in that static list, so signed-in `POST /api/analyze`
returned:

```text
403 Forbidden
Invalid request origin.
```

Then we fixed same-origin checks for the served host, but a final subtle issue
remained:

1. the browser origin was `https://resumeiq-test-app...`
2. behind Azure Container Apps, the backend could still see the request as
   internal `http` unless forwarded headers were respected
3. so `https://...` from the browser still did not match the backend-computed
   origin

The final fix was to validate same-origin using forwarded host/proto information
so the backend compares against the public origin the browser actually used.

## 3. What Is CSRF?

**CSRF** means **Cross-Site Request Forgery**.

In plain English:

1. your browser is already signed in to a site
2. a malicious site tricks your browser into sending a request to that signed-in
   site
3. if the target site trusts the browser automatically, the malicious site can
   make unwanted actions happen as you

Example:

1. you are signed in to ResumeIQ
2. you visit an attacker-controlled page
3. that page silently submits a form or request to ResumeIQ
4. ResumeIQ must detect that the request did not come from its own UI

### How ResumeIQ defends against CSRF

ResumeIQ uses two checks together:

1. an `Origin` check
2. a CSRF token check

The browser receives:

1. an opaque session cookie
2. a separate CSRF token cookie that the frontend reads and sends back in the
   `X-CSRF-Token` header

The backend then verifies:

1. the request came from the same trusted origin
2. the token matches the active session

That prevents a third-party site from replaying the signed-in browser state.

## 4. Why This Was Not a Model Access Problem

At one point it was tempting to suspect Azure OpenAI access.

That was the wrong layer.

Why:

1. the failing analyze requests returned `403 Invalid request origin`
2. that rejection happens before model execution
3. the request never reached the analysis pipeline or Azure OpenAI call

If model access had been the problem, we would have expected later-stage errors
such as:

1. `429` rate limit
2. `502` analysis/provider failure
3. provider-specific response details

Instead, the backend rejected the request at the auth/CSRF boundary.

## 5. The Debugging Strategy That Worked

The important lesson is that we did not guess from the browser alone.
We correlated each attempt across three layers.

### Layer 1: browser/network trace

We watched:

1. `/api/auth/login`
2. `/api/auth/callback`
3. `/api/auth/me`
4. `/api/analyze`

This told us whether the failure happened:

1. before redirect
2. during callback
3. after sign-in when resolving the session
4. later during authenticated API use

### Layer 2: database state

We checked:

1. `auth_login_transactions`
2. `users`
3. `auth_sessions`

Those tables told us exactly how far the auth flow had progressed.

Examples:

1. transaction created, but `consumed_at` null: callback not successfully
   completed
2. no `users` and no `auth_sessions`: no successful application session issued
3. user row plus session row: auth succeeded

### Layer 3: Azure runtime state

We checked:

1. Key Vault secret versions and timestamps
2. active Container App revision image and creation time
3. whether a newer revision had actually become healthy

This was critical because application behavior can lag behind a Key Vault change
when the running revision still uses the older resolved secret.

## 6. The Fixes We Shipped

### Fix 1: safer login diagnostics

We improved the auth flow so failures surfaced safe reason codes rather than a
generic browser failure page.

Examples:

1. `identity_token`
2. `state`
3. `transaction`
4. `browser_binding_missing`

This turned vague failures into useful routing signals.

### Fix 2: better OIDC token-exchange diagnostics

We added safe token-exchange error reporting so MSAL/Entra failures can be
categorized without logging sensitive authorization codes.

### Fix 3: secret-refresh runbook

We documented the operational rule that Key Vault-backed secret changes may need
an explicit new Container App revision before the app starts using them.

### Fix 4: same-origin CSRF support for the served host

We taught CSRF validation to allow requests from the app's own current host,
not only a static allowlist.

### Fix 5: proxy-aware origin validation

We updated the CSRF origin check to respect forwarded host and protocol headers
so the public HTTPS origin used by the browser matches the backend's notion of
the request origin behind Azure Container Apps.

### Fix 6: integration regression coverage

We added tests that specifically cover:

1. same-origin signed-in behavior on the test app host
2. forwarded HTTPS proxy behavior
3. authenticated analyze behavior behind the proxied host

## 7. The Final Mental Model

Think of the full flow in stages:

```mermaid
flowchart TD
    A[Browser clicks Sign in] --> B[ResumeIQ creates login transaction]
    B --> C[Entra login UI]
    C --> D[Callback returns code and state]
    D --> E[Backend exchanges code for tokens]
    E --> F[ResumeIQ creates user and session]
    F --> G[Signed-in browser calls /api/analyze]
    G --> H[Origin and CSRF checks pass]
    H --> I[Analysis pipeline runs]
    I --> J[Report persisted and returned]
```

Each stage can fail for a completely different reason.

That is why "login failed" and "signed-in analyze failed" should be debugged as
separate boundaries.

## 8. Repeatable Debugging Checklist

When auth or signed-in API calls fail again, use this order.

### A. For sign-in failures

1. inspect browser network for `/api/auth/login`, `/api/auth/callback`, and
   `/api/auth/me`
2. check whether `auth_reason` appears in the redirect URL
3. query `auth_login_transactions`, `users`, and `auth_sessions`
4. test the Entra token endpoint with the exact stored client secret
5. compare Key Vault secret version time with active revision creation time
6. if the secret changed recently, force a fresh revision

### B. For signed-in POST failures

1. inspect the network status code and response body
2. if `403 Invalid request origin`, inspect CSRF/origin validation first
3. verify whether the app is behind a proxy and whether forwarded headers are
   being used
4. verify the frontend sends `X-CSRF-Token`
5. verify the request is reaching the latest deployed revision
6. only investigate model access after auth/origin checks pass

## 9. Short Answers To Remember

### Why did login fail originally?

Because the Entra client secret was wrong, so token exchange failed.

### Why did login keep failing even after Key Vault was updated?

Because the running Container App revision was still using the previously
resolved secret value.

### Why did analyze fail after login started working?

Because signed-in analyze enables CSRF/origin protection and the test app origin
was not being validated correctly behind the proxy.

### Was Azure OpenAI the problem?

No. The `403 Invalid request origin` response happened before model execution.

## 10. Practical Commands We Used

### Check whether the current client secret is valid

```bash
CLIENT_ID="<client-id>"
CLIENT_SECRET="$(az keyvault secret show --vault-name <kv> --name auth-client-secret --query value -o tsv)"
TOKEN_ENDPOINT="https://<tenant>.ciamlogin.com/<tenant-id>/oauth2/v2.0/token"

curl -s -X POST "$TOKEN_ENDPOINT" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "client_id=$CLIENT_ID" \
  --data-urlencode "client_secret=$CLIENT_SECRET" \
  --data-urlencode "grant_type=client_credentials" \
  --data-urlencode "scope=https://graph.microsoft.com/.default"
```

### Compare Key Vault secret time against active revision time

```bash
az keyvault secret show --vault-name <kv> --name auth-client-secret \
  --query "{updated:attributes.updated,id:id}" -o json

az containerapp revision list --resource-group <rg> --name <app> \
  --query "[].{name:name,active:properties.active,created:properties.createdTime,image:properties.template.containers[0].image}" -o table
```

### Force a fresh revision so the app re-resolves the latest secret values

```bash
az containerapp update --resource-group <rg> --name <app> \
  --set-env-vars FORCE_RESTART_TS=$(date +%s)
```

## 11. Bottom Line

The biggest lesson from this incident is simple:

1. authentication issues are often multi-layer failures
2. fixing the identity provider is not always enough if the runtime has cached
   old secret material
3. once auth succeeds, signed-in POST routes can reveal a second class of bugs
   in CSRF/origin validation
4. behind Azure Container Apps, forwarded host/protocol behavior matters for
   security checks

Treat each boundary separately, verify it with browser + database + Azure state,
and do not jump to the model layer until request security checks are green.