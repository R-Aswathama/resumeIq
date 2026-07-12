# Connecting a Custom Domain to Your App — Explained for Beginners

This document explains **everything we did** to make `https://tryresumeiq.com` point to your
ResumeIQ app running on Azure. It's written for someone who has never touched DNS before.
Read it top to bottom once and you'll understand the whole picture.

---

## 1. The 30‑second summary

Your app runs on Azure at a long, ugly address:

```
resumeiq-app-cglvcn.agreeablesky-ef13cc27.eastus.azurecontainerapps.io
```

You bought a short, memorable name — `tryresumeiq.com` — and we "wired it up" so that when
someone types `tryresumeiq.com`, they land on your app, safely, over HTTPS (the padlock 🔒).

Doing that took **two separate jobs**:

1. **DNS** (done at GoDaddy) — tell the internet *where* `tryresumeiq.com` should point.
2. **Domain binding + certificate** (done at Azure) — tell your app to *accept* that name and
   give it a valid HTTPS certificate.

Both are required. DNS alone gets people to the door; the Azure side unlocks the door and puts
your name on it.

---

## 2. The cast of characters (who does what)

| Player | Real-world analogy | What it does for you |
|---|---|---|
| **Domain name** (`tryresumeiq.com`) | A business's easy-to-remember name | What people type/remember |
| **IP address** (`20.81.16.253`) | The actual street address (hard to remember) | Where the server physically is |
| **DNS** | The phone book / GPS | Translates the *name* → the *address* |
| **Registrar (GoDaddy)** | The company you rent the name from | Sells you the name + hosts its "address book" |
| **Nameservers** (`ns05.domaincontrol.com`) | The specific address book for your name | Hold your domain's DNS records |
| **DNS records** | Individual entries in the address book | Each one answers a specific question |
| **Azure Container Apps** | The building your shop is inside | Runs your actual app |
| **Ingress** | The building's front-desk / receptionist | Receives requests and routes them to your app |
| **TLS certificate** | A verified ID card | Enables the 🔒 padlock + encryption (HTTPS) |
| **Your browser** | The customer | Asks "where is this name?" then visits |

Key idea: **GoDaddy** is where the *name* lives. **Azure** is where the *app* lives. We had to
make changes in **both** places and connect them.

---

## 3. What happens when someone visits `tryresumeiq.com`

Here's the full journey of a single visit, step by step:

```mermaid
flowchart TD
    A["🧑 You type tryresumeiq.com"] --> B["🌐 Browser asks:<br/>what IP is this name?"]
    B --> C["📖 DNS Resolver<br/>(e.g. your ISP / 1.1.1.1)"]
    C -->|"looks up the A record"| D["🗂️ GoDaddy Nameservers<br/>(the address book for tryresumeiq.com)"]
    D -->|"answer: 20.81.16.253"| C
    C -->|"here's the IP"| B
    B -->|"connect to 20.81.16.253 over HTTPS<br/>(and say: I want tryresumeiq.com)"| E["🚪 Azure Container Apps Ingress"]
    E -->|"present the TLS certificate<br/>for tryresumeiq.com 🔒"| F["📜 Managed Certificate"]
    E -->|"route by hostname"| G["📦 Your ResumeIQ container"]
    G -->|"HTML / JSON response"| B
    B --> H["✅ Page loads with a padlock"]
```

Notice two things the ingress needs at the end:

- a **certificate** for `tryresumeiq.com` (so the padlock is valid), and
- knowledge that `tryresumeiq.com` belongs to your app (so it knows where to route).

Those two are exactly what the **Azure binding** step set up.

---

## 4. DNS records we added at GoDaddy — and *why* each one

A "DNS record" is one line in your domain's address book. Each **type** answers a different
question. Here are the four we used and the plain‑English reason for each.

### Record 1 — `A` record (the main one)

| Field | Value |
|---|---|
| **Type** | `A` |
| **Name** | `@`  (means "the bare domain", i.e. `tryresumeiq.com` itself) |
| **Value** | `20.81.16.253` |

- **What "A" means:** "**A**ddress." An A record maps a name directly to an **IPv4 address**.
- **Why:** This is the line that says *"tryresumeiq.com lives at `20.81.16.253`"* — the public
  IP of your Azure Container Apps environment. Without it, the name points nowhere.
- **What `@` means:** In DNS, `@` is shorthand for the **root / apex** of your domain — the name
  with nothing in front of it (`tryresumeiq.com`, not `something.tryresumeiq.com`).

### Record 2 — `TXT` record named `asuid` (proof of ownership)

| Field | Value |
|---|---|
| **Type** | `TXT` |
| **Name** | `asuid` |
| **Value** | `E1EBF4C47FAC2D3D5BB866F4B30109B5338DA47113D4B6E5D2F897A71C75BD2E` |

