---
name: md-web
description: >-
  Publish raw Markdown to a public Docsify link in the user's S3-compatible bucket,
  or set up its shared viewer, on explicit request. 发布 Markdown 公开链接、初始化或更新查看器。

metadata:
  version: "1.3.18"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/md-web
    emoji: "🌐"
    requires:
      bins: ["node"]
    envVars:
      - name: MD_WEB_ACCESS_KEY
        required: false
        description: Bucket access key fallback when access_key is omitted from config.json.
      - name: MD_WEB_SECRET_KEY
        required: false
        description: Bucket secret key fallback when secret_key is omitted from config.json.
    files:
      - upload.js
      - "docsify-server/**"
---

# MD Web — Publish Raw Markdown to S3/Docsify

Upload one raw `.md` file to the user's S3-compatible bucket under `md-web/`; a Docsify viewer in that bucket renders it at a public URL. `{SKILL_DIR}` is this skill's directory — always substitute the real path and quote all path arguments.

## Authorization & Security Guardrails

- **Document publication:** An explicit request to publish the document online or create a public link authorizes uploading the reviewed Markdown. Explain that the link is public. Resolve ambiguous sharing scope and redact out-of-scope content in a working copy. Local preview and drafting leave the document local.
- **Viewer setup:** A setup request covers shared viewer files. Explain that setup uploads versioned assets and replaces the bucket-root `README.md` and `index.html`. Check the configured `expire_days` before setup: an absent value leaves lifecycle policy alone, a positive value sets expiry for `md-web/`, and `0` removes that rule. Ensure the request or previous authorization covers any retention operation and the shared writes before using the confirmation flag. Existing document URLs and assets for cached pages remain available.
- **Credentials & untrusted HTML:** Config and deployment hints live in `~/.md-web/config.json` and `~/.md-web/.deployed` (legacy adjacent config migrates automatically with `0700`/`0600` permissions on macOS/Linux; Windows relies on user directory ACLs or `MD_WEB_ACCESS_KEY` / `MD_WEB_SECRET_KEY` env vars; no root/elevated privileges are ever needed). Keep secrets out of chat, version control, and shared output; prefer a dedicated bucket. The viewer renders inline HTML — its CSP blocks inline scripts and its route guard restricts loads to same-origin `md-web/`, but page elements are not sanitized, so review unfamiliar markup before publishing.

## Workflow

Use ~/.md-web/config.json; upload.js migrates adjacent legacy config if missing. For a new setup see First-Time Configuration. Viewer-only tasks skip document preparation.

Use the original .md or a unique temporary copy for chat content or redaction. Remove only your scratch file after the attempt. Keep headings (first H1/H2 sets the tab title) and nonempty content after front matter. Use UTF-8 text without NUL bytes. Inspect leading YAML and any private metadata in the working copy before publication. Only Markdown uploads; use absolute HTTPS images. GFM, tables, details and inline HTML work; convert Mermaid and math to images or text.

### Publish a document

```bash
node "{SKILL_DIR}/upload.js" "<local-file>" "<remote-key>"
```

- Supply a short descriptive slug such as `api-docs`. The script normalizes it to ASCII and falls back to `doc` if nothing usable remains. Each run generates a timestamped, randomized key under `md-web/`. If a write may already have succeeded, check the previous result before creating another public copy.
- On `SETUP_REQUIRED`, the document has not been uploaded. Once viewer setup is authorized, run it below, then retry the document command.

### Viewer setup

```bash
node "{SKILL_DIR}/upload.js" --setup --confirm-shared-writes
```

Use setup for a new bucket, a viewer upgrade, or an authorized retention change. A local .deployed hint alone cannot prove the current remote index matches. For older viewers see [upgrade and recovery](README.md#viewer-upgrades-and-recovery). Document publication does not apply retention settings. `SETUP_CONFLICT` means the active viewer changed or the provider lacks conditional-write support; inspect the active viewer before retrying. A `Warning: lifecycle —` means the viewer was deployed but retention was not confirmed. Check the bucket policy and coordinate with other administrators before retrying a policy change.

### Reply & Error Triage

- After document publication, the last stdout line is the public document URL. Return it with the title or slug. For setup only, report the viewer address and any material retention warning.
- **Failure:** Report the cause and the recovery step. Link to the existing local Markdown when available. For a document composed in chat, return the prepared text if the user still needs a copy.

| Error contains | Likely cause & fix |
| --- | --- |
| `SignatureDoesNotMatch`, `InvalidAccessKeyId` | Wrong credentials or wrong `region` (`auto` for R2; exact region for AWS) |
| `AccessDenied` on upload | Token lacks Object Read & Write or is scoped to another bucket |
| `NoSuchBucket` | Typo in `bucket` or wrong account `endpoint` |
| `CONFIG_MISSING` | Follow First-Time Configuration to create the user config. |
| `CONFIG_INVALID` | Follow the specific diagnostic. For a JSON error, repair the existing file locally as a JSON object. Preserve its fields and keep credential values out of logs. |
| `ENOTFOUND` or invalid endpoint/URL | Check the S3 API hostname in `endpoint` and the viewer's HTTP(S) address in `public_url` (prefer HTTPS). |
| `Missing config fields` | Complete `config.json` or export `MD_WEB_ACCESS_KEY` / `MD_WEB_SECRET_KEY` |
| Page shows "Looking for a document?" | Document expired (`expire_days`) or `public_url` points to another bucket |

## First-Time Configuration

1. Explain that an S3-compatible bucket with public read access is required; reference [README.md](README.md) ([中文](README.zh.md)) for R2/S3/B2/Spaces/Wasabi/COS steps.
2. Gather required fields (`endpoint` without `https://`, `bucket`, `public_url` — custom domain recommended over rate-limited `r2.dev` — and `access_key` / `secret_key` with **Object Read & Write**). Offer that the user edit `~/.md-web/config.json` directly or export `MD_WEB_ACCESS_KEY` / `MD_WEB_SECRET_KEY` (file takes precedence if both exist) to keep secrets out of chat.
3. Optional fields: `region` (default `auto`; AWS needs real region e.g. `us-east-1`), `expire_days` (omit unless requested; requires provider lifecycle permission — R2 [Admin Read & Write](https://developers.cloudflare.com/r2/api/tokens/#permissions) or AWS [PutBucketLifecycleConfiguration](https://docs.aws.amazon.com/AmazonS3/latest/API/API_PutBucketLifecycleConfiguration.html)).
4. Create `~/.md-web/` (`0700` on macOS/Linux) and write `~/.md-web/config.json` (`0600` before writing secrets):
   ```json
   {
     "access_key": "...",
     "secret_key": "...",
     "endpoint": "ACCOUNT_ID.r2.cloudflarestorage.com",
     "bucket": "md-web",
     "region": "auto",
     "public_url": "https://pub-XXXX.r2.dev"
   }
   ```
5. Continue with the requested operation under **Workflow**.
