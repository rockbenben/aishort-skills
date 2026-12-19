---
name: nextjs-to-tauri
description: >-
  Convert a static-exportable Next.js 16 App Router app to a Tauri 2 desktop shell
  with native packaging and optional updates. 将 Next.js 静态导出迁移到 Tauri 2。

metadata:
  version: "1.1.36"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/nextjs-to-tauri
    emoji: "🦀"
    requires:
      bins: ["node"]
    files:
      - templates/**
      - scripts/**
      - tests/**
      - tauri-files.md
      - frontend-integration.md
      - desktop-build.yml
      - tauri-build.yml
      - release-workflow.md
      - release-assets.js
      - release-assets/**
      - ci/**
---

# Next.js 16 → Tauri 2

Use for the first App Router shell. For existing shells see desktop-app-standard. Read-only assessments stop at blockers and proposed checks. Secrets, platform signing and public release require explicit scope.

When shipping updates, follow [signing setup](tauri-files.md#updater-signing-keys). Preserve the installed clients’ key pair and feed. Never overwrite keys with `-f`.

## Migration

1. Check [static export](https://nextjs.org/docs/app/guides/static-exports#supported-features). Keep build-time Server Components and static GET handlers. Request-time SSR, server APIs and Server Actions require a separate server design.
2. Merge [next.config.ts](templates/next.config.ts) preserving image settings and wrappers. Add cross-env and `"build:tauri": "cross-env TAURI_BUILD=1 next build && node src-tauri/check-export.cjs"`. Check stable Tauri 2 JS/Rust plugin pairs. Adapt Yarn Classic commands, frozen installs and caches to the actual lockfile. Pin Active LTS Node in CI and check Action versions.
3. Install the complete skill. Scaffold with the JS CLI and a square 1024px master:

```bash
yarn add -D @tauri-apps/cli@^2
yarn tauri init --ci --app-name "<app>" --window-title "<Title>" --frontend-dist "../out" --dev-url "http://localhost:3000" --before-dev-command "yarn dev" --before-build-command "yarn build:tauri"
yarn tauri icon public/logo.png
```

4. Adapt [native files](tauri-files.md), CSP, WebView2 mode, binary name and permissions. Mount [client hooks](frontend-integration.md) under their providers. The optional updater downloads before asking to install. For apps without updates follow the [full checklist](tauri-files.md#optional-updater-keep-the-layers-consistent), including verifier changes.
5. Wire the [version script](tauri-files.md#update-versioncjs). Preserve project release policy. With the bundled [workflows](release-workflow.md#workflow-responsibilities), manual dispatch keeps the committed version and builds artifacts only, even on a tag. Only a `v*` tag push prepares a draft for manual publication.

## Gotchas

1. Set trailingSlash for export. Match window URL to the shipped directory, e.g. /en/.
2. Locale middleware is unavailable offline. Gate export with TAURI_BUILD=1.
3. Track src-tauri config. Ignore target, generated schemas and private keys only as applicable. Check with `git check-ignore src-tauri/tauri.conf.json`.
4. Detect the runtime synchronously, independent of API imports.
5. Register desktop single-instance first and verify refocus.
6. Latest excludes drafts and prereleases. Fix published builds with a new version.
7. Commit only the public key. Treat leaks as a trust migration.
8. Portable EXEs still need WebView2 and may require manual upgrades.
9. Preserve the app’s language policy. The sample only offers the detected system locale.
10. Match external links to opener permission scopes.
11. Use [soft navigation](frontend-integration.md). Without a saved choice, keep the current deep link.
12. Diagnose [Linux blank windows](tauri-files.md#linux-egl-与-appimage-兼容性) before changing libraries.
13. Tag a commit containing CI. Keep `v__VERSION__` in the release tag pattern and preserve full source SHAs on retries.

## Verification & Delivery

Run regular web and desktop exports. Run the [project checker](tauri-files.md#check-a-target-project) against the desktop export.

Test startup, tray and locale with a native build or CI artifact. With updates enabled, test a signed upgrade from an installed release. If no prior release exists, report that check as pending. Report sizes, offline limits, platform signing separately from updater signing, pending publication and untested devices.