- **What "TXT" means:** A record that just holds **free‑form text**. Think of it as a public
  sticky note attached to your domain. Humans rarely read it; machines do.
- **Why:** Anyone can *type* a domain into Azure. To stop people claiming domains they don't own,
  Azure says: *"Prove you control the DNS. Put this exact secret code in a TXT record named
  `asuid`."* Only the real owner can edit DNS, so seeing the code = proof.
- **Where the code comes from:** It's your app's **Custom Domain Verification ID** (Azure
  generated it). Every custom hostname on this app uses the **same** ID.
- **The `asuid` name:** Azure specifically looks for a TXT record named `asuid` (for the apex) or
  `asuid.www` (for the `www` subdomain). The `asuid` prefix is just the label Azure agreed to check.

> 🐞 **The bug we hit:** the first time, this record didn't save (or the Name field was typed as
> the full `asuid.tryresumeiq.com`, which GoDaddy turned into
> `asuid.tryresumeiq.com.tryresumeiq.com`). In GoDaddy you type **only** `asuid` — it adds
> `.tryresumeiq.com` for you automatically.

### Record 3 — `CNAME` record named `www` (the www version)

| Field | Value |
|---|---|
| **Type** | `CNAME` |
| **Name** | `www` |
| **Value** | `resumeiq-app-cglvcn.agreeablesky-ef13cc27.eastus.azurecontainerapps.io` |

- **What "CNAME" means:** "**C**anonical **Name**" = an **alias**. Instead of giving an IP, it says
  *"this name is just another name for that other name — go look **that** up instead."*
- **Why:** So `www.tryresumeiq.com` also reaches your app. We pointed it at Azure's **app hostname**
  (the long `...azurecontainerapps.io` address) rather than an IP. Why the hostname and not the IP?
  Because if Azure ever changes the IP, the alias still follows automatically — it's more durable.
- **Apex vs subdomain rule (important):** You **cannot** use a CNAME for the bare/apex domain
  (`@`) — DNS rules forbid it. That's why the apex uses an **A record** (an IP) but `www` (a
  subdomain) can use a **CNAME** (an alias). This is the single most common source of confusion.

### Record 4 — `TXT` record named `asuid.www` (ownership proof for www)

| Field | Value |
|---|---|
| **Type** | `TXT` |
| **Name** | `asuid.www` |
| **Value** | `E1EBF4C47FAC2D3D5BB866F4B30109B5338DA47113D4B6E5D2F897A71C75BD2E` |

- **Why:** Same idea as Record 2, but ownership has to be proven **per hostname**. `www` is a
  different hostname than the apex, so it needs its **own** `asuid.www` proof. Same secret code.

### One more term: **TTL**

You saw "TTL: 1 Hour" on every record. **TTL = Time To Live** = how long other computers are
allowed to **remember (cache)** the answer before asking again. Lower TTL = changes take effect
faster, but slightly more lookups. 1 hour is a fine default.

---

## 5. Why DNS alone wasn't enough (the two-sided setup)

A lot of beginners set up DNS, see it "not work," and get stuck. Here's the mental model:

```mermaid
flowchart LR
    subgraph GD["🏷️ GoDaddy — where the NAME lives"]
      direction TB
      R1["A @ → 20.81.16.253<br/>(sends visitors to Azure)"]
      R2["TXT asuid → secret code<br/>(proves you own it)"]
      R3["CNAME www → app hostname"]
      R4["TXT asuid.www → secret code"]
    end
    subgraph AZ["☁️ Azure — where the APP lives"]
      direction TB
      H1["1. Hostname added<br/>(app agrees to answer to the name)"]
      H2["2. Managed TLS certificate<br/>(valid 🔒 padlock)"]
      APP["📦 ResumeIQ Container App"]
    end
    R2 -. "checked by" .-> H1
    R4 -. "checked by" .-> H1
    R1 == "traffic flows to" ==> APP
    R3 == "traffic flows to" ==> APP
    H1 --> H2 --> APP
```

- The **left box (GoDaddy)** answers *"where do I go?"* and *"who owns this?"*
- The **right box (Azure)** answers *"do I accept this name, and is it secure?"*

You need **both boxes** filled in. DNS sends the visitor to Azure's front door; the Azure binding
makes the front door recognize the name and show a valid padlock.

---

## 6. The Azure side: what those commands did

We ran three kinds of commands. Here's what each meant in plain English.

### a) Verify DNS had propagated (`dig`)

**Propagation** = the time it takes for a new DNS record to spread across the world's DNS caches.
We used the `dig` tool to check:

