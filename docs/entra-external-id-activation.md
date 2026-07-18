# Entra External ID Activation Guide

This guide activates the ResumeIQ account foundation already present in the
repository. It deliberately separates identity-plane work from Azure resource
deployment work.

> Do not enable `AUTH_ENFORCEMENT_MODE=required` until `observe` mode has been
> verified with synthetic accounts. Guest resume-vs-JD reviews remain free and
> transient in every mode; required mode protects saved reports, sharing,
> editing, downloads, and account data.

## What Can Be Automated

| Part | Approach | Why |
| --- | --- | --- |
| Customer tenant creation | Manual Entra admin action | A customer tenant is directory-level identity infrastructure, not an Azure subscription resource. |
| Email/Google sign-in flow | Manual Entra and Google admin action | It needs consent, branding, external credentials, and provider callbacks. |
| Entra app registration | Portal first; Graph automation later if justified | The current Bicep schema provider does not expose `Microsoft.Graph/applications`, so normal ARM/Bicep cannot reliably manage it here. |
| Entra client secret | Manual creation, direct Key Vault upload | It is shown once by Entra and must never enter Git, a parameter file, or chat. |
| Flow encryption key | Generate locally, direct Key Vault upload | This is secret material and must not be an ARM parameter value. |
| Container App auth config | Bicep/ARM | The repository already has optional settings, Key Vault references, and secret-level RBAC. |

The Bicep source remains authoritative. Build the reusable ARM artifact with:

```bash
./infra/build-app-arm-template.sh
```

This generates `infra/arm/resumeiq-app.json`. Copy the non-secret example file
before using it:

```bash
cp infra/parameters/resumeiq-production-auth.parameters.example.json \
  "$TMPDIR/resumeiq-production-auth.parameters.json"
```

Replace the three `REPLACE_...` values in the copied file. Never deploy the
example file unchanged and never put the client secret or Fernet key in it.

## Before You Start

The currently signed-in Azure identity is a guest in the existing workforce
tenant. Subscription `Owner` access does not automatically allow customer tenant
creation, app registration, or Google federation setup.

For the customer tenant, use a Global Administrator or an administrator who can
manage app registrations, external identity providers, and user flows. For the
Azure-side commands, you need access to the existing production Key Vault and
Container App deployment resources.

## Step 1: Create or Select a Customer Tenant

