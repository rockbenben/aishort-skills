# MD Web

> Turn any content into a web page with a shareable URL. Uploads Markdown to an S3-compatible storage bucket, rendered by Docsify.

[中文文档](README.zh.md)

## Installation

Pick whichever matches your agent / CLI:

```bash
# ClawHub / OpenClaw
clawhub install md-web

# skills.sh (Vercel skills CLI — Claude Code, Cursor, and more)
npx skills@1.7.2 add rockbenben/aishort-skills
```

Pin the CLI version as shown. An unpinned `npx skills add …` resolves whatever the
registry serves at install time, so the installer you review is not the installer that
runs.

That pins the **installer**, not the **content**. The fetched skill is still whatever the
repository serves at install time; what pins the content is the skill's own released
version, so install a release you have read and re-run the install after an upgrade —
the version is in `skills/md-web/SKILL.md`. Reviewing the installer does not review the
skill: read the skill before you install it.

Or install manually — clone this repo and copy (or symlink) the `skills/md-web/` folder
into the skills directory your agent reads from. A single folder named `md-web` is all
it needs; use whichever path your agent documents.

## Quick Start

1. Install the skill (see above)
2. On first use, the AI will guide you through bucket configuration
3. The AI then provisions the viewer once — a separate step that writes the page shell
   and its assets to your bucket, and again after an upgrade of the viewer. This
   requires authorization covering the shared files at the bucket root.
4. After that, ask the AI to publish that document to your public bucket

## What this touches

