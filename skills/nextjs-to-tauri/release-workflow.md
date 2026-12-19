# Build and release templates

The table is the complete bundle for the signed-updater tag workflow. Install these files together in the application repository when adopting that workflow. For an application without updates, adapt the jobs and asset checks using the [no-updater checklist](tauri-files.md#optional-updater-keep-the-layers-consistent). A local shell build only needs the application configuration and its build command.

| Bundled source | Application destination |
| --- | --- |
| [desktop-build.yml](desktop-build.yml) | `.github/workflows/desktop-build.yml` |
| [tauri-build.yml](tauri-build.yml) | `.github/workflows/tauri-build.yml` |
| [release-assets.js](release-assets.js) | `.github/scripts/release-assets.mjs` |
| `release-assets/` (all files, including package.json) | `.github/scripts/release-assets/` |
| `ci/` (all shell scripts) | `.github/scripts/ci/` |

Copy the `.mjs` entry and its entire `release-assets/` directory, including the module declaration. The helpers work without npm dependencies in CommonJS and ESM projects.

Replace `<App Title>` and `<AppName>` in `tauri-build.yml` and `ci/prepare-portable.sh`. Match the application's product title and `mainBinaryName`. Follow the [migration guide](SKILL.md) for the package manager, cache settings and toolchain versions.

## Workflow responsibilities

Keep the local reusable workflow at the same commit. Both draft preparation and building run [check-source.sh](ci/check-source.sh) against the checkout. On a tag push, prepare the draft and pass its ID, source SHA and version to each target. Each target sets the package version from the tag before `update-version` copies it into `tauri.conf.json`. Manual builds skip draft preparation and copy the committed package version. Serialize targets because latest.json is shared. Verify the full asset set, checksums and attestation before **manual publication**. Drafts cannot serve releases/latest. Never replace a public release.

## Operations and safety checks

Only the ephemeral Linux runner needs sudo for system packages. Configure [updater secrets](tauri-files.md#updater-signing-keys) separately from OS signing.

Keep asset patterns, platform targets, verifier expectations and feed URLs aligned when changing distribution. Review writes to draft assets, including checksum replacement, before reruns. See [verification](release-assets/verify.js) and [feed validation](release-assets/feed.js).

## Before publishing a draft

Keep `releaseAssetNamePattern` aligned with each platform and use the built appVersion for the portable EXE.

Recheck the tag SHA and each target’s evidence against the same run. A retry regenerates SHA256SUMS after checking the exact asset list, digests and merged latest.json. Investigate stale assets before retrying. Feed consistency alone cannot establish signature trust. After publication, check the actual download channel and follow [upgrade validation](SKILL.md#verification--delivery).