1. Open [Microsoft Entra admin center](https://entra.microsoft.com/).
2. Under External ID, create a **customer tenant**, or select an existing
   customer tenant owned by ResumeIQ.
3. Switch your Entra portal directory to that customer tenant.
4. Record the tenant ID and customer tenant domain in a private operator note.

Do not confuse this with the Azure resource group. The tenant authenticates
people; the resource group owns the Container App, Key Vault, and database.

## Step 2: Configure Customer Sign-In

Create a **sign up and sign in** user flow in the customer tenant.

1. Enable email one-time passcode or the tenant's passwordless email method.
2. Add Google as an identity provider.
3. Configure the flow to return `sub`, `iss`, email when available, and a
   display name.
4. Keep requested data minimal. ResumeIQ does not need contacts, calendar,
   directory, or storage permissions.

### Google Provider Setup

1. In Google Cloud Console, create or select a project and configure its OAuth
   consent screen.
2. Create a web OAuth client.
3. In Entra's Google provider screen, copy the **exact federation redirect URI
   shown by Entra** into Google Cloud. This is not necessarily the ResumeIQ
   callback URL.
4. Copy the Google client ID and client secret into Entra's Google identity
   provider configuration.

The Google secret belongs to Entra's provider relationship. It is not a ResumeIQ
application secret and should not be added to the ResumeIQ Key Vault.

## Step 3: Register ResumeIQ Web

In the customer tenant:

1. Open **App registrations** and create `ResumeIQ Web`.
2. Add the Web redirect URIs exactly:

   ```text
   https://tryresumeiq.com/api/auth/callback
   http://localhost:5173/api/auth/callback
   http://localhost:8000/api/auth/callback
   ```

3. Add `https://tryresumeiq.com/` as a post-logout redirect URI if that field
   is available.
4. Associate the app registration with the sign-up/sign-in user flow.
5. Create a confidential-client secret. Copy its value immediately; Entra shows
   it only once.
6. Open the user flow's OpenID Connect discovery document and record:

   - `issuer` -> `AUTH_EXPECTED_ISSUER`
   - MSAL-compatible authority base -> `AUTH_AUTHORITY`
   - Application/client ID -> `AUTH_CLIENT_ID`

The configured authority must resolve the discovery document whose `issuer`
exactly matches `AUTH_EXPECTED_ISSUER`. Do not derive the issuer from a display
name or guess the customer tenant URL.

## Step 4: Put Only App Secrets in Key Vault

Use the existing production Key Vault:

```bash
VAULT_NAME=resumeiq-prod-kv-rs
```

Type the Entra client secret directly in your own terminal when prompted. The
secret does not pass through the source repository or this chat.

```bash
read -r -s "AUTH_CLIENT_SECRET?Paste the Entra client secret: "
printf '\n'

AUTH_FLOW_KEY="$($PWD/backend/.venv/bin/python - <<'PY'
from cryptography.fernet import Fernet
print(Fernet.generate_key().decode())
PY
)"

az keyvault secret set \
  --vault-name "$VAULT_NAME" \
  --name auth-client-secret \
  --value "$AUTH_CLIENT_SECRET" \
  --query id -o tsv

az keyvault secret set \
  --vault-name "$VAULT_NAME" \
  --name auth-transaction-encryption-key \
  --value "$AUTH_FLOW_KEY" \
  --query id -o tsv

unset AUTH_CLIENT_SECRET AUTH_FLOW_KEY
```

The two versionless secret URLs are not secret values and should be used by the
Container App configuration:

```text
https://resumeiq-prod-kv-rs.vault.azure.net/secrets/auth-client-secret
https://resumeiq-prod-kv-rs.vault.azure.net/secrets/auth-transaction-encryption-key
```

## Step 5: Preview the Azure Change

Generate ARM, populate the copied non-secret parameter file, then run a preview:

```bash
./infra/build-app-arm-template.sh

az deployment group what-if \
  --resource-group resumeiq-rg \
  --template-file infra/arm/resumeiq-app.json \
  --parameters @"$TMPDIR/resumeiq-production-auth.parameters.json" \
  --result-format ResourceIdOnly
```

Expected changes include Container App secret references plus two secret-scoped
`Key Vault Secrets User` role assignments. It must not create a database, output
secret values, or activate `required` mode.

## Step 6: Deploy Observe Mode

The existing deployment script preserves database settings and rebinds custom
domains after a full Bicep deployment. Pass all hosted-authentication values
together:

```bash
AUTH_ENFORCEMENT_MODE=observe \
AUTH_AUTHORITY='PASTE_AUTHORITY' \
AUTH_EXPECTED_ISSUER='PASTE_EXACT_ISSUER' \
AUTH_CLIENT_ID='PASTE_CLIENT_ID' \
AUTH_REDIRECT_URI='https://tryresumeiq.com/api/auth/callback' \
AUTH_KEYVAULT_RESOURCE_GROUP=resumeiq-prod-data-rg \
AUTH_KEYVAULT_NAME=resumeiq-prod-kv-rs \
AUTH_CLIENT_SECRET_KEYVAULT_URL='https://resumeiq-prod-kv-rs.vault.azure.net/secrets/auth-client-secret' \
AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL='https://resumeiq-prod-kv-rs.vault.azure.net/secrets/auth-transaction-encryption-key' \
./infra/deploy-app.sh
```

The deployment script rejects incomplete configuration and rejects `required`
mode unless all Entra settings and both Key Vault secret URLs are present.

## Step 7: Verify Observe Mode

Use a synthetic test account and synthetic resume data.

1. `GET /api/auth/status` returns `sign_in_available: true` and
   `enforcement_mode: observe`.
2. Start login, complete email or Google sign-in, and verify `/api/auth/me`.
3. As a guest, run analysis and confirm `persisted: false`, no report ID, no
   history entry, and no share control.
4. As a signed-in user, run analysis and confirm `persisted: true`, a private
   history item, and no access for another user by report ID.
5. Create, open, revoke, then re-open a share token. The final request must be
   `404`.
6. Verify sign-out and account deletion with the synthetic account.
7. Verify `https://tryresumeiq.com` and `https://www.tryresumeiq.com` remain
   healthy and TLS-bound after the full deployment.

## Step 8: Private Data Enforcement

Do this only after observe-mode verification and a clear user announcement.

1. Run the one-time anonymous-report purge for records with
   `analyses.user_id IS NULL`; old bearer-style report IDs must be invalidated.
2. Redeploy with `AUTH_ENFORCEMENT_MODE=required` using the same configuration.
3. Repeat guest and signed-in acceptance tests. Guest analysis remains free and
   transient; only saved reports, history, sharing, editing, and downloads need
   an account.

## Rotation

When the Entra client secret is replaced, update only `auth-client-secret` in
Key Vault, roll a Container App revision, and verify sign-in. Do not casually
rotate the flow-encryption key: it invalidates in-flight sign-in transactions,
which is acceptable but should be planned.