```bash
dig +short tryresumeiq.com A @1.1.1.1        # "what IP does Cloudflare's DNS see?"
dig +short asuid.tryresumeiq.com TXT @ns05.domaincontrol.com  # ask GoDaddy directly
```

- Asking a **public resolver** (`@1.1.1.1` = Cloudflare, `@8.8.8.8` = Google) shows what the
  *world* currently sees (can lag).
- Asking the **authoritative nameserver** (`@ns05.domaincontrol.com` = GoDaddy itself) shows the
  **source of truth** with no lag. That's how we proved the `asuid` record truly wasn't saved the
  first time — GoDaddy itself returned nothing.

### b) Add the hostname

```bash
az containerapp hostname add ... --hostname tryresumeiq.com
```

- **Meaning:** "Azure app, please **accept** requests for `tryresumeiq.com`." Azure first checks
  the `asuid` TXT record to confirm you own it. After this, the domain is *added* but shows
  `BindingType: Disabled` — accepted, but **no certificate yet** (so HTTPS won't be valid).

### c) Bind the certificate

```bash
az containerapp hostname bind ... --hostname tryresumeiq.com --validation-method HTTP
```

- **Meaning:** "Create a **free TLS certificate** for this name and attach it." Azure issues a
  managed certificate (can take a few minutes, up to ~20). When done, `BindingType` becomes
  `SniEnabled` — the padlock now works.

> We had to do **add then bind** (two steps). The one-shot `bind` failed with
> `RequireCustomHostnameInEnvironment` because a certificate can't be created for a hostname the
> app hasn't accepted yet. Add first, bind second.

### What is "validation-method"?

To issue the certificate, Azure must double‑check you still control the domain. It offers three
ways:

| Method | How it checks | We used it for |
|---|---|---|
| `HTTP` | Serves a secret token over http:// at your domain | the apex `tryresumeiq.com` |
| `CNAME` | Confirms your CNAME points at Azure's hostname | the `www` subdomain |
| `TXT` | Reads a TXT challenge record | (not used here) |

---

## 7. HTTPS / TLS certificate — what the padlock actually is

- **HTTP** = plain, unencrypted web traffic. Anyone in the middle can read it.
- **HTTPS** = HTTP + **TLS encryption**. The **S** is for **Secure**.
- A **TLS certificate** (often called an "SSL cert" out of habit) is a digitally‑signed file that
  proves *"this server really is tryresumeiq.com"* and enables the encryption. Browsers show a 🔒
  when the certificate is valid and trusted.
- **Managed certificate** = Azure **creates it, installs it, and auto‑renews it for free**. You
  never deal with buying, uploading, or renewing certs. Yours are valid ~6 months and renew
  automatically before expiry.
- **SNI** ("Server Name Indication") = the trick that lets one IP address / front door serve many
  different domains, each with its own certificate. When your browser connects, it whispers "I
  want `tryresumeiq.com`" and the ingress presents the matching certificate. That's why the
  binding type is called `SniEnabled`.

Your issued certificates:

| Hostname | Certificate subject | Valid |
|---|---|---|
| `tryresumeiq.com` | `CN=tryresumeiq.com` | Jul 12 2026 → Jan 12 2027 (auto‑renews) |
| `www.tryresumeiq.com` | `CN=www.tryresumeiq.com` | Jul 12 2026 → Jan 12 2027 (auto‑renews) |

---

## 8. Choosing one official URL (the `www` redirect)

Both names are configured and secure:

```
https://tryresumeiq.com
https://www.tryresumeiq.com
```

But the app now treats the **non-`www` name** as the official, or **canonical**, address. When a
visitor uses `www.tryresumeiq.com`, the backend sends a `308 Permanent Redirect` to the matching
path on `tryresumeiq.com`:

```mermaid
flowchart LR
    A["Visitor opens<br/>www.tryresumeiq.com/report/abc?source=linkedin"]
    --> B["Azure serves the valid www certificate 🔒"]
    --> C["ResumeIQ backend returns<br/>308 Permanent Redirect"]
    --> D["Browser opens<br/>tryresumeiq.com/report/abc?source=linkedin"]
```

- **Why do this?** It keeps analytics, search-engine indexing, copied links, and future cookies on
  one public address instead of splitting them between two names.
- **Why `308`?** It means "permanent redirect" and preserves the HTTP method and request body.
  That matters if an API request ever reaches the `www` hostname — a `POST /api/analyze` can safely
  redirect rather than being silently changed into a `GET`.
- **What does it preserve?** The path and query string. For example,
  `www.tryresumeiq.com/report/abc?source=linkedin` becomes
  `tryresumeiq.com/report/abc?source=linkedin`.
- **When is it active?** Only in production and only for the exact host
  `www.tryresumeiq.com`. Local development (`localhost`) and Azure's built-in hostname are not
  redirected.

---

## 9. ⚠️ One important gotcha for the future

Your app's infrastructure is defined in code (`infra/app.bicep`). That file **does not** currently
list the custom domains. Two consequences:

- ✅ **Normal deploys are safe.** Your CI/CD pipeline only swaps the app image
  (`az containerapp update --image ...`) — it does **not** touch domains or certs. Pushing code
  will **not** break `tryresumeiq.com`.
- ⚠️ **A *full* infrastructure redeploy would remove the binding.** If we ever re-run the whole
  Bicep template (for example, when adding the PostgreSQL database), Azure would reset the app's
  ingress to match the file — which doesn't mention the domains — and the binding would drop.
  **Fix:** just re-run the `hostname add` + `hostname bind` commands afterward (they're saved in
  the project's notes), or bake the domains into the Bicep file so they're permanent. This is
  already flagged so it won't be forgotten.

---

## 10. Quick glossary (skim anytime)

| Term | One‑line meaning |
|---|---|
| **Domain / domain name** | The human‑readable web address you rent (e.g. `tryresumeiq.com`). |
| **Registrar** | The company you buy/rent the domain from (GoDaddy). |
| **IP address** | The numeric address of a server (`20.81.16.253`). |
| **DNS** | The system that turns names into IP addresses. |
| **Nameserver** | A server that stores your domain's DNS records (the authoritative source). |
| **Authoritative nameserver** | The *original* source of truth for your records (no caching lag). |
| **DNS record** | One entry in your domain's settings. |
| **A record** | Maps a name → an IPv4 address. |
| **CNAME record** | Maps a name → **another name** (an alias). Not allowed on the apex. |
| **TXT record** | Holds arbitrary text; used here to *prove ownership*. |
| **Apex / root domain** | The bare domain with no prefix (`tryresumeiq.com`), written as `@`. |
| **Subdomain** | A name in front of the domain (`www.tryresumeiq.com`, `app.tryresumeiq.com`). |
| **TTL** | How long others cache a DNS answer before re‑asking. |
| **Propagation** | The delay while a DNS change spreads worldwide. |
| **`dig`** | A command‑line tool to look up DNS records. |
| **HTTP / HTTPS** | Web traffic, unencrypted / encrypted. |
| **TLS (SSL) certificate** | The file that enables HTTPS and proves server identity. |
| **Managed certificate** | A cert Azure creates + renews for you, free. |
| **SNI** | Lets one IP serve many domains, each with its own certificate. |
| **Ingress** | The entry point that receives web requests and routes them to your app. |
| **Container App** | The Azure service running your app. |
| **Binding** | Attaching a hostname (and its certificate) to your app. |
| **Custom Domain Verification ID** | The secret code Azure gives you to put in the `asuid` TXT record. |
| **Canonical URL** | The one official URL chosen when multiple URLs show the same site. |
| **308 Permanent Redirect** | A response telling browsers/search engines to use another URL permanently, while preserving the HTTP method. |

---

## 11. Your exact setup (reference card)

**At GoDaddy (DNS records):**

| Type | Name | Value |
|---|---|---|
| A | `@` | `20.81.16.253` |
| TXT | `asuid` | `E1EBF4C47FAC2D3D5BB866F4B30109B5338DA47113D4B6E5D2F897A71C75BD2E` |
| CNAME | `www` | `resumeiq-app-cglvcn.agreeablesky-ef13cc27.eastus.azurecontainerapps.io` |
| TXT | `asuid.www` | `E1EBF4C47FAC2D3D5BB866F4B30109B5338DA47113D4B6E5D2F897A71C75BD2E` |

**At Azure (per hostname, two steps each):**

```bash
# 1) accept the hostname (checks the asuid TXT for ownership)
az containerapp hostname add  -g resumeiq-rg -n resumeiq-app-cglvcn --hostname tryresumeiq.com

# 2) create + attach the free managed TLS certificate
az containerapp hostname bind -g resumeiq-rg -n resumeiq-app-cglvcn \
  --hostname tryresumeiq.com --environment resumeiq-env-cglvcn --validation-method HTTP
```

**Result:** both names have valid, auto‑renewing HTTPS certificates. The `www` name permanently
redirects visitors to the canonical `https://tryresumeiq.com` address. 🎉

---

### TL;DR of the whole thing
> You rented a **name** at GoDaddy and used **DNS records** to point that name at your **Azure**
> app's address (A record) while **proving you own it** (TXT record). Then, on the Azure side, you
> told the app to **accept** the name and gave it a free **HTTPS certificate**. Name → address →
> accepted → secured. Done.