- Publishing checks the remote `index.html` and writes one new `md-web/<timestamp>-<slug>-<suffix>.md` object. It never provisions the viewer or changes retention.
- `--setup --confirm-shared-writes` updates shared viewer files in [deployment order](#viewer-upgrades-and-recovery) and applies [configured expiry](#auto-expiry-expire_days). Existing document URLs stay unchanged.
- The local Node CLI reads `~/.md-web/config.json` and optional credential environment variables. It can migrate legacy credentials and cache a deployment hint in `~/.md-web/.deployed`. Keep temporary publication copies private and remove them after use.
- Uploads use HTTPS to the configured S3 endpoint only. No installation, startup entry, scheduled job, background service, telemetry or changes to other skills.

A request for a public share link authorizes uploading that document. Each publish run
generates a new key, so check an uncertain write before retrying. The AI explains
the public access before uploading. Viewer setup overwrites
shared bucket-root files, and retention changes edit bucket policy. Each needs
authorization covering that operation, which can be provided in the original request.

## Bucket Setup

This skill requires an **S3-compatible object storage bucket** with public access enabled. The example below uses Cloudflare R2.

### Step 1: Create a Bucket

1. Log in to the [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. Select **R2 Object Storage** from the left menu
3. Click **Create bucket**, enter a name (e.g., `md-web`), use the default region
4. After creation, go to the bucket's **Settings** page
5. Find **Public Access**, click **Allow Access**, enable the **R2.dev subdomain**
6. Once enabled, a public URL will appear: `https://pub-XXXX.r2.dev`
   → This is the **public_url** in the config

### Step 2: Create an API Token

1. On the R2 page, click **Manage R2 API Tokens**
2. Click **Create API Token**
3. Set permissions to **Object Read & Write** (or **Admin Read & Write** only if you set `expire_days`, which manages a bucket lifecycle rule — see below)
4. Optionally restrict scope to the specific bucket
5. After creation, you'll see:
   - **Access Key ID** → **access_key** in the config
   - **Secret Access Key** → **secret_key** in the config
   - **S3 Endpoint** in the format `https://ACCOUNT_ID.r2.cloudflarestorage.com`
     → Remove `https://`, the rest is the **endpoint**

### Step 3: Configure locally

Enter credentials directly in your local file or environment. Keep secrets out of the conversation. Share only the non-secret settings needed for setup.

| Field       | Required | Description                                                               | Example                               |
| ----------- | -------- | ------------------------------------------------------------------------- | ------------------------------------- |
| access_key  | Yes      | API access key ID                                                         | `a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4`    |
| secret_key  | Yes      | API secret access key                                                     | `a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6...` |
| endpoint    | Yes      | S3 endpoint (without `https://`)                                          | `ACCOUNT_ID.r2.cloudflarestorage.com` |
| bucket      | Yes      | Bucket name                                                               | `md-web`                              |
| public_url  | Yes      | Public access URL (custom domain recommended)                             | `https://pub-XXXX.r2.dev`             |
| region      | No       | S3 region (`auto` for R2, actual region for AWS S3, e.g., `us-east-1`)   | `auto`                                |
| expire_days | No       | [Document expiry at setup](#auto-expiry-expire_days) | `30` |

> **Tip**: R2.dev URLs have rate limits. For production use, bind a custom domain to your bucket and use that as `public_url`.

The tool reuses `~/.md-web/config.json` across skill upgrades. Publish UTF-8 Markdown. Convert other encodings in a separate copy first.

Prefer not to keep a long-lived secret in a file? Leave `access_key` and `secret_key` out
of the config and set `MD_WEB_ACCESS_KEY` / `MD_WEB_SECRET_KEY` in the environment
instead. The config file wins when both are set, so an existing setup keeps working.

## Usage

Uploaded content is **publicly accessible** via the generated URL. The skill only runs when you explicitly ask for it, and the AI tells you the link is public before it uploads anything:

```text
publish this Markdown to my public bucket
create a public web link for this document
/md-web path/to/file.md
```

A generic request to share an existing URL, create a private link, or preview locally does not authorize a public upload. If the sharing destination or public scope is unclear, clarify it before uploading.

The AI returns a link — click to view the rendered document in your browser.

> **Note**: Markdown image references (e.g., `![](image.png)`) are not uploaded — only the `.md` file itself. Use absolute HTTPS image URLs. Before contacting storage, upload checks the title (H1/H2), common image references and unsupported math/Mermaid blocks. Run `node check-markdown.mjs document.md` locally to check the same content without credentials.

## Local project checks

From your project directory, pass the local publication copy and any config or viewer files you want to check. All three inputs are optional individually.

```bash
node "$SKILL_DIR/check-project.mjs" --config "/path/to/private/config.json" --viewer "public" "docs/public guide.md"
```

Each passing input prints one JSON record. Any failure exits nonzero. The config check uses the uploader's field and expiry rules, honors the credential environment variables, and checks owner-only permissions on Unix. The viewer check compares `index.html`, `README.md`, and the required assets against this installed version. It accepts both source assets and a local copy with versioned deployment paths. The document check reads the same prepared Markdown bytes the uploader would send.

The command reads local files. Verify Windows ACLs, live bucket access, actual expiry, and authorization separately. Inspect complex Markdown, sensitive content, inline HTML, diagrams, and viewer appearance before sharing.

## Auto-expiry (`expire_days`)

Document uploads never change retention. For viewer setup on R2, **Object Read & Write** suffices when `expire_days` is omitted. Setting it requires **Admin Read & Write** to manage the `md-web/` rule. Positive days expire documents, `0` removes only this rule, and omission preserves the current policy. Other rules can still expire documents.

After changing the setting, rerun authorized setup. If access is denied, verify the actual policy in the dashboard before making manual changes.

Lifecycle changes must be serialized with other administrators: S3 replaces the whole
configuration and offers no atomic per-rule update. Setup checks for concurrent edits
with a second read, rejects unsupported/incomplete XML or a conflicting rule ID, and
does not replay failed policy writes. A race remains between that final read and write.
A warning means retention needs verification; the viewer can still be used.

## Security

- **Anything you upload is publicly accessible** at the returned URL, and there is no un-publish step — never upload secrets, API keys, PII, or other sensitive content.
- Credentials live in **plaintext** in `~/.md-web/config.json`, or in `MD_WEB_ACCESS_KEY` / `MD_WEB_SECRET_KEY` if you prefer to keep them out of a file. On macOS and Linux the script tightens the config file to owner-only access; protect it either way — don't commit it or share it.
- **No elevated privileges.** That owner-only tightening is the only permission change the skill makes: a user-scoped change to a file in your own home directory, made by the script running as you. It never asks for root, never runs an elevated command, and touches no file outside your home directory and the bucket you configured.
- **Use a dedicated bucket.** Uploads and any expiry rule are namespaced under `md-web/`, but a dedicated bucket keeps this skill's bucket-administration rights away from anything you actually care about.
- **The viewer runs your Markdown as HTML on the page.** GFM, tables, `<details>` and inline HTML all render. Two things keep that in bounds: a route guard that only loads same-origin paths under `md-web/` (a crafted link cannot make the viewer fetch a document from another origin), and a Content-Security-Policy without `'unsafe-inline'`, so HTML inside a document cannot run script. What the policy does **not** stop is a document *inserting elements* into the page — so review unfamiliar Markdown and inline HTML before publishing; source authorship alone is not a safety check. Readers should treat the page as public and untrusted: anyone who can write to the bucket can put content there.
- Documents keep their original language. The viewer interface is English; the word counter follows the document content.

## File Structure

Local credentials and deployment state live in `~/.md-web/`. The viewer shares index.html, README.md and assets/ at bucket root. Each upload under md-web/ gets a separate public link.

## Viewer upgrades and recovery

- **SETUP_REQUIRED** means the document was not uploaded. The local deployment hint and remote index must match the installed viewer. Moving from flat assets requires an authorized setup. It uploads versioned assets to `assets/<bundle-hash>/` and replaces the shared README before switching index.html. Keep old assets for cached links.
- **SETUP_CONFLICT** means the entry changed or conditional updates failed. Inspect the active viewer and provider support for ETag, If-Match and If-None-Match. Check both an existing link and a new one after recovery. Avoid unconditional overwrites.
- **Lifecycle warning** can occur after the viewer is live. Coordinate changes with other administrators because a lifecycle update replaces the whole policy. Read it back before retrying. Omitting expire_days leaves it untouched.

## Other S3-Compatible Services

Besides Cloudflare R2, this skill works with any S3-compatible object storage:

- **AWS S3**: endpoint is `s3.REGION.amazonaws.com`
- **Backblaze B2**: endpoint is `s3.REGION.backblazeb2.com`
- **DigitalOcean Spaces**: endpoint is `REGION.digitaloceanspaces.com`
- **Wasabi**: endpoint is `s3.REGION.wasabisys.com`
- **Tencent Cloud COS**: endpoint is `cos.REGION.myqcloud.com`

The provider also needs object reads, ETags and conditional object writes for safe
viewer setup. Check those capabilities when using an S3-compatible service.